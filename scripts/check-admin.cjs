/* Admin real-browser acceptance. A disposable local PostgreSQL database is mandatory.
 * Backend must use csn_admin_review on localhost:55434; frontend is local dev.
 * Fixtures are synthetic, no real account or data. No credentials printed.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const crypto=require('node:crypto');
const {PrismaClient}=require('../backend/node_modules/@prisma/client');
const bcrypt=require('../backend/node_modules/bcrypt');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const dbUrl=new URL(process.env.DATABASE_URL||'postgresql://invalid@127.0.0.1:1/invalid');
if(dbUrl.hostname!=='127.0.0.1'||dbUrl.port!=='55434'||dbUrl.pathname!=='/csn_admin_review')throw Error('Use isolated admin QA DB only.');
const api=process.env.QA_ADMIN_API||'http://127.0.0.1:13000';
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:3001';
const devApi=process.env.QA_DEV_API||'http://127.0.0.1:3000';
for(const value of [api,origin,devApi])if(new URL(value).hostname!=='127.0.0.1')throw Error('Local QA origins only');
const db=new PrismaClient();
const tag=crypto.randomBytes(6).toString('hex'),password='Qa-'+crypto.randomUUID();
const out=process.env.QA_OUTPUT||path.join(require('os').tmpdir(),'groupomania-admin-'+tag);
const metrics=[]; let checks=0;
function check(value,label){assert.ok(value,label);checks++;console.log('PASS '+label);}
async function call(route,token,method='GET',body){const response=await fetch(api+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:response.status,json:await response.json().catch(()=>null)};}
async function login(email){const r=await call('/auth/login',null,'POST',{email,password});check(r.status===201&&r.json.token,'login '+email.split('@')[0]);return r.json.token;}
async function fixture(label,hash,isAdmin=false){return db.user.create({data:{email:label+'-'+tag+'@demo.invalid',firstName:'QA',lastName:label,password:hash,isAdmin}});}
async function main(){
 const hash=await bcrypt.hash(password,10);
 const admin=await fixture('admin',hash,true),target=await fixture('target',hash),member=await fixture('member',hash);
 await db.user.createMany({data:Array.from({length:25},(_,i)=>({email:'pagination-'+tag+'-'+i+'@demo.invalid',firstName:'QA pagination',lastName:String(i).padStart(2,'0'),password:hash}))});
 const post=await db.post.create({data:{content:'QA admin Revue '+tag+'\nContenu de la recette',authorId:target.id,space:'REVUE'}});
 const line=await db.post.create({data:{content:'QA admin Lignes '+tag,authorId:target.id,space:'LINES'}});
 const comment=await db.comment.create({data:{authorId:member.id,postId:post.id,content:'QA admin comment '+tag}});
 const story=await db.story.create({data:{authorId:target.id,title:'QA admin Stories '+tag,caption:'Clip synthétique',demoIndex:0}});
 const storyComment=await db.storyComment.create({data:{storyId:story.id,authorId:member.id,content:'QA admin story comment '+tag}});
 const a=await login(admin.email),b=await login(member.email),t=await login(target.email);
 check((await call('/admin/overview',null)).status===401,'anonyme refusé');
 check((await call('/admin/overview',b)).status===403,'membre refusé');
 check((await call('/admin/users/'+target.id,b,'PATCH',{isAdmin:true})).status===403,'membre ne peut promouvoir');
 check((await call('/admin/activity',null)).status===401&&(await call('/admin/activity',b)).status===403,'activité protégée');
 const activity=await call('/admin/activity',a);check(activity.status===200&&activity.json.timezone==='Europe/Paris'&&activity.json.days.length===14,'activité réelle : 14 jours');
 const today=activity.json.days[13];check(today.posts>=1&&today.discussions>=1&&today.stories>=1&&today.comments>=2,'agrégation créations Revue, Lignes, Stories et commentaires');
 const totals=await call('/admin/overview',a);check(totals.status===200&&totals.json.users>=28&&totals.json.posts>=1&&totals.json.stories>=1,'compteurs réels');
 const found=await call('/admin/users?search='+encodeURIComponent(target.email),a);check(found.status===200&&found.json.items.length===1&&found.json.items[0].id===target.id&&!('password' in found.json.items[0])&&!('sessionVersion' in found.json.items[0]),'recherche minimale sans secrets');
 const p1=await call('/admin/users?search=pagination-'+tag+'&page=1',a),p2=await call('/admin/users?search=pagination-'+tag+'&page=2',a);
 check(p1.json.total===25&&p2.json.items.length>0&&p1.json.items.every(i=>!p2.json.items.some(j=>j.id===i.id)),'pagination stable');
 check((await call('/admin/users?search=x&page=0',a)).status===400,'pagination invalide refusée');
 check((await call('/admin/users/'+admin.id,a,'PATCH',{isAdmin:false})).status>=400,'auto-rétrogradation refusée');
 check((await call('/admin/users/'+admin.id,a,'PATCH',{isActive:false})).status>=400,'auto-suspension refusée');
 check((await call('/admin/users/'+target.id,a,'PATCH',{isAdmin:'true'})).status===400,'type invalide refusé');
 check((await call('/admin/users/'+target.id,a,'PATCH',{password:'not allowed'})).status===400,'champ secret refusé');
 check((await call('/admin/users/'+target.id,a,'PATCH',{isAdmin:true})).status===200,'promotion');
 check((await call('/admin/overview',t)).status===200,'promotion effective pour JWT existant');
 check((await call('/admin/users/'+target.id,a,'PATCH',{isAdmin:false})).status===200,'rétrogradation');
 check((await call('/admin/overview',t)).status===403,'rétrogradation effective pour JWT existant');
 const controller=new AbortController();const live=await fetch(api+'/post/events',{headers:{Authorization:'Bearer '+t},signal:controller.signal});check(live.ok,'flux SSE avant suspension');const reader=live.body.getReader();await reader.read();check((await call('/admin/users/'+target.id,a,'PATCH',{isActive:false})).status===200,'suspension');const closed=await Promise.race([(async()=>{while(true){const r=await reader.read();if(r.done)return true;}})(),new Promise(resolve=>setTimeout(()=>resolve(false),4000))]);controller.abort();check(closed,'flux SSE existant fermé à la suspension');
 check((await call('/auth/me',t)).status===401,'session existante bloquée');
 check((await call('/auth/login',null,'POST',{email:target.email,password})).status===401,'connexion suspendue refusée');
 check((await call('/admin/users/'+target.id,a,'PATCH',{isActive:true})).status===200,'réactivation');
 check((await call('/auth/me',t)).status===401,'ancienne session reste révoquée');
 await login(target.email);
 for(const [kind,id] of [['revue',post.id],['lignes',line.id],['stories',story.id]]){const r=await call('/admin/content?kind='+kind+'&search='+tag,a);check(r.status===200&&r.json.items.some(i=>i.id===id),'liste '+kind);}
 const comments=await call('/admin/content?kind=commentaires&search='+tag,a);check(comments.status===200&&comments.json.items.length===2,'commentaires individuels des deux types');
 const c=comments.json.items.find(i=>i.id===comment.id||i.id.endsWith(comment.id));const sc=comments.json.items.find(i=>i.id===storyComment.id||i.id.endsWith(storyComment.id));check(!!c&&!!sc,'identifiants de commentaires distincts');
 check((await call('/admin/content/commentaires/'+encodeURIComponent(c.id),b,'DELETE')).status===403,'modération membre refusée');
 check((await call('/admin/content/commentaires/'+encodeURIComponent(c.id),a,'DELETE')).status<300,'modération commentaire Revue');
 check(!!await db.post.findUnique({where:{id:post.id}})&&!await db.comment.findUnique({where:{id:comment.id}}),'article conservé après suppression commentaire');
 check((await call('/admin/content/commentaires/'+encodeURIComponent(sc.id),a,'DELETE')).status<300,'modération commentaire Story');
 check(!!await db.story.findUnique({where:{id:story.id}})&&!await db.storyComment.findUnique({where:{id:storyComment.id}}),'vidéo conservée après suppression commentaire');
 const history=await call('/admin/audit?page=1',a);check(history.status===200&&history.json.total>=6,'journal des six mutations');
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.QA_BROWSER?{executablePath:process.env.QA_BROWSER}:{})});
 async function context(viewport,token){const ctx=await browser.newContext({viewport});await ctx.route(devApi+'/**',route=>route.continue({url:route.request().url().replace(devApi,api)}));await ctx.addInitScript(token=>localStorage.setItem('token',token),token);return ctx;}
 try{
 const ordinary=await context({width:390,height:844},b);const op=await ordinary.newPage();await op.goto(origin+'/admin');await op.waitForURL(origin+'/');check(await op.getByRole('link',{name:'Administration',exact:true}).count()===0,'membre redirigé et menu admin masqué');await ordinary.close();
 const sizes=process.env.QA_VIEWPORTS?JSON.parse(process.env.QA_VIEWPORTS):[{width:1440,height:900},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:320,height:640},{width:844,height:390}];
 for(const size of sizes){
  const ctx=await context(size,a),page=await ctx.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/admin');await page.locator('.admin-overview').waitFor();
  let reference=null; const scan=async(name)=>{await page.waitForTimeout(280);const result=await page.evaluate(()=>{const header=document.querySelector('header.atelier-header');const controls=[...header.querySelectorAll('button,a')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}});let overlap=false;for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){let a=controls[i],b=controls[j];if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>2)overlap=true;}return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overlap,offscreen:controls.some(r=>r.x<0||r.x+r.w>innerWidth+1),header:getComputedStyle(header).position,background:getComputedStyle(header).backgroundColor,controls};});check(result.scrollWidth<=result.width+1&&!result.overlap&&!result.offscreen&&result.header==='sticky'&&result.background==='rgb(251, 249, 242)',size.width+'x'+size.height+' '+name+' responsive '+JSON.stringify(result));if(reference){check(result.controls.every((r,i)=>Math.abs(r.x-reference[i].x)<=1&&Math.abs(r.y-reference[i].y)<=1&&Math.abs(r.w-reference[i].w)<=1&&Math.abs(r.h-reference[i].h)<=1),size.width+" header stable "+name);}else reference=result.controls; if(name!=="confirm"){const sticky=await page.evaluate(()=>{window.scrollTo(0,Math.min(180,document.documentElement.scrollHeight-innerHeight));return {y:document.querySelector("header.atelier-header").getBoundingClientRect().top,scroll:scrollY};});check(Math.abs(sticky.y)<=1,size.width+" sticky réel "+name); await page.evaluate(()=>window.scrollTo(0,0));} metrics.push({size,name,result});await page.screenshot({path:path.join(out,size.width+'x'+size.height+'-'+name+'.png')});};
  await page.locator('.activity-figure').waitFor();
  check(await page.locator('.activity-day').count()===14,size.width+' graphique : 14 colonnes');
  const chartBounds=await page.locator('.activity-card').evaluate(el=>({width:el.getBoundingClientRect().width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,scrollPage:document.documentElement.scrollWidth,viewport:innerWidth}));
  check(chartBounds.scrollWidth<=chartBounds.clientWidth+1&&chartBounds.scrollPage<=chartBounds.viewport+1,size.width+' graphique sans débordement');
  await page.getByLabel('Choisir le jour',{exact:true}).selectOption(activity.json.from);check((await page.locator('.activity-day[aria-pressed=true]').count())===1,size.width+' sélection date');
  await scan('overview');
  await page.getByRole('button',{name:'Membres',exact:true}).click();await page.locator('.admin-list li').first().waitFor();await scan('members');
  await page.getByLabel('Rechercher un membre').fill(target.email);await page.getByRole('button',{name:'Rechercher',exact:true}).click();const row=page.locator('.admin-list li').filter({hasText:target.email});await row.waitFor();await row.getByRole('button',{name:'Suspendre',exact:true}).click();await page.getByRole('dialog').waitFor();await scan('confirm');await page.getByRole('button',{name:'Annuler',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  check((await db.user.findUnique({where:{id:target.id}})).isActive,'annulation sans mutation '+size.width);
  await page.getByRole('button',{name:'Modération',exact:true}).click();await page.locator('.admin-list li').first().waitFor();await scan('moderation');
  await page.getByRole('button',{name:'Journal',exact:true}).click();await page.locator('.admin-list li').first().waitFor();await scan('audit');check(errors.length===0,'aucune erreur navigateur '+size.width);
  await ctx.close();
 }
 // Mutations through actual browser click path on the disposable database.
 const ctx=await context({width:1280,height:900},a),page=await ctx.newPage();await page.goto(origin+'/admin');await page.locator('.admin-overview').waitFor();await page.getByRole('button',{name:'Membres',exact:true}).click();await page.getByLabel('Rechercher un membre').fill(target.email);await page.getByRole('button',{name:'Rechercher',exact:true}).click();const row=page.locator('.admin-list li').filter({hasText:target.email});await row.waitFor();
 for(const labels of [['Suspendre','Réactiver'],['Réactiver','Suspendre'],['Promouvoir admin','Retirer admin'],['Retirer admin','Promouvoir admin']]){await row.getByRole('button',{name:labels[0],exact:true}).click();await page.getByRole('button',{name:'Confirmer',exact:true}).click();await row.getByRole('button',{name:labels[1],exact:true}).waitFor();check(true,'clic confirmé '+labels[0]);}
 await page.getByRole('button',{name:'Modération',exact:true}).click();await page.getByLabel('Rechercher un contenu').fill(tag);await page.getByRole('button',{name:'Rechercher',exact:true}).click();const postRow=page.locator('.admin-list li').filter({hasText:'QA admin Revue '+tag});await postRow.waitFor();await postRow.getByRole('button',{name:'Prévisualiser',exact:true}).click();await page.getByRole('dialog',{name:/QA admin Revue/}).waitFor();await page.getByRole('button',{name:'Supprimer',exact:true}).click();await page.getByRole('button',{name:'Confirmer',exact:true}).click();await postRow.waitFor({state:'hidden'});check(!await db.post.findUnique({where:{id:post.id}}),'clic de modération persisté');
 await page.getByRole('button',{name:'Journal',exact:true}).click();await page.locator('.admin-list li').first().waitFor();await page.screenshot({path:path.join(out,'audit-after-mutations.png')});
 const result=await call('/admin/audit?page=1',a);check(result.json.total>=11,'journal après clics');
 await ctx.close();
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({checks,metrics},null,2));console.log('ADMIN QA checks='+checks+' screenshots='+out);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
