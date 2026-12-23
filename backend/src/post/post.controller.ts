import { Post as PrismaPost, PostSpace } from '@prisma/client';
import {
  BadRequestException, CanActivate, ExecutionContext, Injectable, Header,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  Query,
  Sse,
  MessageEvent,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors, UsePipes, ValidationPipe, DefaultValuePipe, ParseIntPipe,
} from '@nestjs/common';
import { PostService, PostPhoto } from './post.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { boundedPhotoStorage } from './photo-storage';
import { MAX_POST_PHOTOS, MAX_POST_PHOTO_BYTES, MAX_POST_TOTAL_BYTES, assertPostPhotoQuota } from './post-limits';
import { mediaAdmission, drainRejectedMultipart } from '../media/media-admission';
import { Request } from 'express';
import { SessionMonitor } from '../auth/session-monitor';
import { validatePhotoUpload } from '../media/media-validation';
import { defer, from, interval, Observable, timer } from 'rxjs';
import { distinctUntilChanged, map, startWith, exhaustMap, takeUntil, shareReplay } from 'rxjs/operators';

const photoOptions = {storage:boundedPhotoStorage(),limits:{fileSize:MAX_POST_PHOTO_BYTES,files:MAX_POST_PHOTOS,fields:8,fieldSize:20000*4,fieldNameSize:64,parts:MAX_POST_PHOTOS+8}};
async function photosFrom(files?: Express.Multer.File[]): Promise<PostPhoto[]> {
  const result: PostPhoto[] = [];
  for (const file of files ?? []) {
    const b=file.buffer;
    if(!b||!Buffer.isBuffer(b))throw new BadRequestException('Image invalide.');
    const mimeType=await validatePhotoUpload(b,MAX_POST_PHOTO_BYTES);
    result.push({media:b,mimeType,url:''});
  }
  return result;
}

