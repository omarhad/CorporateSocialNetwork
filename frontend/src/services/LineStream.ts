import {Post} from '../config/types';
import {demoLines,subscribeDemoLines} from '../config/demoApi';
export type LineUpdate=Post[]|{type:'snapshot';posts:Post[]}|{type:'delta';upserts:Post[];removed:string[]};
export async function connectLines(signal:AbortSignal,receive:(update:LineUpdate)=>void,connection:(online:boolean)=>void,_unauthorized:()=>void){
 if(signal.aborted)return;
 const feed=()=>{if(!signal.aborted)receive({type:'snapshot',posts:demoLines()});};
 connection(true);feed();const unsubscribe=subscribeDemoLines(feed);
 signal.addEventListener('abort',()=>{unsubscribe();connection(false);},{once:true});
}
