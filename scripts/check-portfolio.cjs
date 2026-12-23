const fs=require('fs'),assert=require('node:assert/strict');
const api=process.env.CSN_TEST_API_URL||'http://127.0.0.1:3000';
const password='QA-'+crypto.randomUUID();
const tag=Date.now();
const check=(condition,label)=>{assert.ok(condition,label);console.log('PASS '+label);};
async function call(path,token,method='GET',body){
 const headers={...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined||body instanceof FormData?{}:{'Content-Type':'application/json'})};
 const response=await fetch(api+path,{method,headers,body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)});
 let json=null;if(response.headers.get('content-type')?.includes('json'))json=await response.json();
 return {status:response.status,json,response};
}
async function account(name){const email='qa-'+name+'-'+tag+'@demo.invalid';const signup=await call('/auth/signup',null,'POST',{email,password,firstName:'QA',lastName:name});check(signup.status===201,'inscription '+name);const login=await call('/auth/login',null,'POST',{email,password});check(login.status===201&&!!login.json.token,'connexion '+name);return login.json.token;}
async function main(){
 const a=await account('A'),b=await account('B');
 check((await call('/auth/me',a)).json.firstName==='QA','session restaurée par /auth/me');
 check((await call('/stories',null)).status===401,'stories protégées sans authentification');
 check((await call('/post/events',null)).status===401,'flux SSE protégé sans authentification');
 const p=await call('/post',a,'POST',{content:'QA Revue '+tag});check(p.status===201,'A publie dans Revue');
 const c=await call('/comments',b,'POST',{postId:p.json.id,content:'Réponse B'});check(c.status===201,'B répond à A');
 check((await call('/post?space=REVUE',a)).json.find(x=>x.id===p.json.id).comments.some(x=>x.id===c.json.id),'A retrouve la réponse après actualisation');
 check((await call('/post/'+p.json.id,b,'PUT',{content:'Tentative interdite'})).status===403,'B ne peut pas modifier le message de A');
 const line=await call('/post?space=LINES',a,'POST',{content:'QA Lignes '+tag});check(line.status===201,'A crée discussion Lignes');
 const forum=(await call('/post',a)).json;check(!forum.some(x=>x.id===line.json.id),'Lignes reste distinct de Revue');
 const ctrl=new AbortController();let reader;
 try{
  const response=await fetch(api+'/post/events',{headers:{Authorization:'Bearer '+a},signal:ctrl.signal});check(response.ok&&response.headers.get('content-type').includes('text/event-stream'),'connexion SSE authentifiée');
  reader=response.body.getReader();
  let buffer='';
  async function next(predicate){const deadline=Date.now()+6500;while(Date.now()<deadline){const result=await Promise.race([reader.read(),new Promise((_,reject)=>setTimeout(()=>reject(Error('SSE timeout')),6500))]);if(result.done)throw Error('SSE terminé');buffer+=Buffer.from(result.value).toString();buffer=buffer.replace(/\r\n/g,'\n');let stop;while((stop=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,stop);buffer=buffer.slice(stop+2);const text=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');if(text&&predicate(JSON.parse(text)))return true;}}throw Error('Snapshot absent');}
  check(await next(data=>data.some(x=>x.id===line.json.id)),'snapshot Lignes reçu');
  const reply=await call('/comments',b,'POST',{postId:line.json.id,content:'Réponse live '+tag});
  check(await next(data=>data.some(x=>x.id===line.json.id&&x.comments.some(c=>c.id===reply.json.id))),'nouveau message reçu en direct');
  check(!(await call('/post',a)).json.some(x=>x.id===line.json.id),'réponse Lignes ne modifie pas Revue');
 }finally{ctrl.abort();try{await reader?.cancel()}catch{}}
 const current=await call('/post?space=LINES',a);check(current.json.some(x=>x.id===line.json.id&&x.comments.length>0),'reconnexion retrouve le message');
 const stories=(await call('/stories',a)).json;check(stories.length>=3,'3 stories de démonstration persistées');
 const comment=await call('/stories/'+stories[0].id+'/comment',b,'POST',{content:'QA commentaire '+tag});check(comment.status===201,'commentaire vidéo ajouté');
 const like=await call('/stories/'+stories[0].id+'/like',b,'POST');check(like.status===201&&like.json.liked,'réaction vidéo');
 check((await call('/stories',a)).json.find(x=>x.id===stories[0].id).comments.some(c=>c.id===comment.json.id),'commentaire Story retrouvé après actualisation');
 const video=process.argv[2];if(video&&fs.existsSync(video)){
  const bytes=fs.readFileSync(video);const data=new FormData();data.append('title','QA Vidéo');data.append('caption','Exemple CC0 de MDN');data.append('video',new Blob([bytes],{type:'video/mp4'}),'flower.mp4');
  const upload=await call('/stories',a,'POST',data);check(upload.status===201&&upload.json.mimeType==='video/mp4','publication vidéo MP4');
  const media=await call('/stories/'+upload.json.id+'/media',b);const retrieved=Buffer.from(await media.response.arrayBuffer());check(media.status===200&&bytes.equals(retrieved),'vidéo téléchargée identique');
  check((await call('/stories/'+upload.json.id+'/media',null)).status===401,'média interdit sans session');
 }else console.log('NON TESTE video réelle (fichier non disponible)');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
