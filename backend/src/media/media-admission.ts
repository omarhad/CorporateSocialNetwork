import { CallHandler, ExecutionContext, HttpException, HttpStatus, Injectable, mixin, NestInterceptor, PayloadTooLargeException } from '@nestjs/common';
import { Request } from 'express';
import { lastValueFrom, of } from 'rxjs';

const MAX_CONCURRENT=2;
const MAX_RESERVED_BYTES=100*1024*1024;
const MULTIPART_OVERHEAD=1024*1024;

/** Process-local conservative reservations. Two admitted requests may reserve 100 MiB
 * of file payload; parser copies/decoding keep additional bounded working memory.
 * A reverse proxy must also enforce body/time limits across all workers. */
export class MediaAdmissionBudget {
  private readonly members=new Set<string>();
  private reserved=0;
  acquire(memberId:string,maxBytes:number){
    if(!memberId || !Number.isSafeInteger(maxBytes) || maxBytes<1 || maxBytes>MAX_RESERVED_BYTES)throw new Error('Invalid media reservation');
    if(this.members.has(memberId)||this.members.size>=MAX_CONCURRENT||this.reserved+maxBytes>MAX_RESERVED_BYTES)
      throw new HttpException('Trop de transferts simultanés. Réessayez.',HttpStatus.TOO_MANY_REQUESTS);
    this.members.add(memberId);
    this.reserved+=maxBytes;
    let released=false;
    return ()=>{
      if(released)return;
      released=true;
      this.members.delete(memberId);
      this.reserved-=maxBytes;
    };
  }
}
const processBudget=new MediaAdmissionBudget();
/** Discard a rejected client's in-flight multipart transport, not its contents.
 * Most clients finish sending very quickly; bounded wait prevents EPIPE/ECONNRESET
 * while never retaining bytes or waiting indefinitely on an abusive peer. */
export async function drainRejectedMultipart(req:Request){
  if(!req.is('multipart/form-data')||req.readableEnded||req.destroyed)return;
  await new Promise<void>(resolve=>{
    let timer:ReturnType<typeof setTimeout>;
    const done=()=>{
      clearTimeout(timer);
      req.removeListener('end',done);req.removeListener('close',done);req.removeListener('error',done);
      resolve();
    };
    req.once('end',done);req.once('close',done);req.once('error',done);
    timer=setTimeout(done,1500);
    req.resume();
  });
}

export function mediaAdmission(maxBytes:number){
  @Injectable()
  class MediaAdmissionInterceptor implements NestInterceptor {
    async intercept(context:ExecutionContext,next:CallHandler){
      const req=context.switchToHttp().getRequest<Request & {user?:{id:string}}>();
      if(!req.is('multipart/form-data'))return next.handle();
      const rawLength=req.headers['content-length'];
      if(rawLength!==undefined){
        const length=Number(rawLength);
        if(!Number.isSafeInteger(length)||length<0||length>maxBytes+MULTIPART_OVERHEAD)
          {await drainRejectedMultipart(req);throw new PayloadTooLargeException('Le transfert dépasse la taille maximale.');}
      }
      let release:()=>void;
      try{release=processBudget.acquire(req.user?.id??'',maxBytes);}catch(error){await drainRejectedMultipart(req);throw error;}
      try {
        // Do not release a reservation merely because the HTTP subscriber is
        // disconnected: decoding or a database commit may still be running.
        // Await the actual handler (including nested Multer interceptor) to settle.
        return of(await lastValueFrom(next.handle(),{defaultValue:undefined}));
      } finally {release();}
    }
  }
  return mixin(MediaAdmissionInterceptor);
}