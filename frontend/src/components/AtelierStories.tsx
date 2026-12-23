import { RefObject, useEffect, useRef, useState } from 'react';
import { drawClip } from './atelierClips';
const reels=[
 {name:'Sérigraphie',artist:'Lou Simon',text:'L’encre, le papier, le geste. Un tirage prend forme.'},
 {name:'Vinyle',artist:'Noé Tran',text:'Une pause musicale dans les coulisses de l’atelier.'},
 {name:'Reliure',artist:'Lina Martin',text:'Du papier à l’objet : les étapes d’une reliure.'}
];
const icons:Record<string,string>={heart:'M20.8 5.7a5.6 5.6 0 0 0-8 .1L12 6.7l-.9-.9a5.55 5.55 0 0 0-8 7.7L12 22l8.8-8.5a5.6 5.6 0 0 0 0-7.8Z',save:'M6 3.5Q6 3 7 3h10q1 0 1 1v17l-6-4-6 4Z',up:'M12 20V4m-7 7 7-7 7 7',play:'M6 4l13 8-13 8Z',pause:'M8 5v14M16 5v14'};
const icon=(key:string)=><svg aria-hidden="true" viewBox="0 0 24 24"><path d={icons[key]}/></svg>;
function Preview({index}:{index:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const ctx=ref.current?.getContext('2d');if(!ctx)return;ctx.setTransform(.25,0,0,.25,0,0);drawClip(ctx,index,.42);},[index]);
 return <canvas width={135} height={240} ref={ref} aria-hidden="true"/>;
}
export default function AtelierStories({fileInput}:{fileInput:RefObject<HTMLInputElement>}){
 const [selected,setSelected]=useState(0);
 const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [saved,setSaved]=useState<number[]>([]);
 const [liked,setLiked]=useState<number[]>([]);
 const [localVideo,setLocalVideo]=useState<File|null>(null);
 const [localUrl,setLocalUrl]=useState('');
 const [elapsed,setElapsed]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null);
 const progress=useRef(0);
 useEffect(()=>{if(!localVideo){setLocalUrl('');return;}const url=URL.createObjectURL(localVideo);setLocalUrl(url);return()=>URL.revokeObjectURL(url);},[localVideo]);
 useEffect(()=>{progress.current=0;setElapsed(0);},[selected]);
 useEffect(()=>{if(localVideo)return;const ctx=canvas.current?.getContext('2d');if(!ctx)return;
  let frame=0,previous=0;
  const animate=(now:number)=>{if(playing&&previous)progress.current=(progress.current+(now-previous)/12000)%1;previous=now;drawClip(ctx,selected,progress.current);setElapsed(progress.current*12);if(playing)frame=requestAnimationFrame(animate);};
  frame=requestAnimationFrame(animate);return()=>cancelAnimationFrame(frame);
 },[selected,playing,localVideo]);
 const choose=(index:number)=>{setLocalVideo(null);setSelected((index+reels.length)%reels.length);setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);};
 const toggle=(values:number[],setter:(value:number[])=>void)=>setter(values.includes(selected)?values.filter(value=>value!==selected):[...values,selected]);
 const item=reels[selected];
 const seek=(value:number)=>{progress.current=value/12;setElapsed(value);const ctx=canvas.current?.getContext('2d');if(ctx)drawClip(ctx,selected,progress.current);};
 return <section className="reelStage shell" aria-label="Stories de démonstration" onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();choose(selected+1);}if(event.key==='ArrowUp'){event.preventDefault();choose(selected-1);}}}>
 <input type="file" accept="video/*" hidden ref={fileInput} onChange={event=>{const f=event.target.files?.[0];if(f&&f.type.startsWith('video/'))setLocalVideo(f);}}/>
 <aside className="reelList"><h1>Stories</h1><p>Les coulisses de l'atelier</p><div className="items">{reels.map((v,i)=><button key={v.name} aria-pressed={!localVideo&&selected===i} onClick={()=>choose(i)}><Preview index={i}/><span><strong>{v.name}</strong><small>{v.artist}<br/>0:12</small></span></button>)}</div><p className="demoBadge">Démonstration locale · aucune vidéo transmise au serveur.</p></aside>
 <div className="reel">{localUrl?<video className="motion" src={localUrl} controls playsInline aria-label="Aperçu de la vidéo locale"/>:<><canvas width={540} height={960} className="motion" aria-label={item.name} ref={canvas}/><button className="tap" aria-label="Lecture ou pause" onClick={()=>setPlaying(v=>!v)}><span>{icon(playing?'pause':'play')}</span></button></>}
 <div className="topVid"><b># Atelier</b><span>{localVideo?'Aperçu local':(selected+1)+' / '+reels.length}</span></div>
 {!localVideo&&<div className="footVid"><div className="by"><span className="avatar memberAvatar">{item.artist.split(' ').map(word=>word[0]).join('')}</span>{item.artist}</div><p>{item.text}</p><div className="videoBar"><button aria-label={playing?'Pause':'Lecture'} onClick={()=>setPlaying(v=>!v)}>{icon(playing?'pause':'play')}</button><time>0:{String(Math.floor(elapsed)).padStart(2,'0')}</time><input type="range" min={0} max={12} step={.05} value={elapsed} aria-label="Position dans le clip" onChange={event=>seek(Number(event.target.value))}/><time>0:12</time></div></div>}</div>
 {!localVideo&&<div className="sideActions"><button aria-pressed={liked.includes(selected)} aria-label="J’aime ce clip" onClick={()=>toggle(liked,setLiked)}>{icon('heart')}<span>{liked.includes(selected)?1:0}</span></button><button aria-pressed={saved.includes(selected)} aria-label="Garder" onClick={()=>toggle(saved,setSaved)}>{icon('save')}<span>{saved.includes(selected)?'Gardé':'Garder'}</span></button></div>}
 <div className="updown"><button aria-label="Clip précédent" onClick={()=>choose(selected-1)}>{icon('up')}</button><button aria-label="Clip suivant" onClick={()=>choose(selected+1)}>{icon('up')}</button></div>
 </section>;
}
