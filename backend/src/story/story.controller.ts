import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, Post,
  Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { PrismaService } from '../../prisma/prisma.service';
import { memberSelect } from '../user/user.select';

const metadata = {
  id: true, title: true, caption: true, mimeType: true, demoIndex: true,
  createdAt: true, author: { select: memberSelect },
  comments: { orderBy: { createdAt: 'asc' as const }, include: { author: { select: memberSelect } } },
  likes: { select: { userId: true } },
};

@UseGuards(JwtAuthGuard)
@Controller('stories')
export class StoryController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list() {
    return this.db.story.findMany({ orderBy: { createdAt: 'desc' }, take: 100, select: metadata });
  }

  @Get(':id/media')
  async media(@Param('id') id: string) {
    const story = await this.db.story.findUnique({ where: { id }, select: { media: true, mimeType: true } });
    if (!story?.media || !story.mimeType) throw new NotFoundException();
    return new StreamableFile(story.media, { type: story.mimeType, length: story.media.length });
  }

  @Post()
  @UseInterceptors(FileInterceptor('video', {storage: memoryStorage(), limits: {fileSize: 15 * 1024 * 1024, files: 1, fields: 4}}))
  async create(@Req() req: InterfaceRequestWithUser, @UploadedFile() file: Express.Multer.File, @Body() input: {title?: string; caption?: string}) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const caption = typeof input.caption === 'string' ? input.caption.trim() : '';
    if (!title || title.length > 100 || caption.length > 1000) throw new BadRequestException('Titre ou description invalide.');
    if (!file || !Buffer.isBuffer(file.buffer)) throw new BadRequestException('Vidéo requise.');
    const header = file.buffer.subarray(0, 12);
    const mp4 = header.subarray(4,8).toString('ascii') === 'ftyp';
    const webm = header.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
    if (!mp4 && !webm) throw new BadRequestException('Formats vidéo acceptés : MP4 et WebM.');
    return this.db.story.create({ data: { title, caption, authorId: req.user.id, mimeType: mp4 ? 'video/mp4' : 'video/webm', media: file.buffer }, select: metadata });
  }

  @Post(':id/comment')
  async comment(@Param('id') id: string, @Req() req: InterfaceRequestWithUser, @Body() input: {content?: string}) {
    const content = typeof input.content === 'string' ? input.content.trim() : '';
    if (!content || content.length > 1000) throw new BadRequestException('Commentaire invalide.');
    if (!await this.db.story.findUnique({ where: {id}, select: {id:true} })) throw new NotFoundException();
    return this.db.storyComment.create({ data: { storyId: id, authorId: req.user.id, content }, include: { author: {select: memberSelect} } });
  }

  @Post(':id/like')
  async like(@Param('id') storyId: string, @Req() req: InterfaceRequestWithUser) {
    const userId = req.user.id;
    if (!await this.db.story.findUnique({where:{id:storyId},select:{id:true}})) throw new NotFoundException();
    const removed = await this.db.storyLike.deleteMany({where:{storyId,userId}});
    if (!removed.count) await this.db.storyLike.upsert({where:{storyId_userId:{storyId,userId}},create:{storyId,userId},update:{}});
    return {liked: !removed.count};
  }
}
