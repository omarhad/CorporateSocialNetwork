import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_POST_TOTAL_BYTES, MAX_POST_PHOTO_BYTES } from '../src/post/post-limits';

describe('Persisted photo quota (isolated PostgreSQL)',()=>{
 let app:INestApplication,db:PrismaService;
 const ids:string[]=[];
 const signup=async()=>{
  const r=await request(app.getHttpServer()).post('/auth/signup').send({email:randomUUID()+'@media-review.invalid',password:randomUUID(),firstName:'QA',lastName:'Media'}).expect(201);
  ids.push(r.body.user.id);return {id:r.body.user.id,token:'Bearer '+r.body.token};
 };
 beforeAll(async()=>{
  if(!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw new Error('Use isolated TEST_DATABASE_URL matching DATABASE_URL');
  const fixture=await Test.createTestingModule({imports:[AppModule]}).compile();
  app=fixture.createNestApplication();db=fixture.get(PrismaService);await app.init();
 });
 afterAll(async()=>{
  if(db&&ids.length){await db.image.deleteMany({where:{post:{authorId:{in:ids}}}});await db.post.deleteMany({where:{authorId:{in:ids}}});await db.user.deleteMany({where:{id:{in:ids}}});}
  await app?.close();
 });
 it('allows only one concurrent append to a publication containing 24 images',async()=>{
  const user=await signup(),http=request(app.getHttpServer());
  const post=await db.post.create({data:{authorId:user.id,space:'REVUE',content:'QA'}});
  await db.image.createMany({data:Array.from({length:24},()=>({postId:post.id,url:'/atelier-assets/atelier.jpg'}))});
  const results=await Promise.all([0,1].map(()=>http.put('/post/'+post.id).set('Authorization',user.token).send({images:['/atelier-assets/canal.jpg']})));
  expect(results.filter(x=>x.status===200)).toHaveLength(1);
  expect(results.filter(x=>[400,409].includes(x.status))).toHaveLength(1);
  expect(await db.image.count({where:{postId:post.id}})).toBe(25);
 });
 it('rejects cumulative bytes over 50MiB and rejects other member before media processing',async()=>{
  const [user,other]=await Promise.all([signup(),signup()]),http=request(app.getHttpServer());
  const post=await db.post.create({data:{authorId:user.id,space:'REVUE',content:'QA'}});
  // Generate bytes inside PostgreSQL; avoid serializing 50MiB through the ORM.
  for(let i=0;i<MAX_POST_TOTAL_BYTES/MAX_POST_PHOTO_BYTES;i++){
   await db.$executeRaw`INSERT INTO "Image" ("id","url","mimeType","postId","media") VALUES (${randomUUID()},'', 'image/png',${post.id},decode(repeat('00',${MAX_POST_PHOTO_BYTES}::integer),'hex'))`;
  }
  await http.put('/post/'+post.id).set('Authorization',user.token).attach('images',Buffer.from('bad'),'bad.png').expect(413);
  await http.put('/post/'+post.id).set('Authorization',other.token).attach('images',Buffer.from('bad'),'bad.png').expect(403);
  expect(await db.image.count({where:{postId:post.id}})).toBe(10);
 });
});