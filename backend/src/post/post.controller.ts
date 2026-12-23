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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { PostService } from './post.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { InterfaceRequestWithUser } from '../interface/interface.RequestWithUser';
import { join } from 'path';
import { from, interval, Observable, timer } from 'rxjs';
import { distinctUntilChanged, map, startWith, switchMap, takeUntil } from 'rxjs/operators';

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
  @Get(':id')
  async getPostById(@Param('id') id: string): Promise<PrismaPost | null> {
    return this.postService.getPostById(id);
  }

  // Créer un nouveau post
  @Post()
  @UseInterceptors(FilesInterceptor('images'))
  async createPost(
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() createPostDto: CreatePostDto,
    @Query("space") space?: string,
  ): Promise<PrismaPost> {
    const userId = req.user.id;

    if (files && files.length > 0) {
      createPostDto.images = files
        .filter((file) => file.path !== undefined)
        .map((file) => join('uploads', file.filename));
    }

    if (
      !createPostDto.content &&
      (!createPostDto.images || createPostDto.images.length === 0)
    ) {
      throw new BadRequestException(
        'Un post doit avoir au moins du contenu ou une image.',
      );
    }

    return this.postService.createPost(userId, createPostDto, this.space(space));
  }

  // Mettre à jour un post existant
  @Put(':id')
  @UseInterceptors(FilesInterceptor('images'))
  async updatePost(
    @Param('id') id: string,
    @Body() updatePostDto: UpdatePostDto,
    @Req() req: InterfaceRequestWithUser,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (files && files.length > 0) {
      updatePostDto.images = files
        .filter((file) => file.path !== undefined)
        .map((file) => join('uploads', file.filename));
    }

    return this.postService.updatePost(id, updatePostDto, req.user);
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
