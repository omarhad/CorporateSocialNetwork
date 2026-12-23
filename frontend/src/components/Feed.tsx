import { lazy,Suspense,useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { buildWireWindow, WIRE_STEP } from './wirePaths';
import { mergeNewest, mergePage, mergeComments, commentCount, preserveHistory, POST_PAGE_SIZE } from './postPaging';
import PostService from '../services/PostService';
import CommentService from '../services/CommentService';
import { Post as PostType } from '../config/types';
import { useAuth } from './AuthContext';
const AtelierStories=lazy(()=>import('./AtelierStories'));
import PostComposer,{newPostDraft,PostDraft} from './PostComposer';
import ReplyComposer from './ReplyComposer';
import ThreadMessage from './ThreadMessage';
import ReactionService from '../services/ReactionService';
import PostPhoto from './PostPhoto';
import {safeDemoAsset} from './mediaUrls';
import PhotoViewer, { PhotoViewerItem } from './PhotoViewer';
import MemberAvatar from './MemberAvatar';
import AtelierHeader, { AtelierView } from './AtelierHeader';
import DiscussionFilters from './DiscussionFilters';
import { connectLines } from '../services/LineStream';
import './atelier.css';

type View = AtelierView;
type Member = PostType['author'];
const modes: View[] = ['revue','lignes','stories'];
const EMPTY_POSTS:PostType[]=[];

const palette = ['#c6f974','#ff8a75','#9b9cfb','#ffcf69','#63cde8','#f899ce'];
const clock = (value: string | number) => new Date(value).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const heading = (post: PostType) => post.content.split('\n')[0];
const content = (post: PostType) => post.content.split('\n').slice(1).join('\n');
const lastTime = (post: PostType) => post.comments.reduce((latest,comment)=>Math.max(latest,Date.parse(comment.createdAt)),Date.parse(post.createdAt));
const avatar = (member?: Member) => <MemberAvatar member={member}/>;
const pathData: Record<string,string> = {
 plus:'M12 4v16M4 12h16',heart:'M20.8 5.7a5.6 5.6 0 0 0-8 .1L12 6.7l-.9-.9a5.55 5.55 0 0 0-8 7.7L12 22l8.8-8.5a5.6 5.6 0 0 0 0-7.8Z',
 right:'M4 12h16m-7-7 7 7-7 7',down:'M12 4v16m-7-7 7 7 7-7',close:'M5 5l14 14M19 5 5 19',up:'M12 20V4m-7 7 7-7 7 7'
};
function icon(name: string){return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={pathData[name]}/></svg>;}
function cover(post: PostType){
 const image=post.images?.find(candidate=>candidate.mimeType||safeDemoAsset(candidate.url));
 if(image?.mimeType)return <span className="cover"><PostPhoto id={image.id} alt="Photo de la publication"/></span>;
 const url=safeDemoAsset(image?.url);
 if(!url)return null;
  const demoCrop: Record<string,number> = {'Un disque pour vendredi ?':0,'Les portraits du collectif':1,'Le papier du catalogue':2};
 const crop = url.endsWith('/canal.jpg') ? demoCrop[heading(post)] : undefined;
 const style = crop===undefined?undefined: {'--dx':(-50*(crop%2))+'%','--dy':(-50*Math.floor(crop/2))+'%','--pos':(crop%2?75:25)+'%','--row':(Math.floor(crop/2)?75:25)+'%'} as React.CSSProperties;
 return <span className="cover"><img className={crop===undefined?undefined:'crop'} style={style} src={url} alt="Illustration de démonstration" /></span>;
}

export default function Feed(){
 const [params,setParams]=useSearchParams();
 const requested=params.get('view');
 const view:View=requested==='lignes'||requested==='stories'?requested:'revue';
 const [forum,setForum]=useState<PostType[]|null>(null);
 const [lines,setLines]=useState<PostType[]|null>(null);
 const [pageDone,setPageDone]=useState({revue:false,lignes:false});
 const [paging,setPaging]=useState(false);
 const [pagingComments,setPagingComments]=useState<string|null>(null);
 const viewRef=useRef<View>(view);viewRef.current=view;
 const [connected,setConnected]=useState(false);
 const [readerId,setReaderId]=useState<string|null>(null);
 const [collapsedLead,setCollapsedLead]=useState<string|null>(null);
 const [viewer,setViewer]=useState<{items:PhotoViewerItem[];index:number}|null>(null);
 const [selectedMessage,setSelectedMessage]=useState<string|null>(null);
 const [unseen,setUnseen]=useState(0);
 const [trace,setTrace]=useState(true);
 const [delta,setDelta]=useState(0);
 const [lastVisit,setLastVisit]=useState<number|null>(null);
 const replyDrafts=useRef<Record<string,string>>({});
 const [rowWindow,setRowWindow]=useState({start:0,end:24});
 const scrollFrame=useRef(0);
 const [replyTargets,setReplyTargets]=useState<Record<string,string>>({});
 const weave=useRef<HTMLDivElement>(null);
 const mapDrag=useRef<{id:number;x:number;left:number;moved:boolean;track:string|null}|null>(null);

 const thread=useRef<HTMLDivElement>(null);
 const snapshot=useRef<PostType[]>([]);
 const streamRevision=useRef(0);
 const posts=view==='lignes'?lines:view==='revue'?forum:null;
 const [failed,setFailed]=useState(false);
 const [notice,setNotice]=useState('');
 const composerDrafts=useRef<Record<'revue'|'lignes',PostDraft>>({revue:newPostDraft(),lignes:newPostDraft()});

 const [activeId,setActiveId]=useState<string|null>(null);
 const [hiddenLanes,setHiddenLanes]=useState<string[]>([]);
 const [cut,setCut]=useState<number|null>(null);
 const [filter,setFilter]=useState<'all'|'unread'|'me'>('all');
 const [readAt,setReadAt]=useState<Record<string,number>>({});
 const [readFor,setReadFor]=useState<string|null>(null);
 const [composer,setComposer]=useState(false);
 useEffect(()=>{if(params.get('compose')==='1'&&view!=='stories'){setComposer(true);setParams(view==='revue'?{}:{view},{replace:true});}},[params,view,setParams]);
 const [busy,setBusy]=useState(false);
 const {user,logout}=useAuth();
 const request=useRef(0);
 const forumReader=useRef<HTMLDialogElement>(null);
 const file=useRef<HTMLInputElement>(null);
 const load=useCallback(async()=>{
  if(view==='stories'||viewRef.current!==view)return;
  const number=++request.current,streamAtStart=streamRevision.current;
  try {const result=await PostService.fetchPosts(view==="lignes"?"LINES":"REVUE");if(!Array.isArray(result))throw Error("Réponse invalide");if(number===request.current){if(view==="lignes"){if(streamAtStart===streamRevision.current){setLines(old=>mergeNewest(old,result));snapshot.current=result;}}else setForum(old=>mergeNewest(old,result));setFailed(false);}}
  catch(error){if(number!==request.current)return;if(axios.isAxiosError(error)&&error.response?.status===401)return;else setFailed(true);}
 },[logout,view]);
 const loadOlder=async()=>{
  if(paging||view==='stories'||!posts?.length||pageDone[view])return;
  const space=view,cursor=posts[posts.length-1].id;setPaging(true);setNotice('');
  try{
   const result=await PostService.fetchPosts(space==='lignes'?'LINES':'REVUE',cursor);
   const setter=space==='lignes'?setLines:setForum;
   setter(old=>mergePage(old,result));
   if(result.length<POST_PAGE_SIZE)setPageDone(old=>({...old,[space]:true}));
  }catch(error){if(axios.isAxiosError(error)&&error.response?.status===401)return;else if(axios.isAxiosError(error)&&error.response?.status===404){const setter=space==='lignes'?setLines:setForum;setter(old=>old?.filter(post=>post.id!==cursor)??null);setNotice('Cette discussion a été supprimée. Réessaie pour charger les précédentes.');}else setNotice('Impossible de charger les messages précédents.');}
  finally{setPaging(false);}
 };
 const refreshOlder=useCallback(async(id:string,space:View)=>{
  if(space==='stories')return;
  const setter=space==='lignes'?setLines:setForum;
  try{const updated=await PostService.fetchPostById(id);setter(old=>old?.some(post=>post.id===id)?mergePage([preserveHistory(old.find(post=>post.id===id),updated)],old):old);}
  catch(error){if(axios.isAxiosError(error)&&error.response?.status===404)setter(old=>old?.filter(post=>post.id!==id)??null);else if(axios.isAxiosError(error)&&error.response?.status===401)return;else setNotice('Impossible d’actualiser cette ancienne discussion.');}
 },[logout]);
 const olderComments=async(post:PostType)=>{
  if(pagingComments||!post.comments.length||commentCount(post)<=post.comments.length)return;
  setPagingComments(post.id);setNotice('');const setter=view==='lignes'?setLines:setForum;
  try{const older=await CommentService.fetchComments(post.id,post.comments[0].id);setter(items=>items?.map(item=>item.id===post.id?{...item,comments:mergeComments(item.comments,older)}:item)??null);if(!older.length)setNotice('Aucun commentaire plus ancien à charger.');}
  catch{setNotice('Impossible de charger les commentaires précédents.');}finally{setPagingComments(null);}
 };
 const olderCommentsButton=(post:PostType)=>commentCount(post)>post.comments.length?<div className="loadOlder"><button type="button" disabled={pagingComments===post.id} onClick={()=>void olderComments(post)}>{pagingComments===post.id?'Chargement…':'Afficher les '+(commentCount(post)-post.comments.length)+' messages précédents'}</button></div>:null;
 const olderButton=view!=='stories'&&posts&&posts.length>=POST_PAGE_SIZE&&!pageDone[view]?<div className="loadOlder"><button onClick={()=>void loadOlder()} disabled={paging}>{paging?'Chargement…':(view==='lignes'?'Afficher les discussions précédentes':'Afficher les annonces précédentes')}</button></div>:null;
 const invalidate=useCallback(()=>{request.current++;},[]);
 useEffect(()=>{void load();return invalidate;},[load,invalidate]);
 useEffect(()=>{
  if(view!=='lignes')return;
  const controller=new AbortController();
  void connectLines(controller.signal,update=>{
   streamRevision.current++;const previous=snapshot.current;
   const data=Array.isArray(update)?update:update.type==='snapshot'?update.posts:mergePage(update.upserts,previous.filter(post=>!update.removed.includes(post.id))).slice(0,POST_PAGE_SIZE);
   const prior=new Map(previous.map(post=>[post.id,post]));
   const incoming=previous.length?data.reduce((count,post)=>{const old=prior.get(post.id);if(!old)return count+1+post.comments.length;const known=new Set(old.comments.map(comment=>comment.id));const frontier=old.comments[old.comments.length-1];return count+post.comments.filter(comment=>!known.has(comment.id)&&(!frontier||comment.createdAt>=frontier.createdAt)).length;},0):0;
   const near=weave.current&&weave.current.scrollHeight-weave.current.scrollTop-weave.current.clientHeight<100;
   snapshot.current=data;setLines(old=>mergeNewest(old,data));
   if(incoming>0){if(near)requestAnimationFrame(()=>weave.current?.scrollTo?.({top:weave.current.scrollHeight}));else setUnseen(value=>value+incoming);}
  },setConnected,logout);
  return()=>controller.abort();
 },[view,logout]);
 useEffect(()=>{
   if(!user?.id){setReadFor(null);setReadAt({});setLastVisit(null);return;}
   let next:Record<string,number>={},stamp:number|null=null;
   try{const raw=localStorage.getItem('atelier-read-'+user.id);if(raw){const value=JSON.parse(raw);if(value&&typeof value==='object'&&!Array.isArray(value))next=Object.fromEntries(Object.entries(value).filter(([,n])=>typeof n==='number'&&Number.isFinite(n))) as Record<string,number>;}const oldStamp=localStorage.getItem('atelier-visit-'+user.id);if(oldStamp&&Number.isFinite(Number(oldStamp)))stamp=Number(oldStamp);}catch{/* état local indisponible */}
   setReadAt(next);setLastVisit(stamp);setReadFor(user.id);
   return()=>{try{localStorage.setItem('atelier-visit-'+user.id,String(Date.now()));}catch{/* stockage indisponible */}};
 },[user?.id]);
 useEffect(()=>{if(user?.id&&readFor===user.id)try{localStorage.setItem('atelier-read-'+user.id,JSON.stringify(readAt));}catch{/* stockage indisponible */}},[readAt,readFor,user?.id]);
 useEffect(()=>{const dialog=forumReader.current;if(readerId&&dialog&&typeof dialog.showModal==='function'&&!dialog.open)dialog.showModal();},[readerId]);

 const run=async(action:()=>Promise<unknown>,message:string,done?:()=>void,refreshId?:string)=>{
  if(busy)return false;setBusy(true);setNotice('');
  try{await action();done?.();if(refreshId&&posts&&(posts.findIndex(post=>post.id===refreshId)>=POST_PAGE_SIZE||posts.some(post=>post.id===refreshId&&post.comments.length>50)))await refreshOlder(refreshId,view);await load();return true;}catch(error){if(!(axios.isAxiosError(error)&&error.response?.status===401))setNotice(message);return false;}finally{setBusy(false);}
 };
 const reactTo=(type:'post'|'comment',id:string,postId:string,emoji:string,active:boolean)=>void run(()=>ReactionService.set(type,id,emoji,active),'Réaction impossible. Réessaie.',()=>{
  if(!user)return;const setter=view==='lignes'?setLines:setForum;
  const reactions=(current:PostType['reactions'])=>{const rest=(current??[]).filter(item=>item.emoji!==emoji||item.userId!==user.id);return active?[...rest,{emoji,userId:user.id}]:rest;};
  setter(old=>old?.map(post=>post.id!==postId?post:type==='post'?{...post,reactions:reactions(post.reactions)}:{...post,comments:post.comments.map(comment=>comment.id===id?{...comment,reactions:reactions(comment.reactions)}:comment)})??null);
 },postId);
 const publish=(text:string,photos:File[])=>{
  if(view==='stories')return;const space=view;
  void run(()=>space==='lignes'?PostService.createPost({content:text},'LINES'):photos.length?PostService.createPostWithPhotos({content:text},photos):PostService.createPost({content:text}),'Publication impossible.',()=>{composerDrafts.current[space]=newPostDraft();setComposer(false);setCut(null);});
 };
 const respond=(id:string,reply:string)=>{
  if(!reply.trim())return Promise.resolve(false);
  return run(()=>CommentService.createComment(id,{content:reply.trim(),...(view==="lignes"&&replyTargets[id]?{replyToId:replyTargets[id]}:{})}),'Réponse impossible.',()=>{setReplyTargets(old=>{const next={...old};delete next[id];return next;});},id);
 };
 const replyComposer=(postId:string,disabled=false,inputId?:string)=><ReplyComposer key={postId} postId={postId} drafts={replyDrafts} disabled={disabled} busy={busy} inputId={inputId} placeholder="Votre réponse." onRespond={value=>respond(postId,value)}/>;
 const all=posts??EMPTY_POSTS;
 const events=useMemo(()=>all.flatMap(post=>[{post,author:post.author,text:post.content,at:post.createdAt,id:post.id},...post.comments.map(c=>({post,author:c.author,text:c.content,at:c.createdAt,id:c.id}))]).sort((a,b)=>a.at.localeCompare(b.at)),[all]);
 const {min,max}=useMemo(()=>({min:events.reduce((start,row)=>Math.min(start,Date.parse(row.at)),Date.now()-3600000)-60000,max:events.reduce((end,row)=>Math.max(end,Date.parse(row.at)),Date.now())+60000}),[events]);
 const since=cut??min;
 const containsMention=useCallback((body:string)=>{if(!user)return false;const first=user.firstName.toLocaleLowerCase('fr');return (body.toLocaleLowerCase('fr').match(/@[\p{L}\p{N}_-]+/gu)??[]).some(tag=>tag.slice(1)===first);},[user]);
 const recent=all.filter(post=>lastTime(post)>=since);
 const [remoteMention,setRemoteMention]=useState<{key:string;ids:string[];error:boolean}|null>(null);
 const mentionKey=useMemo(()=>view==='revue'&&user?since+'|'+all.map(post=>post.id+':'+post.updatedAt+':'+lastTime(post)+':'+commentCount(post)).join('|'):'',[all,since,user,view]);
 useEffect(()=>{
  if(!mentionKey||!all.length)return;
  let active=true;const ids=all.map(post=>post.id);
  const timer=window.setTimeout(()=>{const chunks:string[][]=[];for(let i=0;i<ids.length;i+=100)chunks.push(ids.slice(i,i+100));
   void Promise.all(chunks.map(chunk=>PostService.mentions(chunk,since))).then(results=>{if(active)setRemoteMention({key:mentionKey,ids:results.flat(),error:false});}).catch(()=>{if(active)setRemoteMention({key:mentionKey,ids:[],error:true});});
  },150);
  return()=>{active=false;window.clearTimeout(timer);};
 // The key changes on post/comment revisions, user or date cutoff, not on unrelated UI updates.
 },[mentionKey]);
 const remoteMentions=new Set(remoteMention?.key===mentionKey?remoteMention.ids:[]);
 const mentionsIncomplete=!!mentionKey&&all.length>0&&(!remoteMention||remoteMention.key!==mentionKey||remoteMention.error);
 const hasMention=(post:PostType)=>remoteMentions.has(post.id)||(Date.parse(post.createdAt)>=since&&containsMention(post.content))||post.comments.some(comment=>Date.parse(comment.createdAt)>=since&&containsMention(comment.content));
 const groups={all:recent,unread:recent.filter(post=>lastTime(post)>(readAt[post.id]??0)),me:recent.filter(hasMention)};
 const filtered=groups[filter];
 const leadId=filtered[0]?.id;
 useEffect(()=>{setCollapsedLead(null);},[leadId]);

 const hidden=useMemo(()=>new Set(hiddenLanes),[hiddenLanes]);
 const visibleLines=useMemo(()=>view==='lignes'?all.filter(post=>!hidden.has(post.id)):EMPTY_POSTS,[all,view,hidden]);
 const selected=visibleLines.find(post=>post.id===activeId)??visibleLines[0];
 const selectedId=selected?.id;
 const olderSelected=!!selectedId&&all.findIndex(post=>post.id===selectedId)>=POST_PAGE_SIZE;
 useEffect(()=>{
  if(view!=='lignes'||!selectedId||!olderSelected)return;
  void refreshOlder(selectedId,'lignes');
  const interval=window.setInterval(()=>void refreshOlder(selectedId,'lignes'),15000);
  return()=>window.clearInterval(interval);
 },[view,selectedId,olderSelected,refreshOlder]);
 const colors=useMemo(()=>new Map(all.map((post,index)=>[post.id,palette[index%palette.length]])),[all]);
 const rail=(post:PostType)=>colors.get(post.id)??palette[0];
 const choose=(post:PostType,message?:string)=>{setActiveId(post.id);setSelectedMessage(message??post.id);const at=message?post.comments.find(c=>c.id===message)?.createdAt??post.createdAt:post.createdAt;setReadAt(current=>({...current,[post.id]:Math.max(current[post.id]??0,Date.parse(at))}));requestAnimationFrame(()=>{const node=document.getElementById('message-'+(message??post.id));node?.scrollIntoView?.({block:'nearest'});node?.focus({preventScroll:true});});};
 const lineMessage=(post:PostType,id:string)=>id===post.id?{id:post.id,author:post.author,content:post.content,createdAt:post.createdAt}:post.comments.find(c=>c.id===id);
 const targetReply=(post:PostType,message:string)=>{setReplyTargets(old=>({...old,[post.id]:message}));requestAnimationFrame(()=>document.getElementById('lines-reply-input')?.focus());};
 const cancelTarget=(postId:string)=>setReplyTargets(old=>{const next={...old};delete next[postId];return next;});
 const open=(post:PostType)=>{setReadAt(current=>({...current,[post.id]:lastTime(post)}));if(view==='revue'&&filtered[0]?.id===post.id){setCollapsedLead(null);requestAnimationFrame(()=>document.getElementById('revue-comments-'+post.id)?.scrollIntoView?.({behavior:'smooth',block:'start'}));return;}setReaderId(post.id);};
 const mode=modes.indexOf(view);
 const reader=forum?.find(post=>post.id===readerId);
 const countAt=(value:number)=>events.filter(row=>Date.parse(row.at)>=value).length;
 const live=()=>{setUnseen(0);setReadAt(current=>{const next={...current};all.forEach(post=>{next[post.id]=lastTime(post);});return next;});weave.current?.scrollTo?.({top:weave.current.scrollHeight});thread.current?.scrollTo?.({top:thread.current.scrollHeight});};
 const photoItems=(post:PostType):PhotoViewerItem[]=>(post.images??[]).filter(image=>image.mimeType||safeDemoAsset(image.url)).map((image,index)=>({id:image.id,url:safeDemoAsset(image.url)??undefined,mimeType:image.mimeType,alt:'Photo '+(index+1)+' de la publication'}));
 const showPhoto=(post:PostType,index=0)=>{const items=photoItems(post);if(items.length)setViewer({items,index});};
 const gallery=(post:PostType,inline=false)=>{
  const items=photoItems(post),preview=items.slice(0,5),remaining=items.length-preview.length;
  return <div className={'photoGallery'+(inline?' inlinePhotoGallery':'')+(preview.length===3||preview.length===5?' photoMosaic':'')} aria-label="Photos de la publication" data-preview-count={preview.length}>
   {preview.map((image,index)=><button type="button" className="zoomPhoto" key={image.id} aria-label={'Agrandir la photo '+(index+1)+' de la publication'} onClick={()=>showPhoto(post,index)}>{image.mimeType?<PostPhoto id={image.id} alt={image.alt!}/>:<img src={image.url} alt={image.alt}/>}</button>)}
   {remaining>0&&<button type="button" className="morePhotos" onClick={()=>showPhoto(post,preview.length)}>Voir les {remaining} autres photos</button>}
  </div>;
 };
 const card=(post:PostType,lead:boolean,inline=false)=>{
  const items=photoItems(post);const attachments=inline&&(items.length>1||items.some(image=>image.mimeType))?items:[];
  const expanded=inline?collapsedLead!==post.id:readerId===post.id;
  const photo=attachments.length?null:cover(post);
  return <article className={lead?'lead':'brief'} key={post.id}>

   <div className={lead?'':'briefBody'} style={photo?undefined:{display:'block'}}><div><div className="line"><span className="by">{avatar(post.author)}<b>{post.author.firstName} {post.author.lastName}</b><time>{clock(post.createdAt)}</time></span><span className="mono rubric">Annonce</span></div>
    <h2><button onClick={()=>open(post)}>{heading(post)||"Photo partagée"}</button></h2>{content(post)&&<p>{content(post)}</p>}</div>{!lead&&photo&&<button className="openImg" aria-label="Agrandir la photo de la publication" onClick={()=>showPhoto(post)}>{photo}</button>}</div>
   {attachments.length>0&&gallery(post,true)}
   {lead&&photo&&<button className="openImg" aria-label="Agrandir la photo de la publication" onClick={()=>showPhoto(post)}>{photo}</button>}
   <div className="line details"><button className="openThread" onClick={()=>inline?setCollapsedLead(old=>old===post.id?null:post.id):open(post)} aria-expanded={expanded} aria-controls={inline?'revue-comments-'+post.id:expanded?'revue-reader-'+post.id:undefined} aria-label={'Ouvrir la discussion : '+heading(post)}><span className="avatars">{avatar(post.author)}{post.comments.slice(0,3).map(comment=><span key={comment.id}>{avatar(comment.author)}</span>)}</span>{commentCount(post)} commentaire{commentCount(post)===1?'':'s'}<span className="threadArrow" aria-hidden="true">{icon('right')}</span></button>
    <button className="action" disabled={busy} aria-pressed={!!user&&post.likes.some(member=>member.id===user.id)} onClick={()=>void run(()=>PostService.toggleLike(post.id,!!user&&!post.likes.some(member=>member.id===user.id)),'Réaction impossible.',undefined,post.id)}>{icon('heart')}{post.likes.length}</button></div>
  </article>;
 };
 const inlineComments=(post:PostType)=><div className={'commentsDisclosure'+(collapsedLead===post.id?' isClosed':'')} aria-hidden={collapsedLead===post.id?true:undefined} ref={element=>{if(element){if(collapsedLead===post.id)element.setAttribute('inert','');else element.removeAttribute('inert');}}}><div className="commentsDisclosureInner"><section className="singleComments" id={"revue-comments-"+post.id} aria-label="Commentaires"><div className="line"><h2>Commentaires</h2><span className="mono">{commentCount(post)} réponse{commentCount(post)===1?"":"s"}</span></div>{olderCommentsButton(post)}{post.comments.length===0&&<p className="auth-intro">Sois le premier à répondre.</p>}{post.comments.map(comment=><ThreadMessage key={comment.id} row={comment} className={"bubble"+(filter==="me"&&containsMention(comment.content)?" picked":"")} userId={user?.id} busy={busy} onReact={(emoji,active)=>reactTo("comment",comment.id,post.id,emoji,active)}/>)}{replyComposer(post.id,collapsedLead===post.id)}</section></div></div>;
 const rows=useMemo(()=>view==='lignes'?events.filter(event=>!hidden.has(event.post.id)):[],[view,events,hidden]);
 const trackIds=useMemo(()=>visibleLines.map(post=>post.id),[visibleLines]);
 const width=trackIds.length?Math.max(36,trackIds.length*WIRE_STEP):0;
 const graphWidth=Math.min(width,5*WIRE_STEP);
 const windowStart=Math.min(rowWindow.start,Math.max(0,rows.length-24)),windowEnd=Math.min(rows.length,Math.max(windowStart+24,rowWindow.end));
 const measureWindow=useCallback(()=>{const el=weave.current;if(!el)return;const start=Math.max(0,Math.floor(el.scrollTop/80)-6),end=start+Math.max(24,Math.ceil(el.clientHeight/80)+12);setRowWindow(old=>old.start===start&&old.end===end?old:{start,end});},[]);
 useEffect(()=>{measureWindow();const el=weave.current;const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measureWindow);if(el)observer?.observe(el);return()=>{observer?.disconnect();if(scrollFrame.current)cancelAnimationFrame(scrollFrame.current);scrollFrame.current=0;};},[measureWindow,view,rows.length]);
 const scheduleWindow=()=>{if(!scrollFrame.current)scrollFrame.current=requestAnimationFrame(()=>{scrollFrame.current=0;measureWindow();});};
 const wires=useMemo(()=>view==='lignes'&&trace?buildWireWindow(trackIds,rows,windowStart,windowEnd):[],[view,trace,trackIds,rows,windowStart,windowEnd]);
 const histogram=useMemo(()=>{const bins=Array(44).fill(0);for(const row of events){const b=Math.floor((Date.parse(row.at)-min)/(max-min)*44);if(b>=0&&b<44)bins[b]++;}return bins;},[events,min,max]);
 const filteredIds=new Set(filtered.map(post=>post.id));
 return <div className="atelier-original" data-mode={mode}>
 <AtelierHeader view={view} onView={next=>{setComposer(false);setParams(next==='revue'?{}:{view:next});}} onCreate={()=>view==='stories'?file.current?.click():setComposer(value=>!value)}/>
 <main>
 {notice&&<p role="alert" className="shell errorBox">{notice}</p>}
 {failed&&<div role="alert" className="shell errorBox">Impossible de charger le fil. <button onClick={load}>Réessayer</button></div>}
 {view!=='stories'&&composer&&<PostComposer key={view} view={view} draft={composerDrafts.current[view]} onDraft={value=>{composerDrafts.current[view]=value;}} busy={busy} onClose={()=>setComposer(false)} onPublish={publish}/>}
  {view==='revue'&&<section className="shell"><div className="mast"><div><span className="mono">Forum · Annonces</span><h1><em>#</em> Revue</h1></div>
 <div className="timeline"><div className="line"><strong>Depuis <output>{clock(since)}</output></strong>{delta!==0&&<span className="timeChange">{delta>0?"+":""}{delta} messages</span>}<button onClick={()=>{setCut(lastVisit!==null?Math.min(max,Math.max(min,lastVisit)):null);setFilter('all');}}>Dernier passage</button></div>
 <div className="scale"><svg id="hist" viewBox="0 0 600 48" preserveAspectRatio="none" aria-hidden="true">{Array.from({length:44},(_,i)=>{const hi=min+(max-min)*(i+1)/44;const count=histogram[i];const h=count?Math.min(45,10+count*17):4;return <rect key={i} x={i*600/44+2} y={46-h} width="8" height={h} rx="1" className={hi>since?'live':''}/>;})}</svg><input id="time" type="range" min={min} max={max} step={60000} value={since} onChange={event=>{const next=Number(event.target.value);setDelta(countAt(next)-countAt(since));setCut(next);}} aria-label="Voir les annonces et commentaires après cette heure"/></div>
 <div className="scaleLabels">{[0,.25,.5,.75,1].map(f=><span key={f} style={{left:(f*100)+"%"}}>{clock(min+(max-min)*f)}</span>)}</div></div></div>
 <div className="newsbar line"><div className="cluster">{(['all','unread','me'] as const).map((key,i)=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{['Tous','Non lus','Mentions'][i]} <span>{groups[key].length}{key==='me'&&mentionsIncomplete?'…':''}</span></button>)}</div><span className="mono">{filter==="me"?groups.me.length+" annonce"+(groups.me.length===1?"":"s")+" avec mention"+(mentionsIncomplete?" (vérification incomplète)":""):events.filter(row=>Date.parse(row.at)>=since&&filteredIds.has(row.post.id)).length+" messages"} · {filtered.length} annonce{filtered.length===1?"":"s"}</span></div>
 {!posts&&!failed&&<p>Chargement.</p>}{posts&&filtered.length===0&&<div className="empty"><h2>Tout est calme.</h2><p>{all.length?'Aucun message pour cette sélection.':'Aucune publication pour le moment.'}</p><button className="cta" onClick={()=>setComposer(true)}>Créer une annonce</button></div>}
 {olderButton}{filtered.length>0&&<div className={filtered.length>1?'newsGrid':'singleNews'}><div className="leadColumn">{card(filtered[0],true,true)}{inlineComments(filtered[0])}</div>{filtered.length>1&&<div className="secondary">{filtered.slice(1).map(post=>card(post,false))}</div>}</div>}</section>}
 {view==='lignes'&&<section className="tracks shell"><div className="dispatch"><h1><span>#</span> Lignes</h1><DiscussionFilters items={all.map(post=>({id:post.id,label:heading(post)||"Discussion",color:rail(post)}))} selected={trackIds} onSelect={id=>{const hidden=hiddenLanes.includes(id);setHiddenLanes(old=>hidden?old.filter(item=>item!==id):[...old,id]);if(hidden){const post=all.find(p=>p.id===id);if(post)choose(post);}}}/></div>
 {olderButton}<div className={"junction"+(visibleLines.length===0?" noSelection":"")} style={{'--rail':selected?rail(selected):palette[0]} as React.CSSProperties}><div className="map"><div className="mapHead line"><span className="streamState">{connected?"● En direct":"◌ Reconnexion…"}</span><div className="liveControls"><button onClick={()=>setTrace(value=>!value)}>{trace?"Masquer les tracés":"Afficher les tracés"}</button><button onClick={live}>{unseen?unseen+" nouveaux · Direct":"Direct ↓"}</button></div></div><div ref={weave} onScroll={scheduleWindow} className={"weave"+(trace?"":" traces-hidden")} style={{'--network':(trace?graphWidth:0)+'px'} as React.CSSProperties} tabIndex={0} aria-label="Chronologie des discussions">
 {trace&&trackIds.length>0&&<div className="wireViewport" style={{height:rows.length*80+'px'}} aria-label="Fils de discussion. Glisser horizontalement." tabIndex={0} onKeyDown={event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();event.currentTarget.scrollLeft+=(event.key==="ArrowRight"?1:-1)*WIRE_STEP;}}}
 onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;const el=event.currentTarget;const target=event.target as Element;const track=target.closest("[data-track-id]")?.getAttribute("data-track-id")??null;mapDrag.current={id:event.pointerId,x:event.clientX,left:el.scrollLeft,moved:false,track};el.setPointerCapture?.(event.pointerId);}}
 onPointerMove={event=>{const state=mapDrag.current;if(!state||state.id!==event.pointerId)return;const dx=state.x-event.clientX;if(!state.moved&&Math.abs(dx)<6)return;state.moved=true;event.currentTarget.classList.add("mapDragging");event.currentTarget.scrollLeft=state.left+dx;}}
 onPointerUp={event=>{const state=mapDrag.current;if(!state||state.id!==event.pointerId)return;mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);if(!state.moved&&state.track){const post=visibleLines.find(item=>item.id===state.track);if(post)choose(post);}}}
 onPointerCancel={event=>{mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");}}
 onLostPointerCapture={event=>{mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");}}>
 <svg className="wires" style={{position:"absolute",top:windowStart*80,height:(windowEnd-windowStart)*80+'px',width:width+'px'}} aria-hidden="true">{wires.map(path=><path key={path.id} data-track-id={path.id} d={path.line} stroke={colors.get(path.id)} opacity={.55} fill="none" strokeWidth="2"/>)}{wires.filter(path=>path.active).map(path=><path key={path.id+'-active'} data-track-id={path.id} d={path.active} stroke={colors.get(path.id)} fill="none" strokeWidth="2"/>)}</svg></div>}
 {windowStart>0&&<div aria-hidden="true" style={{height:windowStart*80}}/>}{rows.slice(windowStart,windowEnd).map(row=><button key={row.id} className="event" style={{'--rail':rail(row.post)} as React.CSSProperties} aria-current={row.id===selectedMessage?true:undefined} onClick={()=>choose(row.post,row.id)}><time>{clock(row.at)}</time><span className="info">{avatar(row.author)}<span><span className="caption"><b>{row.author.firstName} {row.author.lastName}</b><small>{heading(row.post).slice(0,16)}</small></span><span className="preview">{row.text}</span></span>{user&&row.author.id!==user.id&&Date.parse(row.at)>(readAt[row.post.id]??0)&&<i className="new" aria-label="Non lu"/>}</span></button>)}{windowEnd<rows.length&&<div aria-hidden="true" style={{height:(rows.length-windowEnd)*80}}/>}</div></div>
 <section className="panel" aria-label="Discussion">{selected?<><div className="panelTop"><div className="line"><span className="mono"># Lignes · {commentCount(selected)+1} messages</span></div><h2>{heading(selected)}</h2></div><div className="thread" ref={thread}>{olderCommentsButton(selected)}
 {[{id:selected.id,author:selected.author,createdAt:selected.createdAt,content:selected.content,replyToId:null,replyToRoot:false,reactions:selected.reactions},...selected.comments].map(row=>{
 const quoted=row.replyToRoot?lineMessage(selected,selected.id):row.replyToId?lineMessage(selected,row.replyToId):null;
 return <ThreadMessage key={row.id} row={row} focusable className={"bubble line-message"+(row.id===selectedMessage?" picked":"")} quote={quoted} onQuote={quoted?()=>choose(selected,quoted.id):undefined} onReply={()=>targetReply(selected,row.id)} userId={user?.id} busy={busy} onReact={(emoji,active)=>reactTo(row.id===selected.id?"post":"comment",row.id,selected.id,emoji,active)}/>;})}</div>
 <div className="panelBottom">{replyTargets[selected.id]&&(()=>{const target=lineMessage(selected,replyTargets[selected.id]);return <div className="line-reply-target" role="status"><div><strong>{target?'En réponse à '+target.author.firstName+' '+target.author.lastName:'Message indisponible'}</strong><span>{target?.content??'Annule cette citation pour répondre à la discussion.'}</span></div><button type="button" aria-label="Annuler la réponse ciblée" onClick={()=>cancelTarget(selected.id)}>×</button></div>;})()}{replyComposer(selected.id,false,"lines-reply-input")}</div></>:<div className="panelTop"><button className="cta" onClick={()=>all.length?setHiddenLanes([]):setComposer(true)}>{all.length?"Afficher toutes les discussions":"Créer une discussion"}</button></div>}</section></div></section>}
 {view==='stories'&&<Suspense fallback={<p className="shell" role="status">Chargement des stories…</p>}><AtelierStories fileInput={file}/></Suspense>}
 {reader&&view==='revue'&&<dialog ref={forumReader} id={'revue-reader-'+reader.id} className="reader" aria-label="Discussion" onClose={()=>setReaderId(null)} open={typeof HTMLDialogElement.prototype.showModal!=='function'?true:undefined}><section className="panel"><div className="panelTop"><div className="line"><span className="mono"># Revue · {commentCount(reader)} commentaires</span><button aria-label="Fermer" onClick={()=>{forumReader.current?.close?.();setReaderId(null);}}>{icon('close')}</button></div><h2>{heading(reader)}</h2></div><div className="thread">{olderCommentsButton(reader)}{photoItems(reader).length>0&&gallery(reader)}{[{id:reader.id,author:reader.author,createdAt:reader.createdAt,content:reader.content,reactions:reader.reactions},...reader.comments].map(row=><ThreadMessage key={row.id} row={row} userId={user?.id} busy={busy} onReact={row.id!==reader.id?(emoji,active)=>reactTo("comment",row.id,reader.id,emoji,active):undefined}/>)}</div><div className="panelBottom">{replyComposer(reader.id)}</div></section></dialog>}
 {viewer&&<PhotoViewer items={viewer.items} initialIndex={viewer.index} onClose={()=>setViewer(null)}/>}
 </main></div>;
}
