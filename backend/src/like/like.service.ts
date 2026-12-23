import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { lockMutation, mapPrismaError } from '../persistence/mutation';
const emojiPattern=new RegExp(String.raw`^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F})$`,'u');
export function normalizeMessageEmoji(value:string){
  if(typeof value!=='string'||value.length>32||value!==value.trim()||!emojiPattern.test(value))throw new BadRequestException('Choisissez un seul émoji.');
  return value.normalize('NFC').replace(/\uFE0F/g,'');
}

@Injectable()
export class LikeService {
  constructor(private prisma: PrismaService) {}

  async setMessageReaction(userId:string,type:string,id:string,value:string,active:boolean){
    if((type!=='post'&&type!=='comment')||!id||id.length>128||typeof active!=='boolean')throw new BadRequestException('Réaction invalide.');
    const emoji=normalizeMessageEmoji(value);
    try{
      return await this.prisma.$transaction(async tx=>{
        await lockMutation(tx, 'reaction', type, id, userId);
        if(type==='post'){
          if(!await tx.post.findFirst({where:{id,space:'LINES'},select:{id:true}}))throw new NotFoundException('Message introuvable.');
          const where={postId:id,userId,emoji};
          if(active){
            if(!await tx.postReaction.findUnique({where:{postId_userId_emoji:where}})){
              if(await tx.postReaction.count({where:{postId:id,userId}})>=8)throw new BadRequestException('8 réactions maximum par message.');
              await tx.postReaction.create({data:where});
            }
          }else await tx.postReaction.deleteMany({where});
        }else{
          if(!await tx.comment.findUnique({where:{id},select:{id:true}}))throw new NotFoundException('Commentaire introuvable.');
          const where={commentId:id,userId,emoji};
          if(active){
            if(!await tx.commentReaction.findUnique({where:{commentId_userId_emoji:where}})){
              if(await tx.commentReaction.count({where:{commentId:id,userId}})>=8)throw new BadRequestException('8 réactions maximum par message.');
              await tx.commentReaction.create({data:where});
            }
          }else await tx.commentReaction.deleteMany({where});
        }
        return {emoji,active};
      },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted});
    }catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError){
        if(error.code==='P2034'||error.code==='P2002')throw new ConflictException('Réaction concurrente, réessayez.');
        if(error.code==='P2003'||error.code==='P2025')throw new NotFoundException('Message introuvable.');
      }
      throw error;
    }
  }

  async toggleLikeOnPost(userId:string,postId:string,active?:boolean){
    return this.setLegacyLike(userId,'post',postId,active);
  }
  async toggleLikeOnComment(userId:string,commentId:string,active?:boolean){
    return this.setLegacyLike(userId,'comment',commentId,active);
  }
  private async setLegacyLike(userId:string,type:'post'|'comment',id:string,active?:boolean){
    try {
      return await this.prisma.$transaction(async tx=>{
        await lockMutation(tx,'legacy-like',type,id,userId);
        if(type==='post'){
          if(!await tx.post.findUnique({where:{id},select:{id:true}}))throw new NotFoundException('Post not found');
          const exists=!!await tx.post.findFirst({where:{id,likes:{some:{id:userId}}},select:{id:true}});
          const liked=active??!exists;
          if(liked!==exists)await tx.post.update({where:{id},data:{likes:liked?{connect:{id:userId}}:{disconnect:{id:userId}}}});
          return {liked};
        }
        if(!await tx.comment.findUnique({where:{id},select:{id:true}}))throw new NotFoundException('Comment not found');
        const exists=!!await tx.comment.findFirst({where:{id,likes:{some:{id:userId}}},select:{id:true}});
        const liked=active??!exists;
        if(liked!==exists)await tx.comment.update({where:{id},data:{likes:liked?{connect:{id:userId}}:{disconnect:{id:userId}}}});
        return {liked};
      },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted});
    }catch(error){throw mapPrismaError(error);}
  }
}
