import {
  BadRequestException, Body, Controller, Get, Header, Param, Post, Put, Query, DefaultValuePipe, ParseIntPipe,
  Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { mediaAdmission } from '../media/media-admission';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { StoryService } from './story.service';
import { validateVideoUpload } from '../media/media-validation';
import { IsOptional, IsString, Matches, MaxLength, IsBoolean } from 'class-validator';

class StoryCreateDto {
  @IsString() @Matches(/\S/) @MaxLength(100) title: string;
  @IsOptional() @IsString() @MaxLength(1000) caption?: string;
}
class StoryCommentDto {
  @IsString() @Matches(/\S/) @MaxLength(1000) content: string;
}

class StoryActiveDto { @IsBoolean() active:boolean; }

@UsePipes(new ValidationPipe({ whitelist:true, forbidNonWhitelisted:true, transform:true }))
@UseGuards(JwtAuthGuard)
@Controller('stories')
export class StoryController {
  constructor(private readonly stories: StoryService) {}

  @Get()
  list(@Req() req:InterfaceRequestWithUser,@Query('limit',new DefaultValuePipe(20),ParseIntPipe) limit=20,@Query('before') before?:string) {
    return this.stories.list(req.user.id,false,limit,before);
  }

  @Get('saved')
  saved(@Req() req:InterfaceRequestWithUser,@Query('limit',new DefaultValuePipe(20),ParseIntPipe) limit=20,@Query('before') before?:string) {
    return this.stories.list(req.user.id,true,limit,before);
  }

  @Get(':id/comments')
  comments(@Param('id') id:string,@Query('limit',new DefaultValuePipe(50),ParseIntPipe) limit=50,@Query('before') before?:string) {
    return this.stories.comments(id,limit,before);
  }

  @Get(':id/media')
  @Header('Cache-Control','private, no-store')
  @Header('X-Content-Type-Options','nosniff')
  async media(@Param('id') id: string) {
    const story=await this.stories.media(id);
    return new StreamableFile(story.media,{type:story.mimeType,length:story.media.length});
  }

  @Post()
  @UseInterceptors(mediaAdmission(15*1024*1024),FileInterceptor('video', {storage: memoryStorage(), limits: {fileSize: 15 * 1024 * 1024, files: 1, fields: 4,fieldSize:4096,fieldNameSize:64,parts:5}}))
  async create(@Req() req: InterfaceRequestWithUser, @UploadedFile() file: Express.Multer.File, @Body() input: StoryCreateDto) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const caption = typeof input.caption === 'string' ? input.caption.trim() : '';
    if (!title || title.length > 100 || caption.length > 1000) throw new BadRequestException('Titre ou description invalide.');
    if (!file || !Buffer.isBuffer(file.buffer)) throw new BadRequestException('Vidéo requise.');
    const {mimeType}=await validateVideoUpload(file.buffer);

    return this.stories.create(req.user.id,title,caption,file.buffer,mimeType);
  }

  @Post(':id/comment')
  async comment(@Param('id') id: string, @Req() req: InterfaceRequestWithUser, @Body() input: StoryCommentDto) {
    const content = typeof input.content === 'string' ? input.content.trim() : '';
    if (!content || content.length > 1000) throw new BadRequestException('Commentaire invalide.');
    return this.stories.comment(id,req.user.id,content);
  }
  @Post(':id/like')
  like(@Param('id') id:string,@Req() req:InterfaceRequestWithUser){
    return this.stories.like(id,req.user.id);
  }
  @Put(':id/like')
  setLike(@Param('id') id:string,@Req() req:InterfaceRequestWithUser,@Body() dto:StoryActiveDto){
    return this.stories.like(id,req.user.id,dto.active);
  }
  @Put(':id/saved')
  setSaved(@Param('id') id:string,@Req() req:InterfaceRequestWithUser,@Body() dto:StoryActiveDto){
    return this.stories.save(id,req.user.id,dto.active);
  }
}
