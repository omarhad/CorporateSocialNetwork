import { memberSelect } from '../user/user.select';
import { Post as PrismaPost, PostSpace, Prisma, User as UserModel } from '@prisma/client';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

export type PostPhoto = { media: Buffer; mimeType: string; url: string };

@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  async getAllPosts(space: PostSpace = "REVUE"): Promise<PrismaPost[]> {
    return this.prisma.post.findMany({
      where: { space },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        likes: { select: memberSelect },
        author: { select: memberSelect },
        images: { select: { id: true, url: true, postId: true, mimeType: true } },
        comments: {
          include: {
            author: { select: memberSelect },
            likes: { select: memberSelect },
          },
        },
      },
    });
  }

  async getImage(id: string) {
    const row = await this.prisma.image.findUnique({where:{id},select:{media:true,mimeType:true}});
    if(!row?.media||!row.mimeType) throw new NotFoundException();
    return {media:row.media,mimeType:row.mimeType};
  }

  async getPostById(id: string): Promise<PrismaPost | null> {
    return this.prisma.post.findUnique({
      where: {
        id: id,
      },
      include: {
        likes: { select: memberSelect },
        author: { select: memberSelect },
        images: { select: { id: true, url: true, postId: true, mimeType: true } },
        comments: {
          include: {
            author: { select: memberSelect },
            likes: { select: memberSelect },
          },
        },
      },
    });
  }

  async createPost(
    authorId: string,
    createPostDto: CreatePostDto,
    space: PostSpace = "REVUE",
    photos: PostPhoto[] = [],
  ): Promise<PrismaPost> {
    const { content, images } = createPostDto;

    if ((!content || !content.trim()) && !photos.length && !images?.length) {
      throw new BadRequestException('Content must be provided');
    }
    const postData: Prisma.PostCreateInput = {
      content: content?.trim() || '',
      space,
      author: {
        connect: {
          id: authorId,
        },
      },
    };

    const assets = [...(images ?? []).map((url) => ({ url })), ...photos];
    if (assets.length) postData.images = { create: assets };

    return this.prisma.post.create({ data: postData });
  }

  async updatePost(
    id: string,
    updatePostDto: UpdatePostDto,
    user: Pick<UserModel, 'id' | 'isAdmin'>,
    photos: PostPhoto[] = [],
  ): Promise<PrismaPost> {
    const { content, images } = updatePostDto;
    const existingPost = await this.prisma.post.findUnique({
      where: { id },
      include: { images: {select: {id:true}} },
    });

    if (!existingPost) {
      throw new NotFoundException('Post not found');
    }

    if (existingPost.authorId !== user.id) {
      throw new ForbiddenException(
        'You are not authorized to update this post',
      );
    }

    const postData: Prisma.PostUpdateInput = {
      ...(content && { content }),
    };

    if (images?.length || photos.length) {
      postData['images'] = {
        create: [...(images??[]).map((url) => ({ url })), ...photos],
        connect: existingPost.images.map((image) => ({ id: image.id })),
      };
    }

    return this.prisma.post.update({ where: { id }, data: postData });
  }

  async deletePost(
    id: string,
    user: Pick<UserModel, 'id' | 'isAdmin'>,
  ): Promise<PrismaPost> {
    const existingPost = await this.prisma.post.findUnique({ where: { id } });

    if (!existingPost) {
      throw new NotFoundException('Post not found');
    }

    if (existingPost.authorId !== user.id && !user.isAdmin) {
      throw new ForbiddenException(
        'You are not authorized to delete this post',
      );
    }

    // Delete related images first
    await this.prisma.image.deleteMany({ where: { postId: id } });

    // Then delete the post
    return this.prisma.post.delete({ where: { id } });
  }
}
