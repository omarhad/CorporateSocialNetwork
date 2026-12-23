import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../prisma/prisma.service';
import { join } from 'path';

describe('Administration (isolated PostgreSQL)',()=>{
  let app:INestApplication,db:PrismaService;
  type Account={id:string;email:string;password:string;token:string};
  let admin:Account,member:Account,otherAdmin:Account;
  const ids:string[]=[];
  const signup=async(name:string)=>{
    const email=randomUUID()+'@admin-review.invalid',password=randomUUID();
    const response=await request(app.getHttpServer()).post('/auth/signup').send({email,password,firstName:'AdminReview',lastName:name}).expect(201);
    ids.push(response.body.user.id);
    return {id:response.body.user.id,email,password,token:'Bearer '+response.body.token};
  };
  beforeAll(async()=>{
    if(!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Use an isolated TEST_DATABASE_URL matching DATABASE_URL');
    const fixture=await Test.createTestingModule({imports:[AppModule]}).compile();
    app=fixture.createNestApplication();db=fixture.get(PrismaService);await app.init();
    admin=await signup('Principal');member=await signup('Membre');otherAdmin=await signup('Second');
    // Provision fixture roles ONLY inside the disposable isolated test DB.
    await db.user.updateMany({where:{id:{in:[admin.id,otherAdmin.id]}},data:{isAdmin:true}});
  });
  afterAll(async()=>{
    if(db&&ids.length){
      await db.adminAudit.deleteMany({where:{OR:[{actorId:{in:ids}},{targetId:{in:ids}}]}});
      await db.storyLike.deleteMany({where:{userId:{in:ids}}});
      await db.storyComment.deleteMany({where:{OR:[{authorId:{in:ids}},{story:{authorId:{in:ids}}}]}});
      await db.story.deleteMany({where:{authorId:{in:ids}}});
      await db.comment.deleteMany({where:{OR:[{authorId:{in:ids}},{post:{authorId:{in:ids}}}]}});
      await db.image.deleteMany({where:{post:{authorId:{in:ids}}}});
      await db.post.deleteMany({where:{authorId:{in:ids}}});
      await db.user.deleteMany({where:{id:{in:ids}}});
    }
    await app?.close();
  });
  it('protects all admin routes and validates input',async()=>{
    const http=request(app.getHttpServer());
    await http.get('/admin/overview').expect(401);
    await http.get('/admin/overview').set('Authorization',member.token).expect(403);
    await http.get('/admin/users').set('Authorization',member.token).expect(403);
    await http.get('/admin/content?kind=revue').set('Authorization',member.token).expect(403);
    await http.get('/admin/audit').set('Authorization',member.token).expect(403);
    await http.patch('/admin/users/'+member.id).set('Authorization',member.token).send({isAdmin:true}).expect(403);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({isAdmin:'true'}).expect(400);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({password:'unsafe'}).expect(400);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({}).expect(400);
    await http.get('/admin/users?page=0').set('Authorization',admin.token).expect(400);
    await http.get('/admin/content?kind=unknown').set('Authorization',admin.token).expect(400);
    await http.put('/user/profile?id='+member.id).set('Authorization',member.token).send({isAdmin:true}).expect(400);
    await http.put('/user/profile?id='+member.id).set('Authorization',admin.token).send({firstName:'Not allowed'}).expect(403);
    await http.delete('/user/profile?id='+member.id).set('Authorization',admin.token).expect(403);
    await http.delete('/user/profile?id='+admin.id).set('Authorization',admin.token).expect(403);
  });
  it('returns bounded directory and aggregate values without secrets',async()=>{
    const http=request(app.getHttpServer());
    const overview=await http.get('/admin/overview').set('Authorization',admin.token).expect(200);
    expect(overview.body.users).toBeGreaterThanOrEqual(3);
    expect(overview.body.admins).toBeGreaterThanOrEqual(2);
    expect(overview.body).toHaveProperty('comments');
    const users=await http.get('/admin/users?search=AdminReview%20Membre&page=1').set('Authorization',admin.token).expect(200);
    expect(users.body.items.find((u:{id:string})=>u.id===member.id)).toMatchObject({id:member.id,email:member.email,isAdmin:false,isActive:true});
    expect(users.body.pageSize).toBe(20);
    expect(users.text).not.toContain('"password"');
    expect(users.text).not.toContain('"avatarMedia"');
    expect(users.text).not.toContain('"sessionVersion"');
  });
  it('changes roles, audits mutations, and invalidates suspended tokens even after reactivation',async()=>{
    const http=request(app.getHttpServer());
    await http.patch('/admin/users/'+admin.id).set('Authorization',admin.token).send({isAdmin:false}).expect(403);
    await http.patch('/admin/users/'+admin.id).set('Authorization',admin.token).send({isActive:false}).expect(403);
    const promote=await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({isAdmin:true}).expect(200);
    expect(promote.body.isAdmin).toBe(true);
    await http.get('/admin/overview').set('Authorization',member.token).expect(200);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({isAdmin:false}).expect(200);
    await http.get('/admin/overview').set('Authorization',member.token).expect(403);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({isActive:false}).expect(200);
    await http.get('/auth/me').set('Authorization',member.token).expect(401);
    await http.get('/post').set('Authorization',member.token).expect(401);
    await http.get('/post/events').set('Authorization',member.token).expect(401);
    await http.post('/auth/login').send({email:member.email,password:member.password}).expect(401);
    await http.patch('/admin/users/'+member.id).set('Authorization',admin.token).send({isActive:true}).expect(200);
    await http.get('/auth/me').set('Authorization',member.token).expect(401);
    const login=await http.post('/auth/login').send({email:member.email,password:member.password}).expect(201);
    member.token='Bearer '+login.body.token;
    await http.get('/auth/me').set('Authorization',member.token).expect(200);
    const audit=await http.get('/admin/audit').set('Authorization',admin.token).expect(200);
    expect(audit.body.items.filter((r:{targetId:string;action:string})=>r.targetId===member.id&&r.action==='USER_UPDATE').length).toBe(4);
    expect(audit.text).not.toContain(member.password);
  });
  it('moderates all content types and individual comments with audited atomic deletes',async()=>{
    const http=request(app.getHttpServer());
    const revue=await http.post('/post').set('Authorization',member.token).field('content','AdminReview revue').attach('images',join(__dirname,'../../frontend/public/atelier-assets/atelier.jpg')).expect(201);
    const lines=await http.post('/post?space=LINES').set('Authorization',member.token).send({content:'AdminReview lignes'}).expect(201);
    const story=await db.story.create({data:{title:'AdminReview story',caption:'Test',authorId:member.id},select:{id:true}});
    const rc=await http.post('/comments').set('Authorization',member.token).send({postId:revue.body.id,content:'AdminReview post comment'}).expect(201);
    const sc=await http.post('/stories/'+story.id+'/comment').set('Authorization',member.token).send({content:'AdminReview story comment'}).expect(201);
    const rcRemains=await http.post('/comments').set('Authorization',member.token).send({postId:revue.body.id,content:'AdminReview cascade comment'}).expect(201);
    for(const [kind,id] of [['revue',revue.body.id],['lignes',lines.body.id],['stories',story.id]]){
      const list=await http.get('/admin/content?kind='+kind+'&search=AdminReview').set('Authorization',admin.token).expect(200);
      expect(list.body.items.some((x:{id:string})=>x.id===id)).toBe(true);
      expect(list.text).not.toContain('"media"');
    }
    const comments=await http.get('/admin/content?kind=commentaires&search=AdminReview').set('Authorization',admin.token).expect(200);
    expect(comments.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({id:rc.body.id,source:'revue'}),
      expect.objectContaining({id:'story:'+sc.body.id,source:'stories'}),
    ]));
    const detail='/admin/content/revue/'+revue.body.id;
    await http.get(detail).expect(401);
    await http.get(detail).set('Authorization',member.token).expect(403);
    await http.get(detail+'?page=0').set('Authorization',admin.token).expect(400);
    const preview=await http.get(detail).set('Authorization',admin.token).expect(200);
    expect(preview.body.post.images).toHaveLength(1);
    expect(preview.body.post.comments).toHaveLength(2);
    expect(preview.text).not.toContain('"media"');
    expect(preview.text).not.toContain('"password"');
    await http.get('/admin/content/lignes/'+revue.body.id).set('Authorization',admin.token).expect(404);
    await http.get('/admin/content/lignes/'+lines.body.id).set('Authorization',admin.token).expect(200);
    await http.get('/admin/content/stories/'+story.id).set('Authorization',admin.token).expect(200);
    const pc=await http.get('/admin/content/commentaires/'+rc.body.id).set('Authorization',admin.token).expect(200);
    expect(pc.body.target.id).toBe(rc.body.id);expect(pc.body.post.id).toBe(revue.body.id);
    const svc=await http.get('/admin/content/commentaires/'+encodeURIComponent('story:'+sc.body.id)).set('Authorization',admin.token).expect(200);
    expect(svc.body.target.id).toBe('story:'+sc.body.id);expect(svc.body.story.id).toBe(story.id);
    await http.delete('/admin/content/revue/'+revue.body.id).set('Authorization',member.token).expect(403);
    await http.delete('/post/'+revue.body.id).set('Authorization',admin.token).expect(403);
    await http.delete('/comments/'+rc.body.id).set('Authorization',admin.token).expect(403);
    await http.delete('/admin/content/lignes/'+revue.body.id).set('Authorization',admin.token).expect(404);
    await http.delete('/admin/content/commentaires/'+rc.body.id).set('Authorization',admin.token).expect(200);
    await http.delete('/admin/content/commentaires/'+encodeURIComponent('story:'+sc.body.id)).set('Authorization',admin.token).expect(200);
    expect(await db.comment.findUnique({where:{id:rc.body.id}})).toBeNull();
    expect(await db.storyComment.findUnique({where:{id:sc.body.id}})).toBeNull();
    await http.delete('/admin/content/revue/'+revue.body.id).set('Authorization',admin.token).expect(200);
    expect(await db.image.count({where:{postId:revue.body.id}})).toBe(0);
    expect(await db.comment.findUnique({where:{id:rcRemains.body.id}})).toBeNull();
    await http.delete('/admin/content/lignes/'+lines.body.id).set('Authorization',admin.token).expect(200);
    await http.delete('/admin/content/stories/'+story.id).set('Authorization',admin.token).expect(200);
    const audit=await http.get('/admin/audit').set('Authorization',admin.token).expect(200);
    expect(audit.body.items.filter((r:{action:string})=>r.action==='CONTENT_DELETE').length).toBeGreaterThanOrEqual(5);
  },30000);
  it('allows ordinary members to reply to a particular Lignes message, including emoji, while rejecting cross-thread targets',async()=>{
    const http=request(app.getHttpServer());
    const line=await http.post('/post?space=LINES').set('Authorization',member.token).send({content:'Discussion ciblée'}).expect(201);
    const other=await http.post('/post?space=LINES').set('Authorization',member.token).send({content:'Autre discussion'}).expect(201);
    const first=await http.post('/comments').set('Authorization',member.token).send({postId:line.body.id,content:'Message initial'}).expect(201);
    const quote=await http.post('/comments').set('Authorization',member.token).send({postId:line.body.id,content:'Réponse 👍',replyToId:first.body.id}).expect(201);
    expect(quote.body.replyToId).toBe(first.body.id);
    expect(quote.body.content).toBe('Réponse 👍');
    const root=await http.post('/comments').set('Authorization',member.token).send({postId:line.body.id,content:'Réponse à la racine',replyToId:line.body.id}).expect(201);
    expect(root.body.replyToRoot).toBe(true);
    await http.post('/comments').set('Authorization',member.token).send({postId:other.body.id,content:'Non',replyToId:first.body.id}).expect(404);
    const read=await http.get('/post/'+line.body.id).set('Authorization',member.token).expect(200);
    expect(read.body.comments.find((c:{id:string})=>c.id===quote.body.id)).toMatchObject({replyToId:first.body.id,content:'Réponse 👍'});
    await http.delete('/admin/content/commentaires/'+first.body.id).set('Authorization',admin.token).expect(200);
    const remaining=await db.comment.findUnique({where:{id:quote.body.id}});
    expect(remaining).toMatchObject({content:'Réponse 👍',replyToId:null});
    expect(await db.post.findUnique({where:{id:line.body.id}})).not.toBeNull();
  });
  it('persists independent message reactions for ordinary members and removes them without deleting messages',async()=>{
    const http=request(app.getHttpServer());
    const line=await http.post('/post?space=LINES').set('Authorization',member.token).send({content:'Réactions Lignes'}).expect(201);
    const revue=await http.post('/post').set('Authorization',member.token).send({content:'Réactions Revue'}).expect(201);
    const c=await http.post('/comments').set('Authorization',member.token).send({postId:line.body.id,content:'Message à réagir'}).expect(201);
    const rc=await http.post('/comments').set('Authorization',member.token).send({postId:revue.body.id,content:'Commentaire à réagir'}).expect(201);
    const target='/like/reaction/post/'+line.body.id,comment='/like/reaction/comment/'+c.body.id,revueComment='/like/reaction/comment/'+rc.body.id;
    await http.put(target).send({emoji:'👍',active:true}).expect(401);
    await http.put(target).set('Authorization',member.token).send({emoji:'not an emoji',active:true}).expect(400);
    await http.put(target).set('Authorization',member.token).send({emoji:'👍',active:'true'}).expect(400);
    await http.put('/like/reaction/post/'+revue.body.id).set('Authorization',member.token).send({emoji:'👍',active:true}).expect(404);
    for(const url of [target,comment,revueComment]){
      await http.put(url).set('Authorization',member.token).send({emoji:'👍',active:true}).expect(200);
      await http.put(url).set('Authorization',member.token).send({emoji:'👍',active:true}).expect(200);
      await http.put(url).set('Authorization',otherAdmin.token).send({emoji:'👍',active:true}).expect(200);
      await http.put(url).set('Authorization',member.token).send({emoji:'👩‍💻',active:true}).expect(200);
    }
    const reread=await http.get('/post/'+line.body.id).set('Authorization',member.token).expect(200);
    expect(reread.body.reactions).toHaveLength(3);
    expect(reread.body.comments.find((item:{id:string})=>item.id===c.body.id).reactions).toHaveLength(3);
    const rereadRevue=await http.get('/post/'+revue.body.id).set('Authorization',member.token).expect(200);
    expect(rereadRevue.body.comments.find((item:{id:string})=>item.id===rc.body.id).reactions).toHaveLength(3);
    await http.put(comment).set('Authorization',member.token).send({emoji:'👍',active:false}).expect(200);
    expect(await db.commentReaction.count({where:{commentId:c.body.id,emoji:'👍'}})).toBe(1);
    expect(await db.comment.findUnique({where:{id:c.body.id}})).not.toBeNull();
    await http.delete('/admin/content/commentaires/'+c.body.id).set('Authorization',admin.token).expect(200);
    expect(await db.commentReaction.count({where:{commentId:c.body.id}})).toBe(0);
    expect(await db.post.findUnique({where:{id:line.body.id}})).not.toBeNull();
  });
  it('serializes competing demotions so at least one active admin remains',async()=>{
    const http=request(app.getHttpServer());
    const [a,b]=await Promise.all([
      http.patch('/admin/users/'+otherAdmin.id).set('Authorization',admin.token).send({isAdmin:false}),
      http.patch('/admin/users/'+admin.id).set('Authorization',otherAdmin.token).send({isAdmin:false}),
    ]);
    expect([a.status,b.status]).toContain(200);
    expect([a.status,b.status].every(x=>[200,403,409].includes(x))).toBe(true);
    expect(await db.user.count({where:{id:{in:[admin.id,otherAdmin.id]},isAdmin:true,isActive:true}})).toBeGreaterThanOrEqual(1);
  });
});
