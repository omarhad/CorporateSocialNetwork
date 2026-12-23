import {Test} from '@nestjs/testing';
import {INestApplication} from '@nestjs/common';
import {randomBytes,randomUUID,createHash} from 'crypto';
import * as request from 'supertest';
import {AppModule} from '../src/app.module';
import {PrismaService} from '../prisma/prisma.service';
describe('Production invitations (isolated PostgreSQL)',()=>{
 let app:INestApplication,db:PrismaService;
 const email=randomUUID()+'@invite-qa.invalid',wrong=randomUUID()+'@invite-qa.invalid';
 const token=randomBytes(32).toString('base64url'),expired=randomBytes(32).toString('base64url');
 const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
 const password=randomUUID();
 const account={email,password,firstName:'Invite',lastName:'QA'};
 beforeAll(async()=>{
  if(!process.env.TEST_DATABASE_URL||process.env.DATABASE_URL!==process.env.TEST_DATABASE_URL)throw Error('Use isolated TEST_DATABASE_URL matching DATABASE_URL');
  const fixture=await Test.createTestingModule({imports:[AppModule]}).compile();app=fixture.createNestApplication();db=fixture.get(PrismaService);await app.init();
  await db.signupInvite.createMany({data:[{email,tokenHash:hash(token),expiresAt:new Date(Date.now()+60000)},{email,tokenHash:hash(expired),expiresAt:new Date(Date.now()-1000)}]});
 });
 afterAll(async()=>{
  if(db){await db.signupInvite.deleteMany({where:{tokenHash:{in:[hash(token),hash(expired)]}}});await db.user.deleteMany({where:{email:{in:[email,wrong]}}});}
  await app?.close();
 });
 it('rejects invalid/wrong/expired tokens, consumes a token only once and canonicalizes email',async()=>{
  const prior=process.env.NODE_ENV;const http=request(app.getHttpServer());
  try{
   process.env.NODE_ENV='production';
   await http.post('/auth/signup').send(account).expect(403);
   await http.post('/auth/signup').send({...account,inviteToken:expired}).expect(403);
   await http.post('/auth/signup').send({...account,email:wrong,inviteToken:token}).expect(403);
   const attempts=await Promise.all([http.post('/auth/signup').send({...account,email:email.toUpperCase(),inviteToken:token}),http.post('/auth/signup').send({...account,inviteToken:token})]);
   expect(attempts.map(x=>x.status).sort()).toEqual([201,403]);
   expect(await db.user.count({where:{email:{equals:email,mode:'insensitive'}}})).toBe(1);
   expect((await db.signupInvite.findUnique({where:{tokenHash:hash(token)}}))?.usedAt).not.toBeNull();
   await http.post('/auth/login').send({email:email.toUpperCase(),password}).expect(201);
   process.env.NODE_ENV='test';
   await http.post('/auth/signup').send({...account,email:email.toUpperCase()}).expect(409);
  }finally{if(prior===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=prior;}
 });
});