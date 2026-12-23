import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../prisma/prisma.service';

describe('Feed concurrency and saved stories (isolated PostgreSQL)',()=>{
  let app:INestApplication,db:PrismaService;
  const ids:string[]=[];
  const signup=async()=>{
    const r=await request(app.getHttpServer()).post('/auth/signup').send({email:randomUUID()+'@feed-review.invalid',password:randomUUID(),firstName:'QA',lastName:'Feed'}).expect(201);
    ids.push(r.body.user.id);return {id:r.body.user.id,token:'Bearer '+r.body.token};
  };
  beforeAll(async()=>{
    if(!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Use an isolated TEST_DATABASE_URL matching DATABASE_URL');
    const fixture=await Test.createTestingModule({imports:[AppModule]}).compile();
    app=fixture.createNestApplication();db=fixture.get(PrismaService);await app.init();
  });
  afterAll(async()=>{
    if(db&&ids.length){
      await db.story.deleteMany({where:{authorId:{in:ids}}});
      await db.comment.deleteMany({where:{authorId:{in:ids}}});
      await db.post.deleteMany({where:{authorId:{in:ids}}});
      await db.user.deleteMany({where:{id:{in:ids}}});
    }
    await app?.close();
  });
  it('serializes only the same member and target while preserving quota and retries',async()=>{
    const users=await Promise.all(Array.from({length:5},()=>signup()));
    const post=await db.post.create({data:{authorId:users[0].id,space:'LINES',content:'Concurrency QA'}});
    const http=request(app.getHttpServer());
    await Promise.all(users.map(u=>http.put('/like/reaction/post/'+post.id).set('Authorization',u.token).send({emoji:'👍',active:true}).expect(200)));
    expect(await db.postReaction.count({where:{postId:post.id}})).toBe(5);
    const u=users[0];
    const emojis=['😀','😃','😄','😁','😆','😅','😂','🙂','🙃'];
    const results=await Promise.all(emojis.map(emoji=>http.put('/like/reaction/post/'+post.id).set('Authorization',u.token).send({emoji,active:true})));
    expect(results.filter(x=>x.status===200)).toHaveLength(7);
    expect(results.filter(x=>x.status===400)).toHaveLength(2);
    expect(await db.postReaction.count({where:{postId:post.id,userId:u.id}})).toBe(8);
    await Promise.all([0,1].map(()=>http.put('/like/reaction/post/'+post.id).set('Authorization',u.token).send({emoji:'👍',active:false}).expect(200)));
    expect(await db.postReaction.count({where:{postId:post.id,userId:u.id}})).toBe(7);
    await Promise.all([0,1].map(()=>http.post('/like/post/'+post.id).set('Authorization',u.token).expect(201)));
    expect(await db.post.count({where:{id:post.id,likes:{some:{id:u.id}}}})).toBe(0);
    await Promise.all([0,1].map(()=>http.put('/like/post/'+post.id).set('Authorization',u.token).send({active:true}).expect(200)));
    expect(await db.post.count({where:{id:post.id,likes:{some:{id:u.id}}}})).toBe(1);
  });
  it('returns chronological keyset pages with authors and a private saved list',async()=>{
    const [u,v]=await Promise.all([signup(),signup()]);
    const http=request(app.getHttpServer());
    const post=await db.post.create({data:{authorId:u.id,space:'LINES',content:'Pagination QA'}});
    const comments=[];
    for(let i=0;i<5;i++)comments.push(await db.comment.create({data:{postId:post.id,authorId:u.id,content:String(i),createdAt:new Date(100000+i*1000)}}));
    const page=await http.get('/comments/'+post.id+'?limit=2').set('Authorization',u.token).expect(200);
    expect(page.body.map((x:any)=>x.id)).toEqual(comments.slice(3).map(x=>x.id));
    expect(page.body[0].author.id).toBe(u.id);
    const previous=await http.get('/comments/'+post.id+'?limit=2&before='+page.body[0].id).set('Authorization',u.token).expect(200);
    expect(previous.body.map((x:any)=>x.id)).toEqual(comments.slice(1,3).map(x=>x.id));
    const story=await db.story.create({data:{title:'Private QA',caption:'',authorId:v.id}});
    await http.put('/stories/'+story.id+'/saved').send({active:true}).expect(401);
    await Promise.all([0,1].map(()=>http.put('/stories/'+story.id+'/saved').set('Authorization',u.token).send({active:true}).expect(200)));
    const saved=await http.get('/stories/saved').set('Authorization',u.token).expect(200);
    expect(saved.body.map((x:any)=>x.id)).toContain(story.id);
    expect(saved.body.find((x:any)=>x.id===story.id).saved).toBe(true);
    const other=await http.get('/stories/saved').set('Authorization',v.token).expect(200);
    expect(other.body.map((x:any)=>x.id)).not.toContain(story.id);
    const storyOther=await http.get('/stories').set('Authorization',v.token).expect(200);
    expect(storyOther.body.find((x:any)=>x.id===story.id).saved).toBe(false);
    await Promise.all([0,1].map(()=>http.post('/stories/'+story.id+'/like').set('Authorization',u.token).expect(201)));
    expect(await db.storyLike.count({where:{storyId:story.id,userId:u.id}})).toBe(0);
    await Promise.all([0,1].map(()=>http.put('/stories/'+story.id+'/like').set('Authorization',u.token).send({active:true}).expect(200)));
    expect(await db.storyLike.count({where:{storyId:story.id,userId:u.id}})).toBe(1);
    await http.put('/stories/'+story.id+'/saved').set('Authorization',u.token).send({active:false}).expect(200);
    expect(await db.storySave.count({where:{storyId:story.id,userId:u.id}})).toBe(0);
  });
  it('enforces bounded feed and detail, story comments and directory pagination server-side',async()=>{
    const u=await signup(),http=request(app.getHttpServer());
    const post=await db.post.create({data:{authorId:u.id,space:'REVUE',content:'Bounded QA'}});
    await db.comment.createMany({data:Array.from({length:55},(_,i)=>({postId:post.id,authorId:u.id,content:String(i),createdAt:new Date(100000+i*1000)}))});
    const feed=await http.get('/post?space=REVUE').set('Authorization',u.token).expect(200);
    const row=feed.body.find((x:any)=>x.id===post.id);
    expect(row._count.comments).toBe(55);expect(row.comments).toHaveLength(50);
    const detail=await http.get('/post/'+post.id).set('Authorization',u.token).expect(200);
    expect(detail.body._count.comments).toBe(55);expect(detail.body.comments.map((x:any)=>x.content)).toEqual(Array.from({length:50},(_,i)=>String(i+5)));
    await http.get('/post?commentsLimit=100').set('Authorization',u.token).expect(400);
    await http.get('/comments/'+post.id+'?limit=51').set('Authorization',u.token).expect(400);
    const story=await db.story.create({data:{authorId:u.id,title:'Bounded QA',caption:''}});
    await db.storyComment.createMany({data:Array.from({length:55},(_,i)=>({storyId:story.id,authorId:u.id,content:String(i),createdAt:new Date(100000+i*1000)}))});
    const stories=await http.get('/stories').set('Authorization',u.token).expect(200);
    const item=stories.body.find((x:any)=>x.id===story.id);
    expect(item._count.comments).toBe(55);expect(item.comments).toHaveLength(50);
    await http.get('/stories/'+story.id+'/comments').expect(401);
    await http.get('/stories/'+story.id+'/comments?limit=51').set('Authorization',u.token).expect(400);
    const old=await http.get('/stories/'+story.id+'/comments?before='+item.comments[0].id).set('Authorization',u.token).expect(200);
    expect(old.body.map((x:any)=>x.content)).toEqual(['0','1','2','3','4']);
    const part=await http.get('/user?limit=2&search=QA%20Feed').set('Authorization',u.token).expect(200);
    const next=await http.get('/user?limit=2&search=QA%20Feed&before='+part.body[1].id).set('Authorization',u.token).expect(200);
    expect(next.body).toHaveLength(2);expect(next.body.every((x:any)=>!part.body.some((y:any)=>y.id===x.id))).toBe(true);
    await http.get('/user?limit=51').set('Authorization',u.token).expect(400);
    await http.get('/user?search='+('a'.repeat(81))).set('Authorization',u.token).expect(400);
    // Mention occurs outside the visible 50-comment page. Accent/case and exact
    // token boundaries are checked on actual PostgreSQL (including C locale).
    await db.user.update({where:{id:u.id},data:{firstName:'Élodie'}});
    await db.comment.updateMany({where:{postId:post.id,content:'0'},data:{content:'Bonjour @ÉLODIE !'}});
    const falsePost=await db.post.create({data:{authorId:u.id,space:'REVUE',content:'@ÉlodieX @Élodie-test'}});
    const line=await db.post.create({data:{authorId:u.id,space:'LINES',content:'@Élodie'}});
    const truePost=await db.post.create({data:{authorId:u.id,space:'REVUE',content:'Bonjour @élodie.'}});
    const params={since:new Date(0).toISOString(),ids:[post.id,falsePost.id,line.id,truePost.id].join(',')};
    await http.get('/post/mentions').query(params).expect(401);
    const mentions=await http.get('/post/mentions').set('Authorization',u.token).query(params).expect(200);
    expect(new Set(mentions.body.postIds)).toEqual(new Set([post.id,truePost.id]));
    const later=await http.get('/post/mentions').set('Authorization',u.token).query({...params,since:new Date(100001).toISOString()}).expect(200);
    expect(later.body.postIds).not.toContain(post.id);
    await http.get('/post/mentions').set('Authorization',u.token).query({...params,ids:Array(101).fill(post.id).join(',')}).expect(400);
  });
});
