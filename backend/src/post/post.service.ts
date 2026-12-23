import { postInclude } from './post.select';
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
import { assertPostPhotoQuota } from './post-limits';
import { mapPrismaError } from '../persistence/mutation';

export type PostPhoto = { media: Buffer; mimeType: string; url: string };

@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  async getAllPosts(space: PostSpace = "REVUE", limit = 100, offset = 0, before?: string, commentsLimit=50) {
    if(commentsLimit!==50||!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Invalid pagination');
    if (before && !await this.prisma.post.findFirst({ where: { id: before, space }, select: { id: true } })) throw new NotFoundException("Post cursor not found");
    const rows=await this.prisma.post.findMany({
      where: { space },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      skip: before ? 1 : offset,
      ...(before ? { cursor: { id: before } } : {}),
      include: postInclude,
    });
    for(const row of rows)row.comments.reverse();
    return rows;
  }

  /** Match only whole @tokens within the caller's requested Revue page. No content
   * or user profile data are returned; older comments stay in PostgreSQL. */
  async mentions(userId:string,since:Date,ids:string[]){
    const member=await this.prisma.user.findUnique({where:{id:userId},select:{firstName:true}});
    if(!member)throw new NotFoundException('Membre introuvable.');
    const name=member.firstName.toLocaleLowerCase('fr');
    const rows=await this.prisma.$queryRaw<{id:string}[]>`
      SELECT p.id FROM "Post" p
      WHERE p.space='REVUE' AND p.id IN (${Prisma.join(ids)})
      AND (
        (p."createdAt">=(${since.toISOString()}::timestamptz AT TIME ZONE 'UTC') AND EXISTS(
          SELECT 1 FROM regexp_matches(lower(p.content COLLATE "und-x-icu"),'@([[:alnum:]_-]+)','g') AS tag(parts)
          WHERE tag.parts[1]=${name}
        ))
        OR EXISTS(
          SELECT 1 FROM "Comment" c WHERE c."postId"=p.id AND c."createdAt">=(${since.toISOString()}::timestamptz AT TIME ZONE 'UTC')
          AND EXISTS(SELECT 1 FROM regexp_matches(lower(c.content COLLATE "und-x-icu"),'@([[:alnum:]_-]+)','g') AS tag(parts) WHERE tag.parts[1]=${name})
        )
      )
      ORDER BY p."createdAt" DESC,p.id DESC
    `;
    return {postIds:rows.map(row=>row.id)};
  }

  async getImage(id: string) {
    const row = await this.prisma.image.findUnique({where:{id},select:{media:true,mimeType:true}});
    if(!row?.media||!row.mimeType) throw new NotFoundException();
    return {media:row.media,mimeType:row.mimeType};
  }

  async getPostById(id: string): Promise<PrismaPost | null> {
    const post = await this.prisma.post.findUnique({
      where: {
        id: id,
      },
      include: postInclude,
    });
    if (!post) throw new NotFoundException("Post not found");
    post.comments.reverse();
    return post;
  }

  /** Called by the route guard before the multipart interceptor reads a byte. */
  async assertOwner(id:string,memberId:string){
    const row=await this.prisma.post.findUnique({where:{id},select:{authorId:true}});
    if(!row)throw new NotFoundException('Post not found');
    if(row.authorId!==memberId)throw new ForbiddenException('You are not authorized to update this post');
  }

  private async photoUsage(db:Pick<Prisma.TransactionClient,'$queryRaw'>,id:string){
    // octet_length avoids retrieving all existing image buffers into Node.
    const [usage]=await db.$queryRaw<{count:number;bytes:bigint}[]>`
      SELECT COUNT(*)::int AS count, COALESCE(SUM(octet_length(media)),0)::bigint AS bytes
      FROM "Image" WHERE "postId"=${id}
    `;
    return usage;
  }

  async checkUpdatePhotoQuota(id:string,urls:readonly string[],sizes:readonly number[]){
    const usage=await this.photoUsage(this.prisma,id);
    assertPostPhotoQuota(usage.count,usage.bytes,urls,sizes);
  }

  async createPost(
    authorId: string,
    createPostDto: CreatePostDto,
    space: PostSpace = "REVUE",
    photos: PostPhoto[] = [],
  ): Promise<PrismaPost> {
    const { content, images } = createPostDto;
    const urls=images??[];
    if ((!content || !content.trim()) && !photos.length && !urls.length) {
      throw new BadRequestException('Content must be provided');
    }
    assertPostPhotoQuota(0,BigInt(0),urls,photos.map(photo=>photo.media.length));
    if (space === "LINES" && (urls.length+photos.length>0)) throw new BadRequestException("Images are available in Revue only");
    const assets = [...urls.map(url => ({ url })), ...photos];
    const data: Prisma.PostCreateInput = {
      content: content?.trim() || '',space,author:{connect:{id:authorId}},
      ...(assets.length?{images:{create:assets}}:{}),
    };
    try {
      return await this.prisma.$transaction(tx=>tx.post.create({data}),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});
    } catch(error){throw mapPrismaError(error);}
  }

  async updatePost(
    id: string,
    updatePostDto: UpdatePostDto,
    user: Pick<UserModel, 'id' | 'isAdmin'>,
    photos: PostPhoto[] = [],
  ): Promise<PrismaPost> {
    const { content, images } = updatePostDto;
    const urls=images??[];
    // Re-check all invariants under Serializable isolation, including ownership.
    // Concurrent appends either serialize successfully or one receives HTTP 409.
    try {
      return await this.prisma.$transaction(async tx=>{
        const existing=await tx.post.findUnique({where:{id},select:{authorId:true,space:true,content:true}});
        if(!existing)throw new NotFoundException('Post not found');
        if(existing.authorId!==user.id)throw new ForbiddenException('You are not authorized to update this post');
        const usage=await this.photoUsage(tx,id);
        assertPostPhotoQuota(usage.count,usage.bytes,urls,photos.map(photo=>photo.media.length));
        if(existing.space==='LINES'&&(urls.length+photos.length>0))throw new BadRequestException('Images are available in Revue only');
        if(!(content??existing.content).trim()&&usage.count+urls.length+photos.length===0)throw new BadRequestException('Post requires content or photos');
        const assets=[...urls.map(url=>({url})),...photos];
        const data:Prisma.PostUpdateInput={
          ...(content!==undefined?{content:content.trim()}:{}),
          ...(assets.length?{images:{create:assets}}:{}),
        };
        return tx.post.update({where:{id},data});
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});
    } catch(error){throw mapPrismaError(error);}
  }
  async deletePost(id:string,user:Pick<UserModel,'id'|'isAdmin'>):Promise<PrismaPost> {
    return this.prisma.$transaction(tx=>this.deletePostWithin(tx,id,user));
  }

  async deletePostWithin(tx:Prisma.TransactionClient,id:string,user:Pick<UserModel,'id'|'isAdmin'>,space?:PostSpace,adminModeration=false):Promise<PrismaPost> {
    const existingPost=await tx.post.findUnique({where:{id}});
    if(!existingPost || (space!==undefined && existingPost.space!==space))throw new NotFoundException('Post not found');
    if(existingPost.authorId!==user.id){
      if(!adminModeration||!user.isAdmin)throw new ForbiddenException('Utilisez la modération dédiée pour supprimer le contenu d’un autre membre.');
    }
    await tx.image.deleteMany({where:{postId:id}});
    await tx.comment.deleteMany({where:{postId:id}});
    return tx.post.delete({where:{id}});
  }
}
