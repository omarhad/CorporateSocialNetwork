import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { memberSelect } from '../user/user.select';
import { lockMutation, mapPrismaError } from '../persistence/mutation';

const metadata = {
  id:true,title:true,caption:true,mimeType:true,demoIndex:true,createdAt:true,
  author:{select:memberSelect},
  _count:{select:{comments:true}},
  comments:{orderBy:[{createdAt:'desc' as const},{id:'desc' as const}],take:50,include:{author:{select:memberSelect}}},
  likes:{select:{userId:true}},
} satisfies Prisma.StorySelect;

@Injectable()
export class StoryService {
  constructor(private readonly db:PrismaService){}
  private select(userId:string){return {...metadata,saves:{where:{userId},select:{userId:true}}};}
  private present<T extends {saves:unknown[];comments:unknown[]}>(row:T){const {saves,comments,...story}=row;return {...story,comments:comments.reverse() as T["comments"],saved:saves.length>0};}
  async list(userId:string,saved=false,limit=20,before?:string){
    if(!Number.isInteger(limit)||limit<1||limit>100|| (before!==undefined&&(typeof before!=='string'||!before||before.length>128)))throw new BadRequestException('Pagination invalide.');
    if(before&&!await this.db.story.findFirst({where:{id:before,...(saved?{saves:{some:{userId}}}:{})},select:{id:true}}))throw new NotFoundException();
    const rows=await this.db.story.findMany({where:saved?{saves:{some:{userId}}}:{},orderBy:[{createdAt:'desc'},{id:'desc'}],take:limit,...(before?{cursor:{id:before},skip:1}:{}),select:this.select(userId)});
    return rows.map(row=>this.present(row));
  }
  async comments(storyId:string,limit=50,before?:string){
    if(!Number.isInteger(limit)||limit<1||limit>50||(before!==undefined&&(typeof before!=='string'||!before||before.length>128)))throw new BadRequestException('Pagination invalide.');
    if(!await this.db.story.findUnique({where:{id:storyId},select:{id:true}}))throw new NotFoundException();
    if(before&&!await this.db.storyComment.findFirst({where:{id:before,storyId},select:{id:true}}))throw new NotFoundException();
    const rows=await this.db.storyComment.findMany({where:{storyId},orderBy:[{createdAt:'desc'},{id:'desc'}],take:limit,...(before?{cursor:{id:before},skip:1}:{}),include:{author:{select:memberSelect}}});
    return rows.reverse();
  }
  async media(id:string){
    const row=await this.db.story.findUnique({where:{id},select:{media:true,mimeType:true}});
    if(!row?.media||!row.mimeType)throw new NotFoundException();
    return {media:row.media,mimeType:row.mimeType};
  }
  async create(userId:string,title:string,caption:string,media:Buffer,mimeType:string){
    const row=await this.db.story.create({data:{title,caption,authorId:userId,mimeType,media},select:this.select(userId)});
    return this.present(row);
  }
  async comment(id:string,userId:string,content:string){
    try{
      if(!await this.db.story.findUnique({where:{id},select:{id:true}}))throw new NotFoundException();
      return await this.db.storyComment.create({data:{storyId:id,authorId:userId,content},include:{author:{select:memberSelect}}});
    }catch(error){throw mapPrismaError(error);}
  }
  async like(storyId:string,userId:string,active?:boolean){
    try{
      return await this.db.$transaction(async tx=>{
        await lockMutation(tx,'story-like',storyId,userId);
        if(!await tx.story.findUnique({where:{id:storyId},select:{id:true}}))throw new NotFoundException();
        const key={storyId,userId};
        const exists=!!await tx.storyLike.findUnique({where:{storyId_userId:key}});
        const liked=active??!exists;
        if(liked&&!exists)await tx.storyLike.create({data:key});
        else if(!liked&&exists)await tx.storyLike.deleteMany({where:key});
        return {liked};
      },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted});
    }catch(error){throw mapPrismaError(error);}
  }
  async save(storyId:string,userId:string,active:boolean){
    try{
      return await this.db.$transaction(async tx=>{
        await lockMutation(tx,'story-save',storyId,userId);
        if(!await tx.story.findUnique({where:{id:storyId},select:{id:true}}))throw new NotFoundException();
        const key={storyId,userId};
        if(active)await tx.storySave.upsert({where:{storyId_userId:key},create:key,update:{}});
        else await tx.storySave.deleteMany({where:key});
        return {saved:active};
      },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted});
    }catch(error){throw mapPrismaError(error);}
  }
}
