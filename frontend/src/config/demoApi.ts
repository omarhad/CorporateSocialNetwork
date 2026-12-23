import {AxiosError, type AxiosAdapter, type AxiosResponse} from 'axios';
import type {User, Post, Comment, Image} from '../config/types';
import type {Story, StoryComment} from '../services/StoryService';

type DemoUser=User&{isActive:boolean};
type DemoPost=Post&{space:'REVUE'|'LINES'};
const stamp=(minutes:number)=>{const d=new Date(); d.setHours(0,0,0,0);d.setMinutes(minutes);return d.toISOString();};
const uid=()=>crypto.randomUUID();
const person=(id:string,firstName:string,lastName:string,position:string,isAdmin=false):DemoUser=>({id,email:id+'@demo.invalid',firstName,lastName,position,location:'Ville fictive',birthdate:'1995-01-01',isAdmin,isActive:true,avatarMimeType:null});
const users:DemoUser[]=[person('demo-alex','Alex','Démo','Membre du collectif',true),person('demo-lina','Lina','Martin','Design'),person('demo-sam','Sam','Benali','Communication'),person('demo-jo','Jo','Rivière','Photographie'),person('demo-lou','Lou','Simon','Fabrication'),person('demo-noe','Noé','Tran','Création')];
const me=()=>users[0];
const author=(i:number)=>users[i];
const topics=[
 ['forme','Le bleu de la série « Forme »',"La presse est réparée et le bleu est validé. On tire 30 affiches à 14 h. Rendez-vous avec les cadres et le papier crème.",1,699,'atelier'],
 ['vinyle','Un disque pour vendredi ?', "Vendredi à 17 h, écoute collective en salle bleue. Chacun apporte un vinyle.",2,531,'canal'],
 ['portrait','Les portraits du collectif',"Je passe demain matin au studio avec mon appareil pour le mur du hall. Le thème : les gestes du métier.",3,581,'canal'],
 ['catalogue','Le papier du catalogue',"Les deux maquettes sont sur la grande table. Vous avez jusqu’à jeudi pour choisir la couverture.",4,503,'canal'],
 ['cafe','Petit-déjeuner dans la cour',"Le soleil est de retour. Café dans la cour avant la réunion ?",5,490,'canal'],
] as const;
const chats=[
 [[1,490,'Premier essai sur papier crème. On garde le bleu ou on tente le rouge ?'],[3,520,'Je vote pour le bleu.'],[1,555,'La presse est réparée !'],[4,587,'J’ai gardé le papier crème de côté.'],[1,632,'Je lance 30 exemplaires à 14 h.'],[3,699,'@Alex Tu peux apporter les cadres avant 14 h ?']],
 [[2,531,'Vendredi, on écoute un disque au studio.'],[0,536,'Je peux ramener la platine.'],[5,574,'J’ai trouvé un nouveau pressage.'],[2,661,'Rendez-vous à 17 h.'],[5,691,'Je prends les enceintes.']],
 [[3,581,'Des portraits posés ou sur le vif ?'],[1,596,'Sur le vif !'],[4,638,'On garde les machines en arrière-plan ?'],[3,673,'Oui, ça montre le geste.']],
 [[4,503,'Les deux maquettes sont sur la grande table.'],[2,526,'La verte est superbe.'],[4,615,'Oui, du 120 g recyclé.'],[1,650,'@Alex Tu peux confirmer le choix ?']],
 [[5,490,'Café dans la cour ?'],[2,503,'J’arrive avec les croissants.'],[3,522,'Je descends !']]
] as const;
const makeComment=(who:number,t:number,content:string):Comment=>({id:uid(),content,createdAt:stamp(t),updatedAt:stamp(t),author:author(who),post:0,likes:[],reactions:[]});
let posts:DemoPost[]=topics.flatMap(([key,title,body,who,at,asset],i)=>{
 const thread=chats[i];const base={author:author(who),createdAt:stamp(at),updatedAt:stamp(at),likes:[author(2)],reactions:[]};
 const comments=thread.slice(1).map(([who,t,text])=>makeComment(who,t,text));
 return [{...base,id:'demo-revue-'+key,space:'REVUE' as const,content:title+'\n'+body,comments:i===0?[makeComment(3,700,'Super !'),makeComment(4,704,'Le papier est prêt.')]:comments,images:[{id:'demo-img-'+key,post:0,url:'/atelier-assets/'+asset+'.jpg'}]},
 {...base,id:'demo-lignes-'+key,space:'LINES' as const,createdAt:stamp(thread[0][1]),author:author(thread[0][0]),content:title+'\n'+thread[0][2],comments:thread.slice(1).map(([w,t,text])=>makeComment(w,t,text)),images:[]}];
});
let stories:Story[]=[{id:'demo-story-0',title:'Forme',caption:'L’encre, le papier, le geste. Un tirage prend forme.',createdAt:stamp(700),demoIndex:0,mimeType:null,author:author(4),comments:[],likes:[{userId:author(1).id}]},{id:'demo-story-1',title:'Vinyle',caption:'Une pause musicale dans les coulisses.',createdAt:stamp(698),demoIndex:1,mimeType:null,author:author(5),comments:[],likes:[]},{id:'demo-story-2',title:'Reliure',caption:'Du papier à l’objet : les étapes d’une reliure.',createdAt:stamp(696),demoIndex:2,mimeType:null,author:author(1),comments:[],likes:[]}];
const media=new Map<string,Blob>();
const audit:{id:string;action:string;targetId:string;actorId:string;actor:DemoUser;createdAt:string;detail:string}[]=[];
const log=(action:string,id:string)=>audit.unshift({id:uid(),action,targetId:id,actorId:me().id,actor:me(),createdAt:new Date().toISOString(),detail:'Action de démonstration locale'});
const sorted=(space:string)=>posts.filter(p=>p.space===space).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(p=>({...p,_count:{comments:p.comments.length}}));
export const demoLines=()=>structuredClone(sorted('LINES'));
const subscribers=new Set<()=>void>();
export const subscribeDemoLines=(fn:()=>void)=>{subscribers.add(fn);return()=>subscribers.delete(fn);};
const emit=()=>queueMicrotask(()=>subscribers.forEach(fn=>fn()));
const post=(id:string)=>posts.find(p=>p.id===id);
const comment=(id:string)=>posts.flatMap(p=>p.comments).find(c=>c.id===id);
const story=(id:string)=>stories.find(s=>s.id===id);
const allComments=()=>[...posts.flatMap(p=>p.comments.map(c=>({...c,source:p.space==='LINES'?'lignes':'revue',parentId:p.id}))),...stories.flatMap(s=>s.comments.map(c=>({...c,source:'stories',parentId:s.id})))];
const removeComment=(id:string)=>{posts.forEach(p=>p.comments=p.comments.filter(c=>c.id!==id));stories.forEach(s=>s.comments=s.comments.filter(c=>c.id!==id));};
const count=(s:Story)=>({...s,_count:{comments:s.comments.length}});
const newComment=(content:string,replyToId?:string):Comment=>({id:uid(),content,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),author:me(),post:0,likes:[],reactions:[],replyToId});
const output=(config:Parameters<AxiosAdapter>[0],data:unknown):AxiosResponse=>({config,status:200,statusText:'OK',headers:{},data:data instanceof Blob?data:structuredClone(data)});
function missing(config:Parameters<AxiosAdapter>[0],message='Fonction non disponible dans la démonstration'):never {throw new AxiosError(message,'ERR_BAD_REQUEST',config,undefined,{config,status:404,statusText:'Demo',headers:{},data:{message}});}
const matches=(obj:unknown,q:string)=>JSON.stringify(obj).toLowerCase().includes(q.toLowerCase());
export const demoAdapter:AxiosAdapter=async(config)=>{
 const path=(config.url??'').split('?')[0];const parts=path.split('/').filter(Boolean).map(decodeURIComponent);const method=config.method??'get';const params=config.params??{};const raw=config.data;
 const body=typeof raw==='string'?JSON.parse(raw):raw??{};const get=method==='get';const put=method==='put';const del=method==='delete';const current=me();
 const page=(items:unknown[])=>{const p=Number(params.page??1);const filtered=items.filter(item=>matches(item,String(params.search??'')));return {items:filtered.slice((p-1)*20,p*20),total:filtered.length,page:p,pageSize:20};};
 const result=(data:unknown)=>{if(!get)emit();return output(config,data);};
 if(path==='/auth/me')return result(current);
 if(path==='/auth/login'||path==='/auth/signup')return result({token:'local-demo-only',user:current});
 if(path==='/post/mentions')return result({postIds:posts.filter(p=>p.content.includes('@Alex')||p.comments.some(c=>c.content.includes('@Alex'))).map(p=>p.id).filter(id=>String(params.ids??'').split(',').includes(id))});
 if(path==='/post'&&get)return result(params.before?[]:sorted(params.space??'REVUE'));
 if(path==='/post'&&method==='post'){
  const form=body instanceof FormData; const images:Image[]=[];
  if(form)for(const file of body.getAll('images'))if(file instanceof Blob){const id=uid();media.set(id,file);images.push({id,url:'',post:0,mimeType:file.type});}
  const date=new Date().toISOString();const value:DemoPost={id:uid(),content:String(form?body.get('content'):body.content),createdAt:date,updatedAt:date,author:current,likes:[],comments:[],reactions:[],images,space:params.space==='LINES'?'LINES':'REVUE'};posts.unshift(value);return result(value);
 }
 if(parts[0]==='post'&&parts[1]==='image'&&get){const value=media.get(parts[2]);return value?result(value):missing(config);}
 if(parts[0]==='post'&&parts.length===2){const p=post(parts[1]);if(!p)return missing(config);if(del){posts=posts.filter(x=>x.id!==p.id);return result({});}if(put){if(typeof body.content==='string')p.content=body.content;return result(p);}return result({...p,_count:{comments:p.comments.length}});}
 if(parts[0]==='comments'){
  if(get)return result(params.before?[]:post(parts[1])?.comments??[]);
  if(method==='post'){const p=post(body.postId);if(!p)return missing(config);const c=newComment(body.content,body.replyToId);p.comments.push(c);return result(c);}
  const c=comment(parts[1]);if(!c)return missing(config);if(del){removeComment(c.id);return result({});}if(put){c.content=String(body.content);return result(c);}
 }
 if(parts[0]==='like'&&parts[1]==='post'){const p=post(parts[2]);if(!p)return missing(config);p.likes=p.likes.filter(x=>x.id!==current.id);if(body.active)p.likes.push(current);return result({});}
 if(parts[0]==='like'&&parts[1]==='reaction'){const target=parts[2]==='post'?post(parts[3]):comment(parts[3]);if(!target)return missing(config);target.reactions=(target.reactions??[]).filter(r=>r.userId!==current.id||r.emoji!==body.emoji);if(body.active)target.reactions.push({userId:current.id,emoji:body.emoji});return result(target.reactions);}
 if(path==='/user/profile'){if(get)return result(users.find(u=>u.id===params.id)??current);if(del)return result({});if(put){for(const key of ['firstName','lastName','birthdate','position','location'] as const)if(typeof body[key]==='string')current[key]=body[key];return result(current);}}
 if(path==='/user'&&get)return result(params.before?[]:users.filter(u=>matches([u.firstName,u.lastName],String(params.search??''))));
 if(parts[0]==='user'&&parts[1]==='avatar'){
  if(get){const value=media.get(parts[2]);return value?result(value):missing(config);}
  if(del){media.delete(current.id);current.avatarMimeType=null;current.avatarUpdatedAt=null;}
  else if(body instanceof FormData){const file=body.get('avatar');if(file instanceof Blob){media.set(current.id,file);current.avatarMimeType=file.type;current.avatarUpdatedAt=new Date().toISOString();}}
  return result(current);
 }
 if(path==='/stories'&&get)return result(params.before?[]:stories.map(count));
 if(path==='/stories/saved'&&get)return result(params.before?[]:stories.filter(s=>s.saved).map(count));
 if(path==='/stories'&&method==='post'&&body instanceof FormData){
  const file=body.get('video');if(!(file instanceof Blob))return missing(config);const id=uid();media.set(id,file);
  const s:Story={id,title:String(body.get('title')),caption:String(body.get('caption')),createdAt:new Date().toISOString(),mimeType:file.type,demoIndex:null,author:current,comments:[],likes:[]};stories.unshift(s);return result(count(s));
 }
 if(parts[0]==='stories'&&parts.length>=3){const s=story(parts[1]);if(!s)return missing(config);switch(parts[2]){
 case 'media': {const value=media.get(s.id);return value?result(value):missing(config);}
 case 'comments':return result(params.before?[]:s.comments);
 case 'comment':{const c:StoryComment={id:uid(),content:body.content,author:current,createdAt:new Date().toISOString()};s.comments.push(c);return result(c);}
 case 'like':s.likes=s.likes.filter(x=>x.userId!==current.id);if(body.active)s.likes.push({userId:current.id});return result({liked:!!body.active});
 case 'saved':s.saved=!!body.active;return result({saved:s.saved});
 }}
 if(path==='/admin/overview')return result({users:users.length,admins:users.filter(u=>u.isAdmin).length,activeUsers:users.filter(u=>u.isActive).length,disabledUsers:users.filter(u=>!u.isActive).length,posts:sorted('REVUE').length,discussions:sorted('LINES').length,stories:stories.length,comments:allComments().length});
 if(path==='/admin/activity'){const days=Array.from({length:14},(_,i)=>{const d=new Date();d.setDate(d.getDate()-13+i);return {date:d.toISOString().slice(0,10),posts:i%5,discussions:(i*3)%7,stories:i%3,comments:(i*7)%21};});return result({timezone:'Europe/Paris',from:days[0].date,to:days[13].date,days});}
 if(path==='/admin/users')return result(page(users));
 if(parts[0]==='admin'&&parts[1]==='users'&&parts[2]){const u=users.find(u=>u.id===parts[2]);if(!u)return missing(config);Object.assign(u,body);log('USER_UPDATE',u.id);return result(u);}
 if(path==='/admin/audit')return result(page(audit));
 if(path==='/admin/content'){
  const kind=params.kind;const list=kind==='stories'?stories.map(s=>({...s,content:s.caption,commentCount:s.comments.length})):kind==='commentaires'?allComments().map(c=>({...c,commentCount:0})):sorted(kind==='lignes'?'LINES':'REVUE').map(p=>({...p,title:p.content.split('\n')[0],commentCount:p.comments.length}));return result(page(list));
 }
 if(parts[0]==='admin'&&parts[1]==='content'&&parts.length===4){
  const kind=parts[2],id=parts[3];const target=kind==='commentaires'?allComments().find(c=>c.id===id):null;const source=target?.source??kind;const parentId=target?.parentId??id;
  if(del){if(kind==='commentaires')removeComment(id);else if(kind==='stories')stories=stories.filter(s=>s.id!==id);else posts=posts.filter(p=>p.id!==id);log('CONTENT_DELETE',id);return result({});}
  const p=source==='stories'?null:post(parentId),s=source==='stories'?story(parentId):null;
  if(!p&&!s)return missing(config);
  return result({kind:source,target,post:p?{...p,_count:{comments:p.comments.length}}:null,story:s?count(s):null});
 }
 return missing(config);
};
