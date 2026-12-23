import { Controller, INestApplication, Post, Req, UseInterceptors } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Request, Response, NextFunction } from 'express';
import * as request from 'supertest';
import { mediaAdmission } from './media-admission';
import { applyHttpSecurity, trustedProxyAddresses } from './http-security';

let hold:Promise<void>;
let arrive:(id:string)=>void;
@Controller('upload')
class UploadController{
 @Post()
 @UseInterceptors(mediaAdmission(1024),FileInterceptor('file',{storage:memoryStorage(),limits:{fileSize:1024,files:1}}))
 async upload(@Req() req:Request & {user:{id:string}}){
  arrive(req.user.id);
  await hold;
  return {accepted:true};
 }
}

describe('HTTP media admission and security headers',()=>{
 let app:INestApplication;
 beforeAll(async()=>{
  const module=await Test.createTestingModule({controllers:[UploadController]}).compile();
  app=module.createNestApplication();
  app.use((req:Request & {user?:{id:string}},_res:Response,next:NextFunction)=>{req.user={id:String(req.headers['x-test-member'])};next();});
  applyHttpSecurity(app,['http://127.0.0.1:3001']);
  await app.init();
 });
 afterAll(async()=>{await app?.close();});
 it('reserves one slot per member and at most two process-wide, releasing on completion',async()=>{
  let finish:()=>void;
  hold=new Promise<void>(resolve=>{finish=resolve;});
  let firstArrive:()=>void,secondArrive:()=>void;
  const firstEntered=new Promise<void>(resolve=>{firstArrive=resolve;});
  const secondEntered=new Promise<void>(resolve=>{secondArrive=resolve;});
  arrive=id=>{if(id==='a')firstArrive();else if(id==='b')secondArrive();};
  const upload=(member:string)=>request(app.getHttpServer()).post('/upload').set('x-test-member',member).attach('file',Buffer.from('abc'),'photo');
  let first:Promise<any>|undefined,second:Promise<any>|undefined;
  try{
   first=upload('a').then(response=>response);
   await firstEntered;
   await upload('a').expect(429);
   second=upload('b').then(response=>response);
   await secondEntered;
   await upload('c').expect(429);
  }finally{finish!();await Promise.all([first,second]);}
  expect((await first)?.statusCode).toBe(201);
  expect((await second)?.statusCode).toBe(201);
  await upload('c').expect(201);
 },20000);
 it('rejects oversized files and frees the member slot on parse errors',async()=>{
  hold=Promise.resolve();arrive=()=>{};
  const http=request(app.getHttpServer());
  await http.post('/upload').set('x-test-member','oversize').attach('file',Buffer.alloc(1025),'photo').expect(413);
  await http.post('/upload').set('x-test-member','oversize').attach('file',Buffer.alloc(1024),'photo').expect(201);
 });
 it('sets no-store, nosniff, frame protections and allowlisted CORS even on errors',async()=>{
  const http=request(app.getHttpServer());
  const allowed=await http.get('/unknown').set('Origin','http://127.0.0.1:3001').expect(404);
  expect(allowed.headers['cache-control']).toBe('private, no-store');
  expect(allowed.headers['x-content-type-options']).toBe('nosniff');
  expect(allowed.headers['x-powered-by']).toBeUndefined();
  expect(allowed.headers['x-frame-options']).toBe('DENY');
  expect(allowed.headers['access-control-allow-origin']).toBe('http://127.0.0.1:3001');
  const denied=await http.get('/unknown').set('Origin','https://foreign.example').expect(404);
  expect(denied.headers['access-control-allow-origin']).toBeUndefined();
 });
 it('requires explicit non-unrestricted trusted proxies',()=>{
  expect(trustedProxyAddresses('127.0.0.1,10.15.0.0/16,::1')).toEqual(['127.0.0.1','10.15.0.0/16','::1']);
  expect(trustedProxyAddresses(undefined)).toEqual([]);
  for(const unrestricted of ['true','*','loopback','0.0.0.0/0','::/0','example.com','127.0.0.1/99'])expect(()=>trustedProxyAddresses(unrestricted)).toThrow();
 });
});