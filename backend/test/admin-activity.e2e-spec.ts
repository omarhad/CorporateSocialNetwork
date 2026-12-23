import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../prisma/prisma.service';
type Day={date:string;posts:number;discussions:number;stories:number;comments:number};
describe('Administration activity (isolated PostgreSQL)',()=>{
 let app:INestApplication,db:PrismaService;
 const ids:string[]=[];
 async function signup(){
  const response=await request(app.getHttpServer()).post('/auth/signup').send({email:randomUUID()+'@activity-review.invalid',password:randomUUID(),firstName:'Activity',lastName:'QA'}).expect(201);
  const id:string=response.body.user.id;ids.push(id);return {id,token:'Bearer '+response.body.token};
 }
 beforeAll(async()=>{
  if(!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Use an isolated TEST_DATABASE_URL matching DATABASE_URL');
  const fixture=await Test.createTestingModule({imports:[AppModule]}).compile();
  app=fixture.createNestApplication();db=fixture.get(PrismaService);await app.init();
 });
 afterAll(async()=>{
  if(db&&ids.length){
   await db.storyComment.deleteMany({where:{authorId:{in:ids}}});
   await db.story.deleteMany({where:{authorId:{in:ids}}});
   await db.comment.deleteMany({where:{authorId:{in:ids}}});
   await db.post.deleteMany({where:{authorId:{in:ids}}});
   await db.user.deleteMany({where:{id:{in:ids}}});
  }
  await app?.close();
 });
 it('guards endpoint and counts retained records on the correct Paris calendar days',async()=>{
  const http=request(app.getHttpServer());
  const admin=await signup(),member=await signup();
  await db.user.update({where:{id:admin.id},data:{isAdmin:true},select:{id:true}});
  await http.get('/admin/activity').expect(401);
  await http.get('/admin/activity').set('Authorization',member.token).expect(403);
  const before=await http.get('/admin/activity').set('Authorization',admin.token).expect(200);
  expect(before.body.timezone).toBe('Europe/Paris');
  expect(before.body.days).toHaveLength(14);
  const days:Day[]=before.body.days;
  expect(days[0].date).toBe(before.body.from);expect(days[13].date).toBe(before.body.to);
  for(let i=1;i<days.length;i++)expect(Date.parse(days[i].date)-Date.parse(days[i-1].date)).toBe(86400000);
  const past=new Date(days[12].date+'T12:00:00Z'),outside=new Date(Date.parse(days[0].date+'T12:00:00Z')-86400000);
  const post=await db.post.create({data:{authorId:member.id,space:'REVUE',content:'Activity QA',createdAt:past}});
  await db.post.create({data:{authorId:member.id,space:'LINES',content:'Activity QA',createdAt:past}});
  await db.post.create({data:{authorId:member.id,space:'REVUE',content:'Outside period',createdAt:outside}});
  const story=await db.story.create({data:{authorId:member.id,title:'Activity QA',caption:'',createdAt:past}});
  await db.comment.create({data:{postId:post.id,authorId:member.id,content:'Activity QA',createdAt:past}});
  await db.storyComment.create({data:{storyId:story.id,authorId:member.id,content:'Activity QA',createdAt:past}});
  const after=await http.get('/admin/activity').set('Authorization',admin.token).expect(200);
  expect(after.body.days[12]).toEqual({date:days[12].date,posts:days[12].posts+1,discussions:days[12].discussions+1,stories:days[12].stories+1,comments:days[12].comments+2});
  expect(after.body.days[0]).toEqual(days[0]);
  expect(after.body.days).toHaveLength(14);
  await db.storyComment.deleteMany({where:{storyId:story.id}});
  const removed=await http.get('/admin/activity').set('Authorization',admin.token).expect(200);
  expect(removed.body.days[12].comments).toBe(days[12].comments+1);
 });
});
