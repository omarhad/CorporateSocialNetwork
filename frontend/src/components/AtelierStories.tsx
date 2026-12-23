import { RefObject, useEffect, useRef, useState, useCallback, FormEvent } from 'react';
import { drawClip } from './atelierClips';
import StoryService, { Story } from '../services/StoryService';
import { useAuth } from './AuthContext';

const icons:Record<string,string>={heart:'M20.8 5.7a5.6 5.6 0 0 0-8 .1L12 6.7l-.9-.9a5.55 5.55 0 0 0-8 7.7L12 22l8.8-8.5a5.6 5.6 0 0 0 0-7.8Z',save:'M6 3.5Q6 3 7 3h10q1 0 1 1v17l-6-4-6 4Z',up:'M12 20V4m-7 7 7-7 7 7',play:'M6 4l13 8-13 8Z',pause:'M8 5v14M16 5v14',comment:'M21 11.6a9 8.6 0 0 1-9 8.6c-1.6 0-3-.3-4.3-1L3 21l1.5-4.8A8.3 8.3 0 0 1 3 11.6a9 8.6 0 1 1 18 0Z',close:'M5 5l14 14M19 5 5 19',audio:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14'};
const icon=(key:string)=><svg aria-hidden="true" viewBox="0 0 24 24"><path d={icons[key]}/></svg>;
const time=(sec:number)=>Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0');
function Preview({story}:{story:Story}) {
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const ctx=ref.current?.getContext('2d');if(!ctx||story.demoIndex===null)return;ctx.setTransform(.25,0,0,.25,0,0);drawClip(ctx,story.demoIndex,.42);},[story.demoIndex]);
 return story.demoIndex===null?<span className="storyPlaceholder" aria-hidden="true">▶</span>:<canvas width={135} height={240} ref={ref} aria-hidden="true"/>;
}
function SlidePreview({story}:{story:Story}) {
 const ref=useRef<HTMLCanvasElement>(null);
 const [url,setUrl]=useState('');
 useEffect(()=>{
  if(story.demoIndex!==null){const ctx=ref.current?.getContext('2d');if(ctx)drawClip(ctx,story.demoIndex,0);return;}
  let active=true,local='';StoryService.media(story.id).then(blob=>{if(active){local=URL.createObjectURL(blob);setUrl(local);}}).catch(()=>{});
  return()=>{active=false;if(local)URL.revokeObjectURL(local);};
 },[story.id,story.demoIndex]);
 return <>{story.demoIndex!==null?<canvas width={540} height={960} className="motion" ref={ref} aria-hidden="true"/>:url?<video className="motion" src={url} muted playsInline preload="auto"/>:<div className="slidePlaceholder">{story.title}</div>}<div className="topVid"><b># Atelier</b></div></>;
}
export default function AtelierStories({fileInput}:{fileInput:RefObject<HTMLInputElement>}) {
 const {user}=useAuth();
 const [allStories,setStories]=useState<Story[]>([]);
 const [onlySaved,setOnlySaved]=useState(false);
 const [slide,setSlide]=useState<{target:Story;direction:number}|null>(null);
 const [selection,setSelection]=useState('');
 const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [saved,setSaved]=useState<string[]>([]);
 const [muted,setMuted]=useState(true);
 const [pending,setPending]=useState<File|null>(null);
 const [pendingUrl,setPendingUrl]=useState('');
 const [remoteUrl,setRemoteUrl]=useState('');
 const [title,setTitle]=useState('');
 const [caption,setCaption]=useState('');
 const [elapsed,setElapsed]=useState(0);
 const [duration,setDuration]=useState(12);
 const [message,setMessage]=useState('');
 const [commentOpen,setCommentOpen]=useState(false);
 const [draft,setDraft]=useState('');
 const [busy,setBusy]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null);
 const video=useRef<HTMLVideoElement>(null);
 const progress=useRef(0);
 const resume=useRef(false);
 const lastGesture=useRef(0);
 const touch=useRef<number|null>(null);
 const stories=onlySaved?allStories.filter(story=>saved.includes(story.id)):allStories;
 const item=stories.find(story=>story.id===selection)??stories[0];
 const index=stories.findIndex(story=>story.id===item?.id);
 const load=useCallback(async()=>{try{setStories(await StoryService.list());setMessage('');}catch{setMessage('Impossible de charger les stories.');}},[]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{if(!user?.id)return;try{const value=localStorage.getItem('atelier-stories-'+user.id);if(value)setSaved(JSON.parse(value));}catch{/* stockage indisponible */}},[user?.id]);
 useEffect(()=>{if(!user?.id)return;try{localStorage.setItem('atelier-stories-'+user.id,JSON.stringify(saved));}catch{/* stockage indisponible */}},[saved,user?.id]);
 useEffect(()=>{if(!pending){setPendingUrl('');return;}const url=URL.createObjectURL(pending);setPendingUrl(url);return()=>URL.revokeObjectURL(url);},[pending]);
 useEffect(()=>{
  setRemoteUrl('');progress.current=0;setElapsed(0);setDuration(12);
  if(!item?.mimeType)return;
  let active=true,url='';
  StoryService.media(item.id).then(blob=>{if(active){url=URL.createObjectURL(blob);setRemoteUrl(url);}}).catch(()=>{if(active)setMessage('Vidéo inaccessible.');});
  return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[item?.id,item?.mimeType]);
 const demoIndex=item?.demoIndex;
 useEffect(()=>{
  if(pending||demoIndex===null||demoIndex===undefined)return;const ctx=canvas.current?.getContext('2d');if(!ctx)return;
  let frame=0,previous=0;
  const animate=(now:number)=>{if(playing&&previous)progress.current=(progress.current+(now-previous)/12000)%1;previous=now;drawClip(ctx,demoIndex,progress.current);setElapsed(progress.current*12);if(playing)frame=requestAnimationFrame(animate);};
  frame=requestAnimationFrame(animate);return()=>cancelAnimationFrame(frame);
 },[demoIndex,playing,pending]);
 useEffect(()=>{if(video.current){if(playing&&!commentOpen&&!pending)void video.current.play().catch(()=>setPlaying(false));else video.current.pause();}},[playing,remoteUrl,commentOpen,pending]);
 const choose=(next:number)=>{if(!stories.length)return;setSlide(null);setPending(null);setSelection(stories[(next+stories.length)%stories.length].id);setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);setCommentOpen(false);};
  const move=(step:number)=>{
  const now=Date.now();if(now-lastGesture.current<400||commentOpen||pending||slide||stories.length<2)return;
  lastGesture.current=now;
  const next=(index+step+stories.length)%stories.length;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){choose(next);return;}
  setPlaying(false);
  setSlide({target:stories[next],direction:Math.sign(step)});
 };
 const finishSlide=()=>{if(!slide)return;const next=stories.findIndex(story=>story.id===slide.target.id);if(next>=0)choose(next);else setSlide(null);};
 const seek=(value:number)=>{setElapsed(value);if(video.current)video.current.currentTime=value;else if(demoIndex!==null&&demoIndex!==undefined){progress.current=value/12;const ctx=canvas.current?.getContext('2d');if(ctx)drawClip(ctx,demoIndex,progress.current);}};
 const selectFile=(file?:File)=>{if(!file)return;if(!['video/mp4','video/webm'].includes(file.type)||file.size>15*1024*1024){setMessage('Vidéo MP4 ou WebM, 15 Mo maximum.');return;}setPlaying(false);setPending(file);setTitle(file.name.replace(/\.[^.]+$/,''));setCaption('');setDuration(0);setMessage('');};
 const upload=async(event:FormEvent)=>{event.preventDefault();if(!pending||busy||!title.trim())return;if(duration<=0||duration>60){setMessage('La vidéo doit durer entre 1 et 60 secondes.');return;}setBusy(true);try{const created=await StoryService.publish(pending,title.trim(),caption.trim());setPending(null);setSelection(created.id);await load();setPlaying(true);}catch{setMessage('Publication de la vidéo impossible.');}finally{setBusy(false);}};
 const openComments=()=>{resume.current=playing;setPlaying(false);video.current?.pause();setCommentOpen(true);};
 const closeComments=()=>{setCommentOpen(false);setPlaying(resume.current);};
 const comment=async(event:FormEvent)=>{event.preventDefault();if(!item||!draft.trim()||busy)return;setBusy(true);try{await StoryService.comment(item.id,draft.trim());setDraft('');await load();}catch{setMessage('Commentaire impossible.');}finally{setBusy(false);}};
 const like=async()=>{if(!item||busy)return;setBusy(true);try{await StoryService.like(item.id);await load();}catch{setMessage('Réaction impossible.');}finally{setBusy(false);}};
 const src=pending?pendingUrl:remoteUrl;
 return <section className="reelStage shell" aria-label="Stories" tabIndex={0} onDragOver={event=>{if(event.dataTransfer.types.includes("Files")){event.preventDefault();event.currentTarget.classList.add("dragover");}}} onDragLeave={event=>event.currentTarget.classList.remove("dragover")} onDrop={event=>{event.preventDefault();event.currentTarget.classList.remove("dragover");selectFile(event.dataTransfer.files[0]);}} onPaste={event=>{const file=Array.from(event.clipboardData.files).find(value=>value.type.startsWith("video/"));if(file){event.preventDefault();selectFile(file);}}} onKeyDown={event=>{if(event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;if(event.key==='ArrowDown'){event.preventDefault();move(1);}if(event.key==='ArrowUp'){event.preventDefault();move(-1);}}}>
  <input type="file" accept="video/mp4,video/webm" hidden ref={fileInput} onChange={event=>{selectFile(event.target.files?.[0]);event.target.value='';}}/>
  <aside className="reelList"><h1>Stories</h1><p>Les coulisses de l’atelier</p><div className="storyFilters" aria-label="Filtrer les stories"><button aria-pressed={!onlySaved} onClick={()=>setOnlySaved(false)}>Toutes</button><button aria-pressed={onlySaved} onClick={()=>setOnlySaved(true)}>Gardées ({saved.length})</button></div><div className="items">{stories.map((story,i)=><button key={story.id} aria-pressed={!pending&&i===index} onClick={()=>choose(i)}><Preview story={story}/><span><strong>{story.title}</strong><small>{story.author.firstName} {story.author.lastName}<br/>{story.demoIndex!==null?'0:12':'Vidéo'}</small></span></button>)}</div>{message&&<p role="alert">{message}</p>}<button className="cta" onClick={()=>fileInput.current?.click()}>Ajouter une vidéo</button><p className="demoBadge">Glisser-déposer une vidéo ici, ou coller un fichier vidéo. Stockage local PostgreSQL · membres authentifiés.</p></aside>
  {item||pending?<div className={"reel"+(slide?slide.direction>0?" slide-forward":" slide-backward":"")} tabIndex={0} onWheel={event=>{if(!event.ctrlKey&&Math.abs(event.deltaY)>20)move(Math.sign(event.deltaY));}} onTouchStart={event=>{touch.current=event.touches[0].clientY;}} onTouchEnd={event=>{if(touch.current!==null){const delta=touch.current-event.changedTouches[0].clientY;if(Math.abs(delta)>50)move(Math.sign(delta));touch.current=null;}}}>
   <div className="reelContent">{src?<video key={src} className="motion" src={src} muted={muted} loop={!pending} playsInline ref={video} controls={!!pending} onLoadedMetadata={()=>{const seconds=video.current?.duration??0;setDuration(Number.isFinite(seconds)?seconds:0);}} onTimeUpdate={()=>setElapsed(video.current?.currentTime??0)} aria-label={pending?'Aperçu de la vidéo':item?.title}/>:demoIndex!==undefined&&demoIndex!==null?<canvas width={540} height={960} className="motion" aria-label={item?.title} ref={canvas}/>:<p className="demoBadge">Chargement de la vidéo…</p>}
   {!pending&&<button className="tap" aria-label="Lecture ou pause" onClick={()=>setPlaying(v=>!v)}><span>{icon(playing?'pause':'play')}</span></button>}
   <div className="topVid"><b># Atelier</b><button aria-pressed={onlySaved} onClick={()=>setOnlySaved(value=>!value)}>{onlySaved?"Toutes":"Gardées ("+saved.length+")"}</button><span>{pending?'Aperçu local':(index+1)+' / '+stories.length}</span></div>
   {!pending&&item&&<div className="footVid"><div className="by"><span className="avatar memberAvatar">{item.author.firstName[0]}{item.author.lastName[0]}</span>{item.author.firstName} {item.author.lastName}</div><p>{item.caption}</p><div className="videoBar"><button aria-label={playing?'Pause':'Lecture'} onClick={()=>setPlaying(v=>!v)}>{icon(playing?'pause':'play')}</button><time>{time(elapsed)}</time><input type="range" min={0} max={duration||12} step={.05} value={Math.min(duration||12,elapsed)} aria-label="Position dans le clip" onChange={event=>seek(Number(event.target.value))}/><time>{time(duration)}</time>{item.mimeType&&<button aria-label={muted?'Activer le son':'Couper le son'} onClick={()=>setMuted(value=>!value)}>{icon('audio')}</button>}</div></div>}
   {pending&&<form className="storyOverlay" onSubmit={upload}><strong>Publier cette vidéo</strong><input aria-label="Titre de la vidéo" value={title} onChange={event=>setTitle(event.target.value)} maxLength={100} required/><textarea aria-label="Description" value={caption} onChange={event=>setCaption(event.target.value)} maxLength={1000}/>{message&&<p role="alert">{message}</p>}<div className="line"><button type="button" onClick={()=>setPending(null)}>Annuler</button><button type="submit" className="cta" disabled={busy}>Publier</button></div></form>}
   {commentOpen&&item&&<section className="storyOverlay" aria-label="Commentaires du clip"><div className="line"><strong>{item.comments.length} commentaires</strong><button aria-label="Fermer les commentaires" onClick={closeComments}>{icon('close')}</button></div><div className="storyComments">{item.comments.map(row=><div className="bubble" key={row.id}><span className="avatar memberAvatar">{row.author.firstName[0]}{row.author.lastName[0]}</span><div><strong>{row.author.firstName} {row.author.lastName}</strong><p>{row.content}</p></div></div>)}</div><form className="reply" onSubmit={comment}><input aria-label="Commenter la story" value={draft} onChange={event=>setDraft(event.target.value)}/><button className="send" disabled={busy||!draft.trim()}>{icon('up')}</button></form></section>}
  </div>{slide&&<div className="reelIncoming" onAnimationEnd={finishSlide} aria-hidden="true"><SlidePreview story={slide.target}/></div>}</div>:<div className="empty"><h2>{onlySaved?"Aucune vidéo gardée.":"Pas encore de vidéo."}</h2><button className="cta" onClick={()=>onlySaved?setOnlySaved(false):fileInput.current?.click()}>{onlySaved?"Voir toutes les vidéos":"Ajouter une vidéo"}</button></div>}
  {!pending&&item&&<div className="sideActions"><button disabled={busy} aria-pressed={!!user&&item.likes.some(row=>row.userId===user.id)} aria-label="J’aime ce clip" onClick={like}>{icon('heart')}<span>{item.likes.length}</span></button><button aria-label="Commentaires" onClick={openComments}>{icon('comment')}<span>{item.comments.length}</span></button><button aria-pressed={saved.includes(item.id)} aria-label="Garder" onClick={()=>setSaved(values=>values.includes(item.id)?values.filter(id=>id!==item.id):[...values,item.id])}>{icon('save')}<span>{saved.includes(item.id)?'Gardé':'Garder'}</span></button></div>}
  <div className="updown"><button aria-label="Clip précédent" onClick={()=>move(-1)}>{icon('up')}</button><button aria-label="Clip suivant" onClick={()=>move(1)}>{icon('up')}</button></div>
 </section>;
}
