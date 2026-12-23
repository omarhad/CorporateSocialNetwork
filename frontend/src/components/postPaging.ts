import { Post, Comment } from '../config/types';
export const POST_PAGE_SIZE=100;
export const commentCount=(post:Post)=>post._count?.comments??post.comments.length;
const commentOrder=(a:Comment,b:Comment)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
export function mergeComments(current:Comment[],older:Comment[]){return Array.from(new Map([...older,...current].map(row=>[row.id,row])).values()).sort(commentOrder);}
export function preserveHistory(previous:Post|undefined,incoming:Post):Post{
 if(!previous||!incoming._count||incoming.comments.length>=incoming._count.comments||!incoming.comments.length)return incoming;
 const boundary=incoming.comments[0],history=previous.comments.filter(row=>commentOrder(row,boundary)<0);
 const incomingIds=new Set(incoming.comments.map(row=>row.id)),priorIds=new Set(previous.comments.map(row=>row.id)),frontier=previous.comments[previous.comments.length-1];
 const additions=incoming.comments.filter(row=>!priorIds.has(row.id)&&(!frontier||commentOrder(row,frontier)>0)).length;
 const visibleRemovals=previous.comments.filter(row=>commentOrder(row,boundary)>=0&&!incomingIds.has(row.id)).length;
 if(previous._count&&incoming._count.comments-previous._count.comments<additions-visibleRemovals)return incoming;
 return {...incoming,comments:mergeComments(incoming.comments,history).slice(-incoming._count.comments)};
}
const order=(a:Post,b:Post)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id);
export function mergePage(current:Post[]|null,older:Post[]):Post[]{
 const map=new Map(older.map(post=>[post.id,post]));
 current?.forEach(post=>map.set(post.id,post));
 return Array.from(map.values()).sort(order);
}
/** Newest snapshots replace matching records and only retain loaded posts older than the snapshot frontier. */
export function mergeNewest(current:Post[]|null,newest:Post[]):Post[]{
 const prior=new Map((current??[]).map(post=>[post.id,post]));
 newest=newest.map(post=>preserveHistory(prior.get(post.id),post));
 if(newest.length<POST_PAGE_SIZE||!current||current.length<=POST_PAGE_SIZE)return newest.slice().sort(order);
 const sorted=newest.slice().sort(order),oldest=sorted[sorted.length-1];
 const known=new Set(sorted.map(post=>post.id));
 return mergePage(sorted,current.filter(post=>!known.has(post.id)&&order(post,oldest)>0));
}
