import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';

interface FilterItem {id:string;label:string;color:string}
export default function DiscussionFilters({items,selected,onSelect}:{items:FilterItem[];selected:string[];onSelect:(id:string)=>void}){
 const row=useRef<HTMLDivElement>(null);
 const drag=useRef<{id:number;x:number;left:number;moved:boolean}|null>(null);
 const suppress=useRef(false);
 const [edges,setEdges]=useState({start:true,end:true});
 const update=useCallback(()=>{
  const el=row.current;if(!el)return;
  const start=el.scrollLeft<=2,end=el.scrollLeft+el.clientWidth>=el.scrollWidth-2;
  setEdges(old=>old.start===start&&old.end===end?old:{start,end});
 },[]);
 const signature=items.map(item=>item.id+item.label).join('|');
 useEffect(()=>{
  const el=row.current;if(!el)return;
  update();
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update);
  observer?.observe(el);Array.from(el.children).forEach(child=>observer?.observe(child));
  const wheel=(event:WheelEvent)=>{
   if(Math.abs(event.deltaX)>Math.abs(event.deltaY)||el.scrollWidth<=el.clientWidth)return;
   const before=el.scrollLeft;el.scrollLeft+=event.deltaY;if(el.scrollLeft!==before)event.preventDefault();
  };
  el.addEventListener('wheel',wheel,{passive:false});
  return()=>{observer?.disconnect();el.removeEventListener('wheel',wheel);};
 },[signature,update]);
 const shift=(direction:number)=>{
  const el=row.current;if(!el)return;el.scrollBy({left:direction*Math.max(160,el.clientWidth*.68),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 };
 const arrow=(direction:number)=><svg aria-hidden="true" viewBox="0 0 24 24"><path d={direction<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7'}/></svg>;
 return <div className="legendCarousel">
  <button type="button" className="legendArrow" aria-label="Discussions précédentes" disabled={edges.start} onClick={()=>shift(-1)}>{arrow(-1)}</button>
  <div ref={row} className="legend legendRail" aria-label="Filtrer les discussions" tabIndex={0} onScroll={update}
   onKeyDown={event=>{if(event.target!==event.currentTarget)return;if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();shift(event.key==='ArrowRight'?1:-1);}}}
   onPointerDown={event=>{suppress.current=false;if(event.pointerType!=='mouse'||event.button!==0||event.currentTarget.scrollWidth<=event.currentTarget.clientWidth)return;drag.current={id:event.pointerId,x:event.clientX,left:event.currentTarget.scrollLeft,moved:false};}}
   onPointerMove={event=>{const state=drag.current;if(!state||state.id!==event.pointerId)return;const distance=event.clientX-state.x;if(!state.moved&&Math.abs(distance)<6)return;if(!state.moved){state.moved=true;suppress.current=true;event.currentTarget.classList.add('dragging');event.currentTarget.setPointerCapture?.(event.pointerId);}event.preventDefault();event.currentTarget.scrollLeft=state.left-distance;}}
   onPointerUp={event=>{if(drag.current?.moved)event.currentTarget.releasePointerCapture?.(event.pointerId);drag.current=null;event.currentTarget.classList.remove('dragging');}}
   onPointerCancel={event=>{drag.current=null;suppress.current=false;event.currentTarget.classList.remove('dragging');}}
   onPointerLeave={event=>{if(drag.current&&!drag.current.moved){drag.current=null;event.currentTarget.classList.remove('dragging');}}}
   onClickCapture={event=>{if(suppress.current){suppress.current=false;event.preventDefault();event.stopPropagation();}}}>
   {items.map(item=><button type="button" style={{'--rail':item.color} as CSSProperties} key={item.id} aria-pressed={selected.includes(item.id)}
    onClick={event=>{onSelect(item.id);event.currentTarget.scrollIntoView?.({behavior:'smooth',block:'nearest',inline:'nearest'});}}><i/>{item.label}</button>)}
  </div>
  <button type="button" className="legendArrow" aria-label="Discussions suivantes" disabled={edges.end} onClick={()=>shift(1)}>{arrow(1)}</button>
 </div>;
}
