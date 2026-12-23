import { KeyboardEvent, MouseEvent, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PostPhoto from './PostPhoto';
import {safeDemoAsset} from './mediaUrls';
import './photo-viewer.css';

export type PhotoViewerItem = { id:string; url?:string; mimeType?:string|null; alt?:string };
type Props={items:PhotoViewerItem[];initialIndex?:number;onClose:()=>void};

function Glyph({direction}:{direction:'close'|'previous'|'next'}){
 return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d={direction==='close'?'M6 6l12 12M18 6L6 18':direction==='previous'?'M15 5l-7 7 7 7':'M9 5l7 7-7 7'}/>
 </svg>;
}

/** Mount only while open. Native modal keeps nested readers and the page behind it inert. */
export default function PhotoViewer({items,initialIndex=0,onClose}:Props){
 const [index,setIndex]=useState(()=>Math.max(0,Math.min(initialIndex,items.length-1)));
 const dialog=useRef<HTMLDialogElement>(null);
 const close=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(typeof element.showModal==='function')element.showModal();
  else element.setAttribute('open','');
  close.current?.focus();
  return ()=>{
   if(element.open&&typeof element.close==='function')element.close();
   if(previous?.isConnected)previous.focus();
  };
 },[]);

 if(items.length===0)return null;
 const current=Math.min(index,items.length-1);
 const item=items[current];
 const alt=item.alt||('Photo '+(current+1)+' de la publication');
 const src=safeDemoAsset(item.url);
 const move=(step:number)=>setIndex(old=>((Math.min(old,items.length-1)+step+items.length)%items.length));
 function onKeyDown(event:KeyboardEvent<HTMLDialogElement>){
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();}
  else if(items.length>1&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){
   event.preventDefault();event.stopPropagation();move(event.key==='ArrowLeft'?-1:1);
  }
 }
 function closeOnBackdrop(event:MouseEvent<HTMLElement>){
  if(event.target===event.currentTarget)onClose();
 }

 return createPortal(
  <dialog ref={dialog} className="photo-viewer" aria-label="Visionneuse de photos" aria-modal="true"
   onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
   onKeyDown={onKeyDown} onClick={closeOnBackdrop}>
   <div className="photo-viewer-toolbar">
    <span className="photo-viewer-count" aria-live="polite">Photo {current+1} sur {items.length}</span>
    <button ref={close} className="photo-viewer-button" type="button" aria-label="Fermer la visionneuse" onClick={onClose}><Glyph direction="close"/></button>
   </div>
   <div className="photo-viewer-stage" onClick={closeOnBackdrop}>
    {item.mimeType?
     <PostPhoto key={item.id} id={item.id} alt={alt} eager/>:
     src?<img key={item.id} src={src} alt={alt}/>:<span role="status">Photo indisponible</span>}
   </div>
   {items.length>1&&<div className="photo-viewer-navigation">
    <button className="photo-viewer-button" type="button" aria-label="Photo précédente" onClick={()=>move(-1)}><Glyph direction="previous"/></button>
    <button className="photo-viewer-button" type="button" aria-label="Photo suivante" onClick={()=>move(1)}><Glyph direction="next"/></button>
   </div>}
  </dialog>,document.body
 );
}