import { Post } from '../config/types';
import {getSessionToken,sessionExpired} from '../config/session';

export type LineUpdate=Post[]|{type:'snapshot';posts:Post[]}|{type:'delta';upserts:Post[];removed:string[]};
export async function connectLines(signal:AbortSignal,receive:(update:LineUpdate)=>void,connection:(online:boolean)=>void,unauthorized:()=>void){
 const token=getSessionToken();
 const sleep=()=>new Promise<void>(resolve=>{
  if(signal.aborted){resolve();return;}
  const done=()=>{clearTimeout(timeout);signal.removeEventListener('abort',done);resolve();};
  const timeout=window.setTimeout(done,2000);signal.addEventListener('abort',done,{once:true});
 });
 while(!signal.aborted&&token&&getSessionToken()===token){
  try{
   const response=await fetch((process.env.REACT_APP_API_URL||'')+'/post/events?format=delta&commentsLimit=50',{headers:{Authorization:'Bearer '+token},signal});
   if(response.status===401){if(!signal.aborted&&getSessionToken()===token){sessionExpired(token);unauthorized();}return;}
   if(!response.ok||!response.body)throw new Error('Connexion au flux impossible');
   connection(true);
   const reader=response.body.getReader(),decoder=new TextDecoder();let pending='';
   try{
    while(!signal.aborted&&getSessionToken()===token){
     const {value,done}=await reader.read();if(done)break;
     pending+=decoder.decode(value,{stream:true});pending=pending.replace(/\r\n/g,'\n');
     if(pending.length>32*1024*1024)throw new Error('Flux trop volumineux');
     let boundary=pending.indexOf('\n\n');
     while(boundary>=0){
      const block=pending.slice(0,boundary);pending=pending.slice(boundary+2);
      const data=block.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
      if(data){const result=JSON.parse(data);if(Array.isArray(result)||result?.type==='snapshot'&&Array.isArray(result.posts)||result?.type==='delta'&&Array.isArray(result.upserts)&&Array.isArray(result.removed))receive(result);}
      boundary=pending.indexOf('\n\n');
     }
    }
   }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  }catch{/* Reconnexion, sauf arrêt volontaire */}
  if(!signal.aborted&&getSessionToken()===token){connection(false);await sleep();}
 }
}
