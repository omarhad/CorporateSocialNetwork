import {useEffect,useRef,useState,PointerEvent,KeyboardEvent} from 'react';

const GAP=8;
const MIN_THUMB=32;
interface Metrics {max:number;position:number;thumb:number;travel:number}
const empty:Metrics={max:0,position:0,thumb:0,travel:0};

export default function DocumentScrollbar(){
 const [metrics,setMetrics]=useState<Metrics>(empty);
 const [dragging,setDragging]=useState(false);
 const drag=useRef<{pointer:number;offset:number}|null>(null);
 const track=useRef<HTMLDivElement>(null);

 useEffect(()=>{
  let frame=0;
  let disposed=false;
  const measure=()=>{
   frame=0;
   if(disposed)return;
   const root=document.scrollingElement??document.documentElement;
   const height=root.clientHeight;
   const max=Math.max(0,root.scrollHeight-height);
   const length=Math.max(0,height-GAP);
   const thumb=max>0?Math.min(length,Math.max(MIN_THUMB,length*height/root.scrollHeight)):0;
   const travel=Math.max(0,length-thumb);
   const position=Math.max(0,Math.min(max,root.scrollTop));
   setMetrics(old=>old.max===max&&old.position===position&&old.thumb===thumb&&old.travel===travel?old:{max,position,thumb,travel});
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
  measure();
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
  observer?.observe(document.body);
  return()=>{disposed=true;window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);observer?.disconnect();if(frame)cancelAnimationFrame(frame)};
 },[]);

 if(metrics.max<=1)return null;
 const offset=metrics.travel*metrics.position/metrics.max;
 const to=(y:number,grab:number)=>{
  const rect=track.current?.getBoundingClientRect();
  if(!rect||metrics.travel<=0)return;
  const value=Math.max(0,Math.min(metrics.travel,y-rect.top-grab));
  window.scrollTo({top:metrics.max*value/metrics.travel,behavior:'auto'});
 };
 const down=(event:PointerEvent<HTMLDivElement>)=>{
  if(event.button!==0)return;
  const rect=event.currentTarget.getBoundingClientRect();
  if(metrics.travel<=0)return;
  const local=event.clientY-rect.top;
  const inside=local>=offset&&local<=offset+metrics.thumb;
  const grab=inside?local-offset:metrics.thumb/2;
  event.preventDefault();
  drag.current={pointer:event.pointerId,offset:grab};
  setDragging(true);
  event.currentTarget.setPointerCapture?.(event.pointerId);
  if(!inside)to(event.clientY,grab);
 };
 const move=(event:PointerEvent<HTMLDivElement>)=>{
  if(drag.current?.pointer===event.pointerId)to(event.clientY,drag.current.offset);
 };
 const up=(event:PointerEvent<HTMLDivElement>)=>{
  if(drag.current?.pointer!==event.pointerId)return;
  drag.current=null;setDragging(false);
  if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
 };
 const key=(event:KeyboardEvent<HTMLDivElement>)=>{
  const page=window.innerHeight*.9;
  const target:Record<string,number>={ArrowDown:metrics.position+40,ArrowUp:metrics.position-40,PageDown:metrics.position+page,PageUp:metrics.position-page,Home:0,End:metrics.max, ' ':metrics.position+(event.shiftKey?-page:page)};
  if(!(event.key in target))return;
  event.preventDefault();
  window.scrollTo({top:Math.max(0,Math.min(metrics.max,target[event.key])),behavior:'auto'});
 };
 return <div ref={track} className="document-scrollbar" role="scrollbar" aria-label="Défilement de la page" aria-controls="groupomania-content"
  aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100*metrics.position/metrics.max)}
  tabIndex={0} data-dragging={dragging} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
  onLostPointerCapture={event=>{if(drag.current?.pointer===event.pointerId){drag.current=null;setDragging(false)}}} onKeyDown={key}>
  <span className="document-scrollbar-thumb" aria-hidden="true" style={{height:metrics.thumb,transform:'translateY('+offset+'px)'}}/>
 </div>;
}