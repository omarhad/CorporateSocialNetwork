import { Post as PrismaPost, PostSpace } from '@prisma/client';
import {
  BadRequestException,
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
  UseInterceptors,
} from '@nestjs/common';
import { PostService, PostPhoto } from './post.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { memoryStorage } from 'multer';
import { from, interval, Observable, timer } from 'rxjs';
import { distinctUntilChanged, map, startWith, switchMap, takeUntil } from 'rxjs/operators';

const photoOptions = {storage:memoryStorage(),limits:{fileSize:5*1024*1024,files:4,fields:8}};
function photosFrom(files?: Express.Multer.File[]): PostPhoto[] {
  return (files ?? []).map(file=>{
    const b=file.buffer;
    if(!b||!Buffer.isBuffer(b))throw new BadRequestException('Image invalide.');
    const png=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpg=b[0]===255&&b[1]===216&&b[2]===255;
    const webp=b.subarray(0,4).toString('ascii')==='RIFF'&&b.subarray(8,12).toString('ascii')==='WEBP';
    const gif=/^GIF8[79]a$/.test(b.subarray(0,6).toString('ascii'));
    const mimeType=png?'image/png':jpg?'image/jpeg':webp?'image/webp':gif?'image/gif':'';
    if(!mimeType)throw new BadRequestException('Formats : JPEG, PNG, GIF et WebP.');
    return {media:b,mimeType,url:''};
  });
}
@UseGuards(JwtAuthGuard)
@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService) {}

  // Récupérer tous les posts
  @Get()
  async getAllpost(@Query("space") space?: string): Promise<PrismaPost[]> {
    return this.postService.getAllPosts(this.space(space));
  }

  private space(value?: string): PostSpace {
    if (!value || value === "REVUE") return "REVUE";
    if (value === "LINES") return "LINES";
    throw new BadRequestException("Espace inconnu.");
  }

  @Sse('events')
  live(): Observable<MessageEvent> {
    return interval(1000).pipe(
      startWith(0),
      switchMap(() => from(this.postService.getAllPosts("LINES"))),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      map((data) => ({ data })),
      takeUntil(timer(15 * 60 * 1000)),
    );
  }
  // Récupérer un post spécifique
  @Get('image/:id')
  async image(@Param('id') id:string) {
    const row=await this.postService.getImage(id);
    return new StreamableFile(row.media, {type:row.mimeType, length:row.media.length});
  }

  @Get(':id')
  async getPostById(@Param('id') id: string): Promise<PrismaPost | null> {
    return this.postService.getPostById(id);
  }

  // Créer un nouveau post
  @Post()
  @UseInterceptors(FilesInterceptor('images',4,photoOptions))
  async createPost(
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() createPostDto: CreatePostDto,
    @Query("space") space?: string,
  ): Promise<PrismaPost> {
    const userId = req.user.id;

    const photos = photosFrom(files);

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
  @UseInterceptors(FilesInterceptor('images',4,photoOptions))
  async updatePost(
    @Param('id') id: string,
    @Body() updatePostDto: UpdatePostDto,
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    const photos = photosFrom(files);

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
