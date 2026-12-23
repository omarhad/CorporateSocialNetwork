import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import PostService from '../services/PostService';
import CommentService from '../services/CommentService';
import { Post as PostType } from '../config/types';
import { useAuth } from './AuthContext';
import AtelierStories from './AtelierStories';
import PostPhoto from './PostPhoto';
import GroupomaniaBrand from './GroupomaniaBrand';
import DiscussionFilters from './DiscussionFilters';
import { connectLines } from '../services/LineStream';
import './atelier.css';

type View = 'revue' | 'lignes' | 'stories';
type Member = PostType['author'];
const modes: View[] = ['revue','lignes','stories'];
const palette = ['#c6f974','#ff8a75','#9b9cfb','#ffcf69','#63cde8','#f899ce'];
const clock = (value: string | number) => new Date(value).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const heading = (post: PostType) => post.content.split('\n')[0];
const content = (post: PostType) => post.content.split('\n').slice(1).join('\n');
const lastTime = (post: PostType) => Math.max(Date.parse(post.createdAt),...post.comments.map(comment => Date.parse(comment.createdAt)));
const avatar = (member?: Member) => <span className="avatar memberAvatar" aria-hidden="true">{member ? (member.firstName[0] || '')+(member.lastName[0] || '') : 'G'}</span>;
const pathData: Record<string,string> = {
 plus:'M12 4v16M4 12h16',heart:'M20.8 5.7a5.6 5.6 0 0 0-8 .1L12 6.7l-.9-.9a5.55 5.55 0 0 0-8 7.7L12 22l8.8-8.5a5.6 5.6 0 0 0 0-7.8Z',
 right:'M4 12h16m-7-7 7 7-7 7',close:'M5 5l14 14M19 5 5 19',up:'M12 20V4m-7 7 7-7 7 7'
};
function icon(name: string){return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={pathData[name]}/></svg>;}
function cover(post: PostType){
 const image=post.images?.[0];
 if(image?.mimeType)return <span className="cover"><PostPhoto id={image.id} alt="Photo de la publication"/></span>;
 const url=image?.url;
 if(!url || !url.startsWith('/atelier-assets/'))return null;
  const demoCrop: Record<string,number> = {'Un disque pour vendredi ?':0,'Les portraits du collectif':1,'Le papier du catalogue':2};
 const crop = url.endsWith('/canal.jpg') ? demoCrop[heading(post)] : undefined;
 const style = crop===undefined?undefined: {'--dx':(-50*(crop%2))+'%','--dy':(-50*Math.floor(crop/2))+'%','--pos':(crop%2?75:25)+'%','--row':(Math.floor(crop/2)?75:25)+'%'} as React.CSSProperties;
 return <span className="cover"><img className={crop===undefined?undefined:'crop'} style={style} src={url} alt="Illustration de démonstration" /></span>;
}