@Injectable()
class PostOwnerGuard implements CanActivate {
  constructor(private readonly posts:PostService){}
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest<Request & {params:{id:string};user:{id:string}}>();
    try{await this.posts.assertOwner(req.params.id,req.user.id);}catch(error){await drainRejectedMultipart(req);throw error;}
    return true;
  }
}
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@UseGuards(JwtAuthGuard)
@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService,private readonly sessions:SessionMonitor) {}

  // Récupérer tous les posts
  @Get()
  async getAllpost(
    @Query("space") space?: string,
    @Query("limit", new DefaultValuePipe(100), ParseIntPipe) limit = 100,
    @Query("offset", new DefaultValuePipe(0), ParseIntPipe) offset = 0,
    @Query("before") before?: string,
    @Query("commentsLimit") commentsLimitRaw?:string,
  ): Promise<PrismaPost[]> {
    if (limit < 1 || limit > 100 || offset < 0 || offset > 10000 || (before !== undefined && (typeof before !== "string" || before.length > 128 || offset !== 0)))
      throw new BadRequestException("Invalid pagination");
    return this.postService.getAllPosts(this.space(space), limit, offset, before,this.commentsLimit(commentsLimitRaw));
  }

  private space(value?: string): PostSpace {
    if (!value || value === "REVUE") return "REVUE";
    if (value === "LINES") return "LINES";
    throw new BadRequestException("Espace inconnu.");
  }

  private commentsLimit(value?:string){
    if(value===undefined)return 50;
    if(value!=='50')throw new BadRequestException('commentsLimit must be 50');
    return 50;
  }

  private sharedSnapshots(){
    return interval(1000).pipe(
      startWith(0),
      exhaustMap(()=>from(this.postService.getAllPosts('LINES',100,0,undefined,50))),
      map(posts=>({posts,keys:new Map(posts.map(post=>[post.id,JSON.stringify(post)]))})),
      distinctUntilChanged((a,b)=>a.keys.size===b.keys.size&&[...a.keys].every(([id,key])=>b.keys.get(id)===key)),
      shareReplay({bufferSize:1,refCount:true}),
    );
  }
  private readonly snapshots=this.sharedSnapshots();

  @Sse('events')
  live(@Req() req:InterfaceRequestWithUser,@Query('format') format?:string,@Query('commentsLimit') commentsLimitRaw?:string): Observable<MessageEvent> {
    if(format!==undefined&&format!=='delta')throw new BadRequestException('Unknown stream format');
    this.commentsLimit(commentsLimitRaw);
    const source=this.snapshots;
    const session=source.pipe(takeUntil(timer(15 * 60 * 1000)),takeUntil(this.sessions.blocked(req.user.id,req.user.sessionVersion,req.user.expiresAt)));
    if(format!=='delta')return session.pipe(map(({posts:data})=>({data})));
    // A reconnect always starts with a complete snapshot; replay never delivers an
    // orphaned delta. Each subscription has its own sequence and baseline.
    return defer(()=>{
      let previous:Map<string,string>|undefined;
      let version=0;
      return session.pipe(map(({posts,keys:current})=>{
        const data=previous?{type:'delta',version:++version,upserts:posts.filter(post=>previous!.get(post.id)!==current.get(post.id)),removed:[...previous.keys()].filter(id=>!current.has(id))}:{type:'snapshot',version:++version,posts};
        previous=current;
        return {data};
      }));
    });
  }

  // Récupérer un post spécifique
  @Get('image/:id')
  @Header('Cache-Control','private, no-store')
  @Header('X-Content-Type-Options','nosniff')
  async image(@Param('id') id:string) {
    const row=await this.postService.getImage(id);
    return new StreamableFile(row.media, {type:row.mimeType, length:row.media.length});
  }

  @Get('mentions')
  mentions(@Req() req:InterfaceRequestWithUser,@Query('since') sinceRaw:string,@Query('ids') idsRaw:string){
    if(typeof sinceRaw!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(sinceRaw)||!Number.isFinite(Date.parse(sinceRaw)))throw new BadRequestException('Date de recherche invalide.');
    if(typeof idsRaw!=='string'||!idsRaw||idsRaw.length>12900)throw new BadRequestException('Identifiants invalides.');
    const parsed=idsRaw.split(',');
    if(parsed.length>100||parsed.some(id=>!id||id.length>128||!/^[-_a-zA-Z0-9]+$/.test(id)))throw new BadRequestException('Identifiants invalides.');
    return this.postService.mentions(req.user.id,new Date(sinceRaw),[...new Set(parsed)]);
  }

  @Get(':id')
  async getPostById(@Param('id') id: string): Promise<PrismaPost | null> {
    return this.postService.getPostById(id);
  }

  // Créer un nouveau post
  @Post()
  @UseInterceptors(mediaAdmission(MAX_POST_TOTAL_BYTES), FilesInterceptor('images',MAX_POST_PHOTOS,photoOptions))
  async createPost(
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() createPostDto: CreatePostDto,
    @Query("space") space?: string,
  ): Promise<PrismaPost> {
    const userId = req.user.id;

    assertPostPhotoQuota(0,BigInt(0),createPostDto.images??[],(files??[]).map(file=>file.buffer.length));
    const photos = await photosFrom(files);

    if (
      !createPostDto.content &&
      (!createPostDto.images || createPostDto.images.length === 0) && !photos.length
    ) {
      throw new BadRequestException(
        'Un post doit avoir au moins du contenu ou une image.',
      );
    }

    return this.postService.createPost(userId, createPostDto, this.space(space), photos);
  }

  // Mettre à jour un post existant
  @Put(':id')
  @UseGuards(PostOwnerGuard)
  @UseInterceptors(mediaAdmission(MAX_POST_TOTAL_BYTES), FilesInterceptor('images',MAX_POST_PHOTOS,photoOptions))
  async updatePost(
    @Param('id') id: string,
    @Body() updatePostDto: UpdatePostDto,
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    // Reject oversized cumulative append before launching decoders; transaction re-checks.
    if((files?.length??0)||(updatePostDto.images?.length??0))await this.postService.checkUpdatePhotoQuota(id,updatePostDto.images??[],(files??[]).map(file=>file.buffer.length));
    const photos = await photosFrom(files);

    return this.postService.updatePost(id, updatePostDto, req.user, photos);
  }

  // Supprimer un post existant
  @Delete(':id')
  async deletePost(
    @Param('id') id: string,
    @Req() req: InterfaceRequestWithUser,
  ) {
    return this.postService.deletePost(id, req.user);
  }
}
