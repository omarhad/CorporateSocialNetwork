import { INestApplication } from '@nestjs/common';
import { isIP } from 'net';
import { NextFunction, Request, Response } from 'express';

/** All responses are API responses, not static assets. Denies intermediary caching
 * even for errors/unauthenticated requests; explicit CORS remains necessary. */
export function secureApiHeaders(_req:Request,res:Response,next:NextFunction){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  next();
}
export function trustedProxyAddresses(raw:string|undefined){
  if(!raw?.trim())return [];
  const addresses=raw.split(',').map(value=>value.trim());
  for(const address of addresses){
    const [host,prefix,...rest]=address.split('/');
    const family=isIP(host);
    const bits=prefix===undefined?undefined:Number(prefix);
    if(!family||rest.length||(bits!==undefined&&(!/^\d+$/.test(prefix)||!Number.isInteger(bits)||bits<1||bits>(family===4?32:128))))
      throw new Error('TRUST_PROXY requires explicit IP addresses or CIDR networks (not unrestricted trust).');
  }
  return addresses;
}
export function applyHttpSecurity(app:INestApplication,origins:string[],trustedProxies:string[]=[]){
  const express=app.getHttpAdapter().getInstance();
  express.disable('x-powered-by');
  express.set('trust proxy',trustedProxies.length?trustedProxies:false);
  app.use(secureApiHeaders);
  app.enableCors({origin:origins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS','HEAD'],allowedHeaders:['Authorization','Content-Type','Last-Event-ID'],credentials:false});
  const server=app.getHttpServer();
  server.headersTimeout=15000;
  server.requestTimeout=120000;
  server.keepAliveTimeout=5000;
  server.maxHeadersCount=100;
}