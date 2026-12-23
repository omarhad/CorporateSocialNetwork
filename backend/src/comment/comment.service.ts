import { commentInclude } from '../post/post.select';
import { mapPrismaError } from '../persistence/mutation';
import {
  Injectable, BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Comment, User } from '@prisma/client';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CommentService {
  constructor(private prisma: PrismaService) {}

  async getAllComments(postId:string,limit=50,before?:string):Promise<Comment[]>{
    if(!await this.prisma.post.findUnique({where:{id:postId},select:{id:true}}))throw new NotFoundException('Post not found');
    if(limit!==undefined&&(!Number.isInteger(limit)||limit<1||limit>50))throw new BadRequestException('Pagination invalide.');
    if(before!==undefined&&(typeof before!=='string'||!before||before.length>128))throw new BadRequestException('Curseur invalide.');
    if(before&&!await this.prisma.comment.findFirst({where:{id:before,postId},select:{id:true}}))throw new NotFoundException('Commentaire introuvable.');
    const rows=await this.prisma.comment.findMany({where:{postId},include:commentInclude,orderBy:[{createdAt:'desc'},{id:'desc'}],take:limit,...(before?{cursor:{id:before},skip:1}:{})});
    return rows.reverse();
  }

  async getCommentById(id: string): Promise<Comment | null> {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      include: commentInclude,
    });
    if (!comment) throw new NotFoundException("Comment not found");
    return comment;
  }

  async createComment(
    userId: string,
    createCommentDto: CreateCommentDto,
  ): Promise<Comment> {
    const { postId, content, replyToId } = createCommentDto;
    const post=await this.prisma.post.findUnique({where:{id:postId},select:{id:true,space:true}});
    if(!post)throw new NotFoundException("Post not found");
    if(replyToId!==undefined){
      if(post.space!=='LINES')throw new BadRequestException('Les réponses ciblées sont disponibles dans Lignes.');
      if(replyToId!==postId&&!await this.prisma.comment.findFirst({where:{id:replyToId,postId},select:{id:true}}))throw new NotFoundException('Message introuvable dans cette discussion.');
    }
    try{return await this.prisma.comment.create({
      data: {
        content: content.trim(),
        ...(replyToId===postId?{replyToRoot:true}:replyToId?{replyTo:{connect:{id:replyToId}}}:{}),
        post: {
          connect: {
            id: postId,
          },
        },
        author: {
          connect: {
            id: userId,
          },
        },
      },
      include:commentInclude,
    });}catch(error){throw mapPrismaError(error);}
  }

  async updateComment(
    id: string,
    updateCommentDto: UpdateCommentDto,
    user: Pick<User, 'id' | 'isAdmin'>,
  ): Promise<Comment> {
    const { content } = updateCommentDto;

    const existingComment = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        authorId: true,
      },
    });

    if (!existingComment) {
      throw new NotFoundException(`Commentaire d'ID ${id} n'existe pas.`);
    }

    if (existingComment.authorId !== user.id) {
      throw new ForbiddenException(
        `Vous n'êtes pas autorisé à modifier ce commentaire.`,
      );
    }

    try{return await this.prisma.comment.update({
      where: { id },
      data: {
        content: content.trim(),
      },
      include:commentInclude,
    });}catch(error){throw mapPrismaError(error);}
  }

  async deleteComment(
    id: string,
    user: Pick<User, 'id' | 'isAdmin'>,
  ): Promise<Comment> {
    const existingComment = await this.prisma.comment.findUnique({
      where: { id },
      select: {
        authorId: true,
      },
    });

    if (!existingComment) {
      throw new NotFoundException(`Commentaire d'ID ${id} n'existe pas.`);
    }

    if (existingComment.authorId !== user.id)
      throw new ForbiddenException();
    try{return await this.prisma.comment.delete({where:{id}});}catch(error){throw mapPrismaError(error);}
  }
}