export default function Feed(){
 const [view,setView]=useState<View>('revue');
 const [forum,setForum]=useState<PostType[]|null>(null);
 const [lines,setLines]=useState<PostType[]|null>(null);
 const [connected,setConnected]=useState(false);
 const [readerId,setReaderId]=useState<string|null>(null);
 const [selectedMessage,setSelectedMessage]=useState<string|null>(null);
 const [unseen,setUnseen]=useState(0);
 const [trace,setTrace]=useState(true);
 const [delta,setDelta]=useState(0);
 const [lastVisit,setLastVisit]=useState<number|null>(null);
 const [replyDrafts,setReplyDrafts]=useState<Record<string,string>>({});
 const weave=useRef<HTMLDivElement>(null);
 const mapDrag=useRef<{id:number;x:number;left:number;moved:boolean;track:string|null}|null>(null);

 const thread=useRef<HTMLDivElement>(null);
 const snapshot=useRef<PostType[]>([]);
 const posts=view==='lignes'?lines:forum;
 const [failed,setFailed]=useState(false);
 const [notice,setNotice]=useState('');
 const [draft,setDraft]=useState('');
 const [subject,setSubject]=useState('');
 const [photos,setPhotos]=useState<File[]>([]);
 const [previews,setPreviews]=useState<string[]>([]);

 const [activeId,setActiveId]=useState<string|null>(null);
 const [hiddenLanes,setHiddenLanes]=useState<string[]>([]);
 const [cut,setCut]=useState<number|null>(null);
 const [filter,setFilter]=useState<'all'|'unread'|'me'>('all');
 const [readAt,setReadAt]=useState<Record<string,number>>({});
 const [composer,setComposer]=useState(false);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{const urls=photos.map(file=>URL.createObjectURL(file));setPreviews(urls);return()=>urls.forEach(url=>URL.revokeObjectURL(url));},[photos]);
 const selectPhotos=(incoming:ArrayLike<File>|null)=>{
  if(!incoming)return;
  const accepted=Array.from(incoming).filter(photo=>['image/jpeg','image/png','image/gif','image/webp'].includes(photo.type)&&photo.size<=5*1024*1024);
  if(accepted.length!==incoming.length||photos.length+accepted.length>4)setNotice('4 photos maximum, 5 Mo chacune (JPEG, PNG, GIF, WebP).');
  else setNotice('');
  setPhotos(old=>[...old,...accepted].slice(0,4));
 };
 const {user,logout}=useAuth();
 const request=useRef(0);
 const forumReader=useRef<HTMLDialogElement>(null);
 const file=useRef<HTMLInputElement>(null);
 const load=useCallback(async()=>{
  const number=++request.current;
  try {const result=await PostService.fetchPosts(view==="lignes"?"LINES":"REVUE");if(number===request.current){if(view==="lignes"){setLines(result);snapshot.current=result;}else setForum(result);setFailed(false);}}
  catch(error){if(number!==request.current)return;if(axios.isAxiosError(error)&&error.response?.status===401)logout();else setFailed(true);}
 },[logout,view]);
 const invalidate=useCallback(()=>{request.current++;},[]);
 useEffect(()=>{void load();return invalidate;},[load,invalidate]);
 useEffect(()=>{
  if(view!=='lignes')return;
  const controller=new AbortController();
  void connectLines(controller.signal,data=>{
   const previous=snapshot.current;
   const before=previous.reduce((count,p)=>count+1+p.comments.length,0);
   const after=data.reduce((count,p)=>count+1+p.comments.length,0);
   const near=weave.current&&weave.current.scrollHeight-weave.current.scrollTop-weave.current.clientHeight<100;
   snapshot.current=data;setLines(data);
   if(after>before){if(near)requestAnimationFrame(()=>weave.current?.scrollTo({top:weave.current.scrollHeight}));else setUnseen(value=>value+after-before);}
  },setConnected,logout);
  return()=>controller.abort();
 },[view,logout]);
 useEffect(()=>{
   if(!user?.id)return;
   try{const saved=localStorage.getItem('atelier-read-'+user.id);if(saved)setReadAt(JSON.parse(saved));const stamp=localStorage.getItem('atelier-visit-'+user.id);if(stamp)setLastVisit(Number(stamp));}catch{/* état local indisponible */}
   return()=>{try{localStorage.setItem('atelier-visit-'+user.id,String(Date.now()));}catch{/* stockage indisponible */}};
 },[user?.id]);
 useEffect(()=>{if(user?.id)try{localStorage.setItem('atelier-read-'+user.id,JSON.stringify(readAt));}catch{/* stockage indisponible */}},[readAt,user?.id]);
 useEffect(()=>{const dialog=forumReader.current;if(readerId&&dialog&&typeof dialog.showModal==='function'&&!dialog.open)dialog.showModal();},[readerId]);

 const run=async(action:()=>Promise<unknown>,message:string,done?:()=>void)=>{
  if(busy)return;setBusy(true);setNotice('');
  try{await action();done?.();await load();}catch(error){if(axios.isAxiosError(error)&&error.response?.status===401)logout();else setNotice(message);}finally{setBusy(false);}
 };
 const publish=(event:FormEvent)=>{
  event.preventDefault();if(!subject.trim()&&!draft.trim()&&!(view==='revue'&&photos.length))return;
  void run(()=>view==='lignes'?PostService.createPost({content:[subject.trim(),draft.trim()].filter(Boolean).join('\n')},'LINES'):photos.length?PostService.createPostWithPhotos({content:[subject.trim(),draft.trim()].filter(Boolean).join('\n')},photos):PostService.createPost({content:[subject.trim(),draft.trim()].filter(Boolean).join('\n')}),'Publication impossible.',()=>{setDraft('');setSubject('');setPhotos([]);setComposer(false);setCut(null);});
 };
 const respond=(event:FormEvent,id:string)=>{
  event.preventDefault();const reply=replyDrafts[id]??'';if(!reply.trim())return;
  void run(()=>CommentService.createComment(id,{content:reply.trim()}),'Réponse impossible.',()=>setReplyDrafts(old=>({...old,[id]:''})));
 };
 const all=posts??[];
 const events=all.flatMap(post=>[{post,author:post.author,text:post.content,at:post.createdAt,id:post.id},...post.comments.map(c=>({post,author:c.author,text:c.content,at:c.createdAt,id:c.id}))]).sort((a,b)=>a.at.localeCompare(b.at));
 const min=Math.min(Date.now()-3600000,...events.map(row=>Date.parse(row.at)))-60000;
 const max=Math.max(Date.now(),...events.map(row=>Date.parse(row.at)))+60000;
 const since=cut??min;
 const containsMention=(body:string)=>!!user&&body.toLowerCase().includes('@'+user.firstName.toLowerCase());
 const recent=all.filter(post=>lastTime(post)>=since);
 const hasMention=(post:PostType)=>(Date.parse(post.createdAt)>=since&&containsMention(post.content))||post.comments.some(comment=>Date.parse(comment.createdAt)>=since&&containsMention(comment.content));
 const groups={all:recent,unread:recent.filter(post=>lastTime(post)>(readAt[post.id]??0)),me:recent.filter(hasMention)};
 const filtered=groups[filter];
 const mentionCount=events.filter(row=>Date.parse(row.at)>=since&&containsMention(row.text)).length;
 const visibleLines=all.filter(post=>!hiddenLanes.includes(post.id));
 const selected=visibleLines.find(post=>post.id===activeId)??visibleLines[0];
 const rail=(post:PostType)=>palette[Math.max(0,all.findIndex(p=>p.id===post.id))%palette.length];
 const choose=(post:PostType,message?:string)=>{setActiveId(post.id);setSelectedMessage(message??post.id);const at=message?post.comments.find(c=>c.id===message)?.createdAt??post.createdAt:post.createdAt;setReadAt(current=>({...current,[post.id]:Math.max(current[post.id]??0,Date.parse(at))}));requestAnimationFrame(()=>{const node=document.getElementById('message-'+(message??post.id));node?.scrollIntoView?.({block:'nearest'});node?.focus({preventScroll:true});});};
 const open=(post:PostType)=>{if(view==='revue'&&filtered.length===1){document.getElementById('revue-comments-'+post.id)?.scrollIntoView?.({behavior:'smooth',block:'start'});return;}setReaderId(post.id);setReadAt(current=>({...current,[post.id]:lastTime(post)}));};
 const mode=modes.indexOf(view);
 const reader=forum?.find(post=>post.id===readerId);
 const countAt=(value:number)=>events.filter(row=>Date.parse(row.at)>=value).length;
 const live=()=>{setUnseen(0);setReadAt(current=>{const next={...current};all.forEach(post=>{next[post.id]=lastTime(post);});return next;});weave.current?.scrollTo({top:weave.current.scrollHeight});thread.current?.scrollTo({top:thread.current.scrollHeight});};
 const card=(post:PostType,lead:boolean)=>{
  const photo=cover(post);
  return <article className={lead?'lead':'brief'} key={post.id}>
   {lead&&photo&&<button className="openImg" onClick={()=>open(post)}>{photo}</button>}
   <div className={lead?'':'briefBody'} style={photo?undefined:{display:'block'}}><div><div className="line"><span className="by">{avatar(post.author)}<b>{post.author.firstName} {post.author.lastName}</b><time>{clock(post.createdAt)}</time></span><span className="mono rubric">Annonce</span></div>
    <h2><button onClick={()=>open(post)}>{heading(post)||"Photo partagée"}</button></h2>{content(post)&&<p>{content(post)}</p>}</div>{!lead&&photo&&<button className="openImg" onClick={()=>open(post)}>{photo}</button>}</div>
   <div className="line details"><button className="openThread" onClick={()=>open(post)} aria-label={'Ouvrir la discussion : '+heading(post)}><span className="avatars">{avatar(post.author)}{post.comments.slice(0,3).map(comment=><span key={comment.id}>{avatar(comment.author)}</span>)}</span>{post.comments.length} commentaire{post.comments.length===1?'':'s'}{icon('right')}</button>
    <button className="action" disabled={busy} aria-pressed={!!user&&post.likes.some(member=>member.id===user.id)} onClick={()=>void run(()=>PostService.toggleLike(post.id),'Réaction impossible.')}>{icon('heart')}{post.likes.length}</button></div>
  </article>;
 };
 const rows=events.filter(event=>!hiddenLanes.includes(event.post.id));
 const trackIds=visibleLines.map(p=>p.id);
 const step=24,width=trackIds.length?Math.max(36,trackIds.length*step):0;
 const graphWidth=Math.min(width,5*step);
 const order=[...trackIds];
 const traceStart=performance.now();
 const wires=trace?rows.flatMap((row,index)=>{
   const previous=[...order];const at=order.indexOf(row.post.id);if(at>=0){order.splice(at,1);order.push(row.post.id);}
   const y=index*80;
   return order.map(id=>{const before=9+previous.indexOf(id)*step;const after=9+order.indexOf(id)*step;const post=all.find(p=>p.id===id)!;
      return <path data-track-id={id} key={index+'-'+id} d={'M'+before+' '+y+' C '+before+' '+(y+22)+' '+after+' '+(y+17)+' '+after+' '+(y+40)+' V '+(y+80)} stroke={rail(post)} opacity={row.post.id===id?1:.55} fill="none" strokeWidth="2"/>;});
 }):[];
 if(view==="lignes"&&typeof performance.measure==="function"){const label=trace?"atelier-trace-on":"atelier-trace-off";performance.clearMeasures(label);performance.measure(label,{start:traceStart,end:performance.now()});}
 return <div className="atelier-original" data-mode={mode}>
 <header><div className="shell bar"><GroupomaniaBrand/>
 <nav aria-label="Espaces du studio">{modes.map((item,i)=><button className="navbtn" key={item} aria-pressed={item===view} onClick={()=>{setView(item);setComposer(false);}}><b>0{i+1}</b>{['Revue','Lignes','Stories'][i]}</button>)}</nav>
 <div className="tools"><button className="cta" onClick={()=>view==='stories'?file.current?.click():setComposer(value=>!value)}>{icon('plus')}<span>{['Annonce','Discussion','Vidéo'][mode]}</span></button>{avatar(user??undefined)}<button onClick={logout}>Déconnexion</button></div></div></header>
 <main>
 {notice&&<p role="alert" className="shell errorBox">{notice}</p>}
 {failed&&<div role="alert" className="shell errorBox">Impossible de charger le fil. <button onClick={load}>Réessayer</button></div>}
 {view!=='stories'&&composer&&<form className="shell formBox" onSubmit={publish} onPaste={event=>{if(view!=="revue")return;const files=Array.from(event.clipboardData.files).filter(file=>file.type.startsWith("image/"));if(files.length){event.preventDefault();selectPhotos(files);}}}><div className="line"><strong>{view==='lignes'?'Nouvelle discussion':'Nouvelle annonce'}</strong><button type="button" onClick={()=>setComposer(false)}>{icon('close')}</button></div><input placeholder="Sujet" value={subject} onChange={event=>setSubject(event.target.value)} aria-label="Sujet"/><label htmlFor="atelier-draft">Que souhaites-tu partager ?</label><textarea id="atelier-draft" placeholder="Votre message." value={draft} onChange={event=>setDraft(event.target.value)}/>{view==="revue"&&<><label className="photoChooser" onDragOver={event=>{if(event.dataTransfer.types.includes("Files")){event.preventDefault();event.currentTarget.classList.add("dragover");}}} onDragLeave={event=>event.currentTarget.classList.remove("dragover")} onDrop={event=>{event.preventDefault();event.currentTarget.classList.remove("dragover");selectPhotos(event.dataTransfer.files);}}>Ajouter des photos <span>Glisser-déposer ici, ou coller avec Ctrl+V</span><input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={event=>{selectPhotos(event.target.files);event.target.value="";}}/></label><div className="photoPreviews">{previews.map((url,i)=><div key={url}><img src={url} alt={"Aperçu "+(i+1)}/><button type="button" aria-label={"Retirer la photo "+(i+1)} onClick={()=>setPhotos(old=>old.filter((_,index)=>index!==i))}>×</button></div>)}</div></>}<button className="cta" disabled={busy||(!subject.trim()&&!draft.trim()&&!(view==="revue"&&photos.length))}>Publier ↗</button></form>}
 {view==='revue'&&<section className="shell"><div className="mast"><div><span className="mono">Forum · Annonces</span><h1><em>#</em>Atelier</h1></div>
 <div className="timeline"><div className="line"><strong>Depuis <output>{clock(since)}</output></strong>{delta!==0&&<span className="timeChange">{delta>0?"+":""}{delta} messages</span>}<button onClick={()=>{setCut(lastVisit!==null?Math.min(max,Math.max(min,lastVisit)):null);setFilter('all');}}>Dernier passage</button></div>
 <div className="scale"><svg id="hist" viewBox="0 0 600 48" preserveAspectRatio="none" aria-hidden="true">{Array.from({length:44},(_,i)=>{const lo=min+(max-min)*i/44,hi=min+(max-min)*(i+1)/44;const count=events.filter(row=>Date.parse(row.at)>=lo&&Date.parse(row.at)<hi).length;const h=count?Math.min(45,10+count*17):4;return <rect key={i} x={i*600/44+2} y={46-h} width="8" height={h} rx="1" className={hi>since?'live':''}/>;})}</svg><input id="time" type="range" min={min} max={max} step={60000} value={since} onChange={event=>{const next=Number(event.target.value);setDelta(countAt(next)-countAt(since));setCut(next);}} aria-label="Voir les annonces et commentaires après cette heure"/></div>
 <div className="scaleLabels">{[0,.25,.5,.75,1].map(f=><span key={f} style={{left:(f*100)+"%"}}>{clock(min+(max-min)*f)}</span>)}</div></div></div>
 <div className="newsbar line"><div className="cluster">{(['all','unread','me'] as const).map((key,i)=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{['Tous','Non lus','Mentions'][i]} <span>{groups[key].length}</span></button>)}</div><span className="mono">{filter==="me"?mentionCount+" mention"+(mentionCount===1?"":"s"):events.filter(row=>Date.parse(row.at)>=since&&filtered.some(post=>post.id===row.post.id)).length+" messages"} · {filtered.length} annonce{filtered.length===1?"":"s"}</span></div>
 {!posts&&!failed&&<p>Chargement.</p>}{posts&&filtered.length===0&&<div className="empty"><h2>Tout est calme.</h2><p>{all.length?'Aucun message pour cette sélection.':'Aucune publication pour le moment.'}</p><button className="cta" onClick={()=>setComposer(true)}>Créer une annonce</button></div>}
 {filtered.length>1&&<div className="newsGrid">{card(filtered[0],true)}<div className="secondary">{filtered.slice(1).map(post=>card(post,false))}</div></div>}{filtered.length===1&&<div className="singleNews">{card(filtered[0],true)}<section className="singleComments" id={"revue-comments-"+filtered[0].id} aria-label="Commentaires"><div className="line"><h2>Commentaires</h2><span className="mono">{filtered[0].comments.length} réponse{filtered[0].comments.length===1?"":"s"}</span></div>{filtered[0].comments.length===0&&<p className="auth-intro">Sois le premier à répondre.</p>}{filtered[0].comments.map(comment=><div key={comment.id} className={"bubble"+(filter==="me"&&containsMention(comment.content)?" picked":"")}>{avatar(comment.author)}<div><strong>{comment.author.firstName} {comment.author.lastName}</strong><time>{clock(comment.createdAt)}</time><p>{comment.content}</p></div></div>)}<form className="reply" onSubmit={event=>respond(event,filtered[0].id)}><input aria-label="Ta réponse" placeholder="Votre réponse…" value={replyDrafts[filtered[0].id]??""} onChange={event=>setReplyDrafts(old=>({...old,[filtered[0].id]:event.target.value}))}/><button className="send" disabled={busy||!(replyDrafts[filtered[0].id]??"").trim()} aria-label="Répondre">{icon("up")}</button></form></section></div>}</section>}
 {view==='lignes'&&<section className="tracks shell"><div className="dispatch"><h1><span>#</span> Atelier</h1><DiscussionFilters items={all.map(post=>({id:post.id,label:heading(post)||"Discussion",color:rail(post)}))} selected={trackIds} onSelect={id=>{const hidden=hiddenLanes.includes(id);setHiddenLanes(old=>hidden?old.filter(item=>item!==id):[...old,id]);if(hidden){const post=all.find(p=>p.id===id);if(post)choose(post);}}}/></div>
 {visibleLines.length===0?<div className="linesEmpty"><button className="cta" onClick={()=>all.length?setHiddenLanes([]):setComposer(true)}>{all.length?"Afficher toutes les discussions":"Créer une discussion"}</button></div>:<div className="junction" style={{'--rail':selected?rail(selected):palette[0]} as React.CSSProperties}><div className="map"><div className="mapHead line"><span className="streamState">{connected?"● En direct":"◌ Reconnexion…"}</span><div className="liveControls"><button onClick={()=>setTrace(value=>!value)}>{trace?"Masquer les tracés":"Afficher les tracés"}</button><button onClick={live}>{unseen?unseen+" nouveaux · Direct":"Direct ↓"}</button></div></div><div ref={weave} className={"weave"+(trace?"":" traces-hidden")} style={{'--network':(trace?graphWidth:0)+'px'} as React.CSSProperties} tabIndex={0} aria-label="Chronologie des discussions">
 {trace&&trackIds.length>0&&<div className="wireViewport" style={{height:rows.length*80+'px'}} aria-label="Fils de discussion. Glisser horizontalement."
 onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;const el=event.currentTarget;const target=event.target as Element;const track=target.closest("[data-track-id]")?.getAttribute("data-track-id")??null;mapDrag.current={id:event.pointerId,x:event.clientX,left:el.scrollLeft,moved:false,track};el.setPointerCapture?.(event.pointerId);}}
 onPointerMove={event=>{const state=mapDrag.current;if(!state||state.id!==event.pointerId)return;const dx=state.x-event.clientX;if(!state.moved&&Math.abs(dx)<6)return;state.moved=true;event.currentTarget.classList.add("mapDragging");event.currentTarget.scrollLeft=state.left+dx;}}
 onPointerUp={event=>{const state=mapDrag.current;if(!state||state.id!==event.pointerId)return;mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);if(!state.moved&&state.track){const post=visibleLines.find(item=>item.id===state.track);if(post)choose(post);}}}
 onPointerCancel={event=>{mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");}}
 onLostPointerCapture={event=>{mapDrag.current=null;event.currentTarget.classList.remove("mapDragging");}}>
 <svg className="wires" style={{height:rows.length*80+'px',width:width+'px'}} aria-hidden="true">{wires}</svg></div>}
 {rows.map(row=><button key={row.id} className="event" style={{'--rail':rail(row.post)} as React.CSSProperties} aria-current={row.id===selectedMessage?true:undefined} onClick={()=>choose(row.post,row.id)}><time>{clock(row.at)}</time><span className="info">{avatar(row.author)}<span><span className="caption"><b>{row.author.firstName} {row.author.lastName}</b><small>{heading(row.post).slice(0,16)}</small></span><span className="preview">{row.text}</span></span>{user&&row.author.id!==user.id&&Date.parse(row.at)>(readAt[row.post.id]??0)&&<i className="new" aria-label="Non lu"/>}</span></button>)}</div></div>
 <section className="panel" aria-label="Discussion">{selected?<><div className="panelTop"><div className="line"><span className="mono"># Atelier · {selected.comments.length+1} messages</span></div><h2>{heading(selected)}</h2></div><div className="thread" ref={thread}>
 {[{id:selected.id,author:selected.author,createdAt:selected.createdAt,content:selected.content},...selected.comments].map(row=><div key={row.id} id={"message-"+row.id} tabIndex={-1} className={"bubble"+(row.id===selectedMessage?" picked":"")}>{avatar(row.author)}<div><strong>{row.author.firstName} {row.author.lastName}</strong><time>{clock(row.createdAt)}</time><p>{row.content}</p></div></div>)}</div>
 <div className="panelBottom"><form className="reply" onSubmit={event=>respond(event,selected.id)}><input aria-label="Ta réponse" placeholder="Votre réponse…" value={replyDrafts[selected.id]??""} onChange={event=>setReplyDrafts(old=>({...old,[selected.id]:event.target.value}))}/><button className="send" disabled={busy||!(replyDrafts[selected.id]??"").trim()} aria-label="Répondre">{icon('up')}</button></form></div></>:<div className="panelTop"><h2>Aucune discussion affichée</h2><button className="cta" onClick={()=>all.length?setHiddenLanes([]):setComposer(true)}>{all.length?"Afficher toutes les discussions":"Créer une discussion"}</button></div>}</section></div>}</section>}
 {view==='stories'&&<AtelierStories fileInput={file}/>}
 {reader&&view==='revue'&&<dialog ref={forumReader} className="reader" aria-label="Discussion" onClose={()=>setReaderId(null)} open={typeof HTMLDialogElement.prototype.showModal!=='function'?true:undefined}><section className="panel"><div className="panelTop"><div className="line"><span className="mono"># Atelier · {reader.comments.length} commentaires</span><button aria-label="Fermer" onClick={()=>{forumReader.current?.close?.();setReaderId(null);}}>{icon('close')}</button></div><h2>{heading(reader)}</h2></div><div className="thread">{reader.images.some(image=>image.mimeType)?<div className="photoGallery">{reader.images.filter(image=>image.mimeType).map((image,i)=><PostPhoto key={image.id} id={image.id} alt={"Photo "+(i+1)+" de la publication"}/>)}</div>:cover(reader)}{[{id:reader.id,author:reader.author,createdAt:reader.createdAt,content:reader.content},...reader.comments].map(row=><div key={row.id} className="bubble">{avatar(row.author)}<div><strong>{row.author.firstName} {row.author.lastName}</strong><time>{clock(row.createdAt)}</time><p>{row.content}</p></div></div>)}</div><div className="panelBottom"><form className="reply" onSubmit={event=>respond(event,reader.id)}><input aria-label="Ta réponse" value={replyDrafts[reader.id]??""} onChange={event=>setReplyDrafts(old=>({...old,[reader.id]:event.target.value}))}/><button className="send" disabled={busy||!(replyDrafts[reader.id]??"").trim()} aria-label="Répondre">{icon('up')}</button></form></div></section></dialog>}
 </main></div>;
}
