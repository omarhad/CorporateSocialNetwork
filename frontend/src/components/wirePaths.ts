export const WIRE_STEP=24;
export type WirePath = {id:string; line:string; active:string};
const x=(index:number)=>9+index*WIRE_STEP;
const curve=(from:number,to:number,y:number)=>
 ' C'+from+' '+(y+22)+' '+to+' '+(y+17)+' '+to+' '+(y+40)+' V'+(y+80);

/**
 * A wire retains its route through the chronological rows, but uses at most two
 * SVG paths instead of one DOM element per wire per message. Straight segments
 * are combined; only lanes actually moved by a message need a new curve.
 */
export function buildWirePaths(ids:string[], events:{post:{id:string}}[]):WirePath[]{
 const order=ids.slice();
 const positions=new Map(ids.map((id,index)=>[id,index]));
 const paths=new Map(ids.map((id,index)=>[id,{id,line:'M'+x(index)+' 0',active:'',end:0}]));
 events.forEach((event,index)=>{
  const at=positions.get(event.post.id);
  if(at===undefined)return;
  const y=index*80;
  const active=paths.get(event.post.id)!;
  active.active+=' M'+x(at)+' '+y+curve(x(at),x(order.length-1),y);
  if(at===order.length-1)return;
  for(let i=at+1;i<order.length;i++){
   const id=order[i],path=paths.get(id)!;
   if(path.end<y)path.line+=' V'+y;
   path.line+=curve(x(i),x(i-1),y);path.end=y+80;
   order[i-1]=id;positions.set(id,i-1);
  }
  if(active.end<y)active.line+=' V'+y;
  active.line+=curve(x(at),x(order.length-1),y);active.end=y+80;
  order[order.length-1]=event.post.id;positions.set(event.post.id,order.length-1);
 });
 return Array.from(paths.values()).map(({id,line,active,end})=>({id,line:line+(end<events.length*80?' V'+events.length*80:''),active}));
}

/** Generate only the visible rows while preserving the exact lane order at their start. */
export function buildWireWindow(ids:string[],events:{post:{id:string}}[],start:number,end:number):WirePath[]{
 const latest=new Map<string,number>(),known=new Set(ids);
 for(let i=0;i<start;i++)if(known.has(events[i].post.id))latest.set(events[i].post.id,i);
 const order=ids.filter(id=>!latest.has(id)).concat(Array.from(latest.entries()).sort((a,b)=>a[1]-b[1]).map(([id])=>id));
 return buildWirePaths(order,events.slice(start,end));
}
