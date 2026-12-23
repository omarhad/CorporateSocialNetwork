import { Injectable, BadRequestException, ForbiddenException, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma, PostSpace } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SessionMonitor } from '../auth/session-monitor';
import { PostService } from '../post/post.service';
import { AdminContentKind, AdminUserPatchDto, contentKinds } from './admin.dto';
import { aggregateActivity } from './admin.activity';
const pageSize=20;
const adminUserSelect={id:true,firstName:true,lastName:true,email:true,isAdmin:true,isActive:true,avatarMimeType:true,avatarUpdatedAt:true} as const;
const publicAuthor={id:true,firstName:true,lastName:true} as const;
@Injectable()
export class AdminService {
  constructor(private readonly db: PrismaService,private readonly postService: PostService,private readonly sessions: SessionMonitor){}
  private async ensureActor(tx:Prisma.TransactionClient,actorId:string){
    const actor=await tx.user.findUnique({where:{id:actorId},select:{id:true,isAdmin:true,isActive:true}});
    if(!actor?.isAdmin||!actor.isActive)throw new ForbiddenException('Accès administrateur requis.');
    return actor;
  }
  private async transaction<T>(callback:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
    try{return await this.db.$transaction(callback,{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});}
    catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError){
        if(error.code==='P2034')throw new ConflictException('Modification concurrente. Actualisez et réessayez.');
        if(error.code==='P2025')throw new NotFoundException();
      }
      throw error;
    }
  }
  private validateId(id:string){if(typeof id!=='string'||!id||id.length>128)throw new BadRequestException('Identifiant invalide.');}
  private kind(value:string):AdminContentKind{
    if(!(contentKinds as readonly string[]).includes(value))throw new BadRequestException('Type de contenu invalide.');
    return value as AdminContentKind;
  }
  private page<T>(items:T[],total:number,page:number){return {items,total,page,pageSize};}
  activity(){return aggregateActivity(this.db);}
  async overview(){
    const [userRows,postRows,stories,postComments,storyComments]=await this.db.$transaction([
      this.db.$queryRaw<{users:bigint;admins:bigint;activeUsers:bigint;disabledUsers:bigint}[]>`SELECT count(*) AS users,count(*) FILTER(WHERE "isAdmin") AS admins,count(*) FILTER(WHERE "isActive") AS "activeUsers",count(*) FILTER(WHERE NOT "isActive") AS "disabledUsers" FROM "User"`,
      this.db.$queryRaw<{posts:bigint;discussions:bigint}[]>`SELECT count(*) FILTER(WHERE space='REVUE') AS posts,count(*) FILTER(WHERE space='LINES') AS discussions FROM "Post"`,
      this.db.story.count(),this.db.comment.count(),this.db.storyComment.count(),
    ]);
    const u=userRows[0],p=postRows[0];
    return {users:Number(u.users),admins:Number(u.admins),activeUsers:Number(u.activeUsers),disabledUsers:Number(u.disabledUsers),posts:Number(p.posts),discussions:Number(p.discussions),stories,comments:postComments+storyComments};
  }
  async users(search='',page=1){
    const clauses=search.trim().split(/\s+/).filter(Boolean).map(term=>({OR:[
      {email:{contains:term,mode:'insensitive' as const}},{firstName:{contains:term,mode:'insensitive' as const}},{lastName:{contains:term,mode:'insensitive' as const}},
    ]}));
    const where:Prisma.UserWhereInput=clauses.length?{AND:clauses}:{};
    const [items,total]=await this.db.$transaction([
      this.db.user.findMany({where,select:adminUserSelect,orderBy:[{lastName:'asc'},{firstName:'asc'},{id:'asc'}],skip:(page-1)*pageSize,take:pageSize}),
      this.db.user.count({where}),
    ]);
    return this.page(items,total,page);
  }
  async patchUser(actorId:string,id:string,patch:AdminUserPatchDto){
    this.validateId(id);
    if(patch.isAdmin===undefined&&patch.isActive===undefined)throw new BadRequestException('Aucune modification demandée.');
    if(id===actorId&&(patch.isAdmin===false||patch.isActive===false))throw new ForbiddenException('Impossible de retirer vos propres droits ou de suspendre votre compte.');
    const result=await this.transaction(async tx=>{
      await this.ensureActor(tx,actorId);
      const old=await tx.user.findUnique({where:{id},select:adminUserSelect});
      if(!old)throw new NotFoundException('Utilisateur introuvable.');
      const nextAdmin=patch.isAdmin??old.isAdmin,nextActive=patch.isActive??old.isActive;
      if(old.isAdmin&&old.isActive&&!(nextAdmin&&nextActive)){
        if(await tx.user.count({where:{isAdmin:true,isActive:true}})<=1)throw new ConflictException('Au moins un administrateur actif doit rester.');
      }
      const suspended=old.isActive&&!nextActive;
      if(old.isAdmin===nextAdmin&&old.isActive===nextActive)return {item:old,suspended:false};
      const item=await tx.user.update({where:{id},data:{isAdmin:nextAdmin,isActive:nextActive,...(suspended?{sessionVersion:{increment:1}}:{})},select:adminUserSelect});
      const detail=[...(old.isAdmin!==nextAdmin?[nextAdmin?'Rôle : administrateur':'Rôle : membre']:[]),...(old.isActive!==nextActive?[nextActive?'Compte réactivé':'Compte suspendu']:[])].join(' ; ');
      await tx.adminAudit.create({data:{actorId,targetId:id,action:'USER_UPDATE',detail}});
      return {item,suspended};
    });
    if(result.suspended)this.sessions.revoke(id);
    return result.item;
  }
  async content(kind:AdminContentKind,search='',page=1){
    this.kind(kind);const skip=(page-1)*pageSize,term=search.trim();
    if(kind==='commentaires')return this.comments(term,page);
    const names=term?[{author:{firstName:{contains:term,mode:'insensitive' as const}}},{author:{lastName:{contains:term,mode:'insensitive' as const}}}]:[];
    if(kind==='stories'){
      const where:Prisma.StoryWhereInput=term?{OR:[{title:{contains:term,mode:'insensitive'}},{caption:{contains:term,mode:'insensitive'}},...names]}:{};
      const [rows,total]=await this.db.$transaction([
        this.db.story.findMany({where,select:{id:true,title:true,caption:true,createdAt:true,author:{select:publicAuthor},_count:{select:{comments:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],skip,take:pageSize}),
        this.db.story.count({where}),
      ]);
      return this.page(rows.map(row=>({id:row.id,title:row.title,content:row.caption,createdAt:row.createdAt,author:row.author,commentCount:row._count.comments})),total,page);
    }
    const space:PostSpace=kind==='revue'?'REVUE':'LINES';
    const where:Prisma.PostWhereInput={space,...(term?{OR:[{content:{contains:term,mode:'insensitive'}},...names]}:{})};
    const [rows,total]=await this.db.$transaction([
      this.db.post.findMany({where,select:{id:true,content:true,createdAt:true,author:{select:publicAuthor},_count:{select:{comments:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],skip,take:pageSize}),
      this.db.post.count({where}),
    ]);
    return this.page(rows.map(row=>({id:row.id,title:row.content.split('\n')[0].trim().slice(0,100)||(kind==='revue'?'Publication avec média':'Discussion'),content:row.content,createdAt:row.createdAt,author:row.author,commentCount:row._count.comments})),total,page);
  }
  private async comments(term:string,page:number){
    const union=Prisma.sql`WITH combined AS (
      SELECT c.id,c.content,c."createdAt",u.id AS "authorId",u."firstName",u."lastName",
        CASE WHEN p.space='REVUE' THEN 'revue' ELSE 'lignes' END AS source,LEFT(p.content,100) AS title
      FROM "Comment" c JOIN "Post" p ON p.id=c."postId" JOIN "User" u ON u.id=c."authorId"
      UNION ALL
      SELECT 'story:'||c.id,c.content,c."createdAt",u.id,u."firstName",u."lastName",'stories',s.title
      FROM "StoryComment" c JOIN "Story" s ON s.id=c."storyId" JOIN "User" u ON u.id=c."authorId"
    ), filtered AS (SELECT * FROM combined WHERE
      strpos(lower(content),lower(${term}))>0 OR strpos(lower(title),lower(${term}))>0 OR
      strpos(lower("firstName"||' '||"lastName"),lower(${term}))>0)`;
    type Row={id:string;content:string;createdAt:Date;authorId:string;firstName:string;lastName:string;source:'revue'|'lignes'|'stories';title:string};
    const [rows,counts]=await this.db.$transaction([
      this.db.$queryRaw<Row[]>(Prisma.sql`${union} SELECT * FROM filtered ORDER BY "createdAt" DESC,id DESC LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}`),
      this.db.$queryRaw<{total:bigint}[]>(Prisma.sql`${union} SELECT count(*) AS total FROM filtered`),
    ]);
    return this.page(rows.map(row=>({id:row.id,title:row.title||'Commentaire',content:row.content,createdAt:row.createdAt,author:{id:row.authorId,firstName:row.firstName,lastName:row.lastName},source:row.source,commentCount:0})),Number(counts[0]?.total??0),page);
  }
  async preview(rawKind:string,id:string,page=1){
    const kind=this.kind(rawKind);this.validateId(id);
    const commentSelect={id:true,content:true,createdAt:true,author:{select:publicAuthor}} as const;
    const commentList={select:commentSelect,orderBy:[{createdAt:'asc' as const},{id:'asc' as const}],skip:(page-1)*50,take:50};
    const postSelect={id:true,space:true,content:true,createdAt:true,author:{select:publicAuthor},images:{select:{id:true,url:true,mimeType:true}},comments:commentList,_count:{select:{comments:true}}} as const;
    const storySelect={id:true,title:true,caption:true,createdAt:true,author:{select:publicAuthor},mimeType:true,demoIndex:true,comments:commentList,_count:{select:{comments:true}}} as const;
    if(kind==='commentaires'){
      if(id.startsWith('story:')){
        const cid=id.slice(6);this.validateId(cid);
        const row=await this.db.storyComment.findUnique({where:{id:cid},select:{...commentSelect,story:{select:storySelect}}});
        if(!row)throw new NotFoundException();
        const {story,...target}=row;
        return {kind:'stories',target:{...target,id},story,post:null};
      }
      const row=await this.db.comment.findUnique({where:{id},select:{...commentSelect,post:{select:postSelect}}});
      if(!row)throw new NotFoundException();
      const {post,...target}=row;
      return {kind:post.space==='REVUE'?'revue':'lignes',target,post,story:null};
    }
    if(kind==='stories'){
      const story=await this.db.story.findUnique({where:{id},select:storySelect});
      if(!story)throw new NotFoundException();
      return {kind,target:null,story,post:null};
    }
    const post=await this.db.post.findFirst({where:{id,space:kind==='revue'?'REVUE':'LINES'},select:postSelect});
    if(!post)throw new NotFoundException();
    return {kind,target:null,post,story:null};
  }
  async deleteContent(actorId:string,rawKind:string,id:string){
    const kind=this.kind(rawKind);this.validateId(id);
    return this.transaction(async tx=>{
      const actor=await this.ensureActor(tx,actorId);
      if(kind==='stories'){
        if(!await tx.story.findUnique({where:{id},select:{id:true}}))throw new NotFoundException('Story introuvable.');
        await tx.story.delete({where:{id},select:{id:true}});
      }else if(kind==='commentaires'){
        if(id.startsWith('story:')){
          const commentId=id.slice(6);this.validateId(commentId);
          if(!await tx.storyComment.findUnique({where:{id:commentId},select:{id:true}}))throw new NotFoundException('Commentaire introuvable.');
          await tx.storyComment.delete({where:{id:commentId},select:{id:true}});
        }else{
          if(!await tx.comment.findUnique({where:{id},select:{id:true}}))throw new NotFoundException('Commentaire introuvable.');
          await tx.comment.delete({where:{id},select:{id:true}});
        }
      }else{
        await this.postService.deletePostWithin(tx,id,actor,kind==='revue'?'REVUE':'LINES',true);
      }
      await tx.adminAudit.create({data:{actorId,targetId:id,action:'CONTENT_DELETE',detail:'Suppression : '+kind}});
      return {success:true};
    });
  }
  async audit(page=1){
    const [items,total]=await this.db.$transaction([
      this.db.adminAudit.findMany({select:{id:true,action:true,targetId:true,actorId:true,createdAt:true,detail:true},orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*pageSize,take:pageSize}),
      this.db.adminAudit.count(),
    ]);
    const ids=Array.from(new Set(items.map(item=>item.actorId)));
    const people=ids.length?await this.db.user.findMany({where:{id:{in:ids}},select:publicAuthor}):[];
    const byId=new Map(people.map(person=>[person.id,person]));
    return this.page(items.map(item=>({...item,actor:byId.get(item.actorId)??null})),total,page);
  }
}
