import {useEffect,useRef,useState} from 'react';
import {getSessionToken,subscribeSessionChange} from '../config/session';
import {useAuth} from './AuthContext';
import PostService from '../services/PostService';
import UserService from '../services/UserService';
import StoryService from '../services/StoryService';

type Kind='photo'|'avatar'|'video';
export type MediaStatus='idle'|'loading'|'ready'|'error';
type Value={url:string;status:MediaStatus};
type Entry={key:string;token:string;kind:Kind;id:string;max:number;state:'queued'|'pending'|'ready'|'error';refs:Set<(value:Value)=>void>;url:string;bytes:number;used:number;priority:number;expiry?:ReturnType<typeof setTimeout>;controller?:AbortController};
const MiB=1024*1024,MAX_BYTES=64*MiB,MAX_ENTRIES=128,MAX_PENDING=4;
const map=new Map<string,Entry>();
let bytes=0,reserved=0,pending=0,sequence=0;
const idle:Value={url:'',status:'idle'};
const loading:Value={url:'',status:'loading'};
function value(e:Entry):Value{return e.state==='ready'?{url:e.url,status:'ready'}:e.state==='error'?{url:'',status:'error'}:loading;}
function notify(e:Entry){const v=value(e);e.refs.forEach(fn=>fn(v));}
function drop(e:Entry){
 if(map.get(e.key)===e)map.delete(e.key);
 clearTimeout(e.expiry);e.controller?.abort();
 if(e.url){URL.revokeObjectURL?.(e.url);bytes-=e.bytes;e.url='';e.bytes=0;}
}
function prune(extra=0){
 const unused=[...map.values()].filter(e=>!e.refs.size&&e.state!=='pending').sort((a,b)=>a.used-b.used);
 while((bytes+reserved+extra>MAX_BYTES||map.size>MAX_ENTRIES)&&unused.length)drop(unused.shift()!);
}
function getBlob(e:Entry,signal:AbortSignal){
 if(signal.aborted||e.token!==getSessionToken())throw new Error('Session expired');
 if(e.kind==='photo')return PostService.getImage(e.id,signal);
 if(e.kind==='avatar')return UserService.getAvatar(e.id,signal);
 return StoryService.media(e.id,signal);
}
function pump(){
 const foreground=[...map.values()].some(entry=>entry.priority>0);
 for(const e of [...map.values()].sort((a,b)=>b.priority-a.priority)){
  if(pending>=MAX_PENDING)return;
  if(e.state!=='queued'||!e.refs.size||(foreground&&!e.priority))continue;
  const limit=MAX_BYTES-(e.priority?0:5*MiB);
  prune(e.max+(e.priority?0:5*MiB));
  if(e.priority&&bytes+reserved+e.max>limit){
   // Background previews can be pinned by the inert page below a dialog.
   // Defer those previews and reclaim oldest bytes before loading the viewer.
   const backgrounds=[...map.values()].filter(item=>!item.priority&&item.state==='ready').sort((a,b)=>a.used-b.used);
   for(const item of backgrounds){
    if(bytes+reserved+e.max<=limit)break;
    if(!item.refs.size){drop(item);continue;}
    URL.revokeObjectURL?.(item.url);bytes-=item.bytes;item.bytes=0;item.url='';item.state='queued';notify(item);
   }
  }
  if(bytes+reserved+e.max>limit)continue;
  const controller=new AbortController();e.controller=controller;e.state='pending';pending++;reserved+=e.max;
  Promise.resolve().then(()=>getBlob(e,controller.signal)).then(blob=>{
   if(controller.signal.aborted||map.get(e.key)!==e||e.token!==getSessionToken())return;
   if(!blob.size||blob.size>e.max)throw new Error('Invalid media size');
   e.url=URL.createObjectURL(blob);e.bytes=blob.size;bytes+=e.bytes;e.state='ready';notify(e);
  }).catch(()=>{
   if(map.get(e.key)===e&&!controller.signal.aborted){e.state='error';notify(e);}
  }).finally(()=>{
   pending--;reserved-=e.max;e.controller=undefined;
   if(!e.refs.size&&e.state!=='ready')drop(e);
   prune();pump();
  });
 }
}
subscribeSessionChange(()=>{for(const e of map.values()){drop(e);e.refs.forEach(fn=>fn(idle));}});
export function usePrivateMedia({kind,id,revision,enabled=true,priority=false}:{kind:Kind;id?:string|null;revision?:string|null;enabled?:boolean;priority?:boolean}){
 const {user,token}=useAuth();
 const key=enabled&&id&&user?.id&&token&&token===getSessionToken()?JSON.stringify([token,user.id,kind,id,revision??null]):null;
 const [result,setResult]=useState<{key:string;value:Value}|null>(null);
 useEffect(()=>{
  if(!key||!id||!token)return;
  let e=map.get(key);
  if(!e){e={key,token,kind,id,max:(kind==='video'?15:5)*MiB,state:'queued',refs:new Set(),url:'',bytes:0,used:++sequence,priority:0};map.set(key,e);}
  const entry=e;
  const listener=(next:Value)=>setResult({key,value:next});
  if(priority)entry.priority++;clearTimeout(entry.expiry);entry.refs.add(listener);entry.used=++sequence;listener(value(entry));prune();pump();
  return()=>{if(priority)entry.priority--;entry.refs.delete(listener);entry.used=++sequence;if(!entry.refs.size){if(entry.state!=='ready')drop(entry);else entry.expiry=setTimeout(()=>{if(!entry.refs.size){drop(entry);pump();}},60000);}prune();pump();};
 },[key,id,kind,token,priority]);
 const retry=()=>{if(!key)return;const e=map.get(key);if(e?.state==='error'){e.state='queued';notify(e);pump();}};
 return {...(!key?idle:result?.key===key?result.value:loading),retry};
}
export function useMediaVisibility(eager=false){
 const ref=useRef<HTMLSpanElement>(null);
 const [visible,setVisible]=useState(eager||typeof IntersectionObserver==='undefined');
 useEffect(()=>{
  if(eager||typeof IntersectionObserver==='undefined'){setVisible(true);return;}
  if(!ref.current)return;
  const observer=new IntersectionObserver(entries=>setVisible(entries.some(e=>e.isIntersecting)),{rootMargin:'160px'});
  observer.observe(ref.current);return()=>observer.disconnect();
 },[eager]);
 return {ref,visible:eager||visible};
}