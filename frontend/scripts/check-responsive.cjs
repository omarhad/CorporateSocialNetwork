/* Real-browser responsive acceptance test. Login, non-mutating UI actions and reversible saved-story test.
 * Run against an isolated demo database, never a production instance.
 */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const fs=require('fs');
const path=require('path');
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:3001';
const email=process.env.QA_EMAIL,password=process.env.QA_PASSWORD;
const out=process.env.QA_OUTPUT||path.join(require('os').tmpdir(),'groupomania-ui-'+Date.now());
const viewports=process.env.QA_VIEWPORTS?JSON.parse(process.env.QA_VIEWPORTS):[{width:1440,height:900},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:320,height:640},{width:844,height:390}];
const failures=[],reports=[];
const check=(condition,message)=>{if(!condition)throw new Error(message);};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z5/cAAAAASUVORK5CYII=','base64');
const fmt=(size)=>size.width+'x'+size.height;
const authMenu=['Groupomania, accueil','01Revue','02Lignes','03Stories','Créer','Annuaire','Mon profil','Déconnexion'];
const navButton=(page,name)=>page.locator('header nav').getByRole('button',{name: ({Revue:'01 Revue',Lignes:'02 Lignes',Stories:'03 Stories'})[name],exact:true});
const browserArgs={headless:true,...(process.env.QA_BROWSER?{executablePath:process.env.QA_BROWSER}:{})};
const launchTimeout=15000;
async function main(){
 if(!email||!password)throw new Error('Provide QA_EMAIL and QA_PASSWORD from a local disposable demo account.');
 const parsed=new URL(origin);if(!['127.0.0.1','localhost','::1'].includes(parsed.hostname))throw new Error('This acceptance harness is for local demo only.');
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch(browserArgs);
 try{
 for(const size of viewports){
  const viewport=fmt(size);
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1});
  const page=await context.newPage();page.setDefaultTimeout(launchTimeout);
  const pageErrors=[],writes=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('request',req=>{const url=new URL(req.url());if(url.hostname===parsed.hostname&&!['GET','HEAD','OPTIONS'].includes(req.method())&&!url.pathname.endsWith('/auth/login')&&!(req.method()==='PUT'&&/^\/stories\/[^/]+\/saved$/.test(url.pathname)))writes.push(req.method()+' '+url.pathname);});
  let reference=null;
  async function step(name,action){try{await action();}catch(error){failures.push({viewport,name,reason:error.message});console.log('FAIL',viewport,name,error.message.split('\n')[0]);}}
  async function scan(name,authenticated=true){
   await page.waitForTimeout(280);await page.evaluate(()=>window.scrollTo(0,0));
   const metrics=await page.evaluate(()=>{
    const header=document.querySelector('header.atelier-header'),bar=header?.querySelector('.atelier-bar');
    const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
    const controls=Array.from(bar?.querySelectorAll('button,a')||[]).filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({label:e.classList.contains('feed-compose')?'Créer':e.getAttribute('aria-label')||e.textContent.trim().replace(/\s+/g,''),...rect(e)}));
    const overlap=[];for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i],b=controls[j];const dx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),dy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);if(dx>2&&dy>2)overlap.push(a.label+'/'+b.label);}
    const style=e=>e?getComputedStyle(e):null;const palette={bg:style(header)?.backgroundColor,ink:style(header)?.color,logo:style(header?.querySelector('.brand'))?.color,logoAccent:style(header?.querySelector('.brand svg'))?.color,directoryInk:style(header?.querySelector('.member-directory-link'))?.color,createBg:style(header?.querySelector('.feed-compose'))?.backgroundColor,createInk:style(header?.querySelector('.feed-compose'))?.color,logoDecoration:style(header?.querySelector('.brand'))?.textDecorationLine,directoryDecoration:style(header?.querySelector('.member-directory-link'))?.textDecorationLine};
    const offenders=controls.filter(r=>r.x<0||r.x+r.w>innerWidth+1);
    const reel=document.querySelector('.reel');const videoControls=Array.from(document.querySelectorAll('.videoBar button,.sideActions button,.updown button')).map(e=>({label:e.getAttribute('aria-label'),...rect(e)})).filter(e=>e.w&&e.h);
    return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,bar:bar?rect(bar):null,palette,sticky:header?getComputedStyle(header).position:null,controls,offenders,overlap,reel:reel?rect(reel):null,videoControls};
   });
   const row={viewport,name,metrics};reports.push(row);
   await page.screenshot({path:path.join(out,viewport+'-'+name+'.png'),fullPage:false});
   check(metrics.scrollWidth<=metrics.width+1,'Page déborde horizontalement: '+metrics.scrollWidth);
   check(metrics.sticky==='sticky','Header not sticky');
   if(name==='revue')check((await page.locator('.mast h1').textContent()).replace(/\s+/g,' ')==='# Revue','Revue heading mismatch');
   if(name==='lignes')check((await page.locator('.dispatch h1').textContent()).replace(/\s+/g,' ')==='# Lignes','Lignes heading mismatch');
   if(name==='stories')check((await page.locator('.reel .topVid b').textContent())==='# Stories','Stories heading mismatch');
   check(metrics.offenders.length===0,'Header out of viewport: '+metrics.offenders.map(e=>e.label).join(','));
   check(metrics.overlap.length===0,'Header overlap: '+metrics.overlap.join(','));
   if(authenticated){
    check(metrics.palette.logoDecoration==='none'&&metrics.palette.directoryDecoration==='none','Unexpected default link decoration');
    const approved=name==='lignes'?{bg:'rgb(18, 19, 24)',ink:'rgb(246, 247, 249)',accent:'rgb(198, 249, 116)'}:name==='stories'?{bg:'rgb(14, 14, 16)',ink:'rgb(247, 247, 247)',accent:'rgb(255, 118, 84)'}:{bg:'rgb(251, 249, 242)',ink:'rgb(34, 30, 26)',accent:'rgb(198, 57, 27)'};
    check(metrics.palette.bg===approved.bg&&metrics.palette.ink===approved.ink&&metrics.palette.logo===approved.ink&&metrics.palette.logoAccent===approved.accent&&metrics.palette.createBg===approved.ink&&metrics.palette.createInk===approved.bg,'Header mode palette differs: '+JSON.stringify(metrics.palette));
    check([approved.ink,approved.accent].includes(metrics.palette.directoryInk),'Unexpected link color');
    const expected=metrics.controls.some(x=>x.label==='Administration')?[...authMenu.slice(0,6),'Administration',...authMenu.slice(6)]:authMenu;
    check(JSON.stringify(metrics.controls.map(x=>x.label))===JSON.stringify(expected),'Header controls differ');
    if(reference){for(let i=0;i<reference.length;i++){const a=reference[i],b=metrics.controls[i];check(Math.abs(a.x-b.x)<=1&&Math.abs(a.y-b.y)<=1&&Math.abs(a.w-b.w)<=1&&Math.abs(a.h-b.h)<=1,'Header geometry moved for '+a.label+' from '+JSON.stringify(a)+' to '+JSON.stringify(b));}}
    else reference=metrics.controls;
   }
   if(metrics.scrollHeight>metrics.height+30){
    const scrolled=await page.evaluate(()=>{window.scrollTo(0,Math.min(190,document.documentElement.scrollHeight-innerHeight));return {scroll:scrollY,y:document.querySelector('header.atelier-header').getBoundingClientRect().top};});
    check(scrolled.scroll>0&&Math.abs(scrolled.y)<=1,'Sticky header moved during page scroll: '+JSON.stringify(scrolled));row.scrolled=scrolled;
    await page.evaluate(()=>window.scrollTo(0,0));
   }else row.scrolled='not scrollable (viewport fits content)';
   console.log('PASS',viewport,name,'header/layout/sticky');
  }
  async function show(name){await navButton(page,name).click();await page.waitForTimeout(140);if(name==='Revue')await page.locator('.newsbar').waitFor();if(name==='Lignes')await page.locator('.junction').waitFor();if(name==='Stories')await page.locator('.reelStage').waitFor();}
  try{
   await page.goto(origin);await page.getByRole('tab',{name:/Connexion/}).waitFor();
   await step('login',()=>scan('login',false));
   await page.getByRole('tab',{name:/Inscription/}).click();
   await step('signup',async()=>{
    await scan('signup',false);
    await page.getByLabel('Prénom').fill('QA');await page.getByLabel('Nom',{exact:true}).fill('Non soumis');
    await page.getByLabel('Adresse e-mail').fill('not-submitted@example.invalid');
    await page.getByLabel('Mot de passe',{exact:true}).fill('test-password-123');
    await page.getByLabel('Confirmer le mot de passe').fill('different-password');
    await page.getByRole('button',{name:'Créer mon compte'}).click();await page.getByRole('alert').filter({hasText:'ne correspondent pas'}).waitFor();
   });
   await page.getByRole('tab',{name:/Connexion/}).click();await page.getByLabel('Adresse e-mail').fill(email);await page.getByLabel('Mot de passe',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Se connecter'}).click();await navButton(page,'Revue').waitFor();
   await page.locator('article').first().waitFor({timeout:launchTimeout});
   await step('revue',async()=>{
    await scan('revue');
    const photo=page.locator('.leadColumn .zoomPhoto,.leadColumn .openImg').first();if(await photo.count()){await photo.click();const viewer=page.getByRole('dialog',{name:'Visionneuse de photos'});await viewer.waitFor();const next=viewer.getByRole('button',{name:'Photo suivante'});if(await next.count()){await next.click();await viewer.getByRole('button',{name:'Photo précédente'}).click();}await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});}
    await page.locator('.leadColumn .singleComments').waitFor();await page.locator('.leadColumn').getByLabel('Ta réponse').waitFor();const leadThread=page.locator('.leadColumn .openThread');check(await leadThread.getAttribute('aria-expanded')==='true','Lead not expanded');await page.waitForFunction(()=>{const arrow=document.querySelector('.leadColumn .threadArrow');const t=arrow&&getComputedStyle(arrow).transform;return !!t&&t!=='none'&&new DOMMatrix(t).b>.99;});
    await page.getByRole('button',{name:/Mentions/}).click();await page.getByRole('button',{name:/Tous/}).click();
    await page.getByRole('button',{name:'Annonce',exact:true}).click();
    await page.getByLabel('Sujet').fill('Brouillon UI uniquement');
    await page.locator('input[type=file]').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:png});
    await page.getByAltText('Aperçu 1').waitFor();
    await page.getByRole('button',{name:'Retirer la photo 1'}).click();
    await page.getByRole('button',{name:'Fermer la publication'}).click();
    await leadThread.click();check(await leadThread.getAttribute('aria-expanded')==='false'&&await leadThread.locator('svg path').getAttribute('d')==='M4 12h16m-7-7 7 7-7 7','Lead did not collapse');await page.waitForFunction(()=>{const block=document.querySelector('.leadColumn .commentsDisclosure');return block?.hasAttribute('inert')&&block.getBoundingClientRect().height<=1;});
    await leadThread.click();check(await leadThread.getAttribute('aria-expanded')==='true','Lead did not reopen');await page.locator('.leadColumn').getByLabel('Ta réponse').waitFor();
    check(await page.locator('dialog[open]').count()===0,'Lead opens an unnecessary modal');
    const other=page.locator('.secondary article .openThread').first();if(await other.count()){check(await other.getAttribute('aria-expanded')==='false'&&await other.locator('svg path').getAttribute('d')==='M4 12h16m-7-7 7 7-7 7','Closed arrow incorrect');await other.click();const dialog=page.locator('dialog[open]');await dialog.getByLabel('Ta réponse').waitFor();check(await other.getAttribute('aria-expanded')==='true','Open secondary arrow incorrect');await page.waitForFunction(()=>{const a=document.querySelector('.secondary .openThread[aria-expanded=true] .threadArrow');const t=a&&getComputedStyle(a).transform;return !!t&&t!=='none'&&new DOMMatrix(t).b>.99;});const zoom=dialog.locator('.zoomPhoto').first();if(await zoom.count()){await zoom.click();const viewer=page.getByRole('dialog',{name:'Visionneuse de photos'});await viewer.waitFor();await page.keyboard.press('Escape');await viewer.waitFor({state:'hidden'});check(await dialog.count()===1,'Photo viewer closed the underlying comments dialog');}await dialog.getByRole('button',{name:'Fermer',exact:true}).click();await dialog.waitFor({state:'hidden'});check(await other.getAttribute('aria-expanded')==='false','Closed secondary not reset');}
   });
   await show('Lignes');
   await step('lignes',async()=>{
    await page.locator('.legendRail button').first().waitFor();
    await scan('lignes');
    const first=page.locator('.legendRail button').first();
    await first.click();check(await first.getAttribute('aria-pressed')==='false','Independent toggle failed');
    await first.click();check(await first.getAttribute('aria-pressed')==='true','Toggle restoration failed');
    await page.getByRole('button',{name:/Masquer les trac/}).click();check(await page.locator('.wireViewport').count()===0,'Traces not hidden');
    await page.getByRole('button',{name:/Afficher les trac/}).click();await page.locator('.wireViewport').waitFor();
    const wire=page.locator('.wireViewport');const gap=await wire.evaluate(e=>e.scrollWidth-e.clientWidth);
    if(gap>0){
     await page.evaluate(()=>{const w=document.querySelector('.weave');w.scrollTop=0;window.scrollTo(0,0);});
     const box=await wire.boundingBox(),weaveBox=await page.locator('.weave').boundingBox();
     if(box&&weaveBox){const y=Math.max(box.y,weaveBox.y)+12;await page.mouse.move(box.x+box.width-10,y);await page.mouse.down();await page.mouse.move(box.x+8,y,{steps:10});await page.mouse.up();check(await wire.evaluate(e=>e.scrollLeft)>0,'Horizontal wire drag failed');}
    }
    await page.locator('.weave button.event .info').first().click();check(await page.locator('.weave button.event').first().getAttribute('aria-current')==='true','Discussion selection failed');
   });
   await show('Stories');
   await step('stories',async()=>{
    await page.locator('.reel .topVid').waitFor();await scan('stories');
    const next=page.getByRole('button',{name:'Clip suivant'});const counter=page.locator('.reel .topVid span');const initial=await counter.textContent();await next.click();await page.waitForFunction(old=>document.querySelector('.reel .topVid span')?.textContent!==old,initial);
    await page.getByRole('button',{name:'Commentaires',exact:true}).click();await page.getByLabel('Commenter la story').waitFor();await page.getByRole('button',{name:'Fermer les commentaires'}).click();
    const save=page.getByRole('button',{name:'Garder',exact:true});const wasSaved=await save.getAttribute('aria-pressed')==='true';if(!wasSaved){await save.click();await page.waitForFunction(()=>document.querySelector('button[aria-label=Garder]')?.getAttribute('aria-pressed')==='true');}
    await page.locator('.topVid button').click();check((await page.locator('.topVid button').textContent()).includes('Toutes'),'Saved filter not active');
    await page.locator('.topVid button').click();await save.waitFor();if(!wasSaved){await save.click();await page.waitForFunction(()=>document.querySelector('button[aria-label=Garder]')?.getAttribute('aria-pressed')==='false');}
    await page.getByRole('button',{name:'Lecture ou pause'}).click();
   });
   await page.locator('header').getByRole('link',{name:'Mon profil'}).click();await page.getByLabel('Poste').waitFor();
   await step('profile',async()=>{await scan('profile');await page.getByLabel('Poste').fill('Brouillon UI uniquement');});
   await page.locator('header').getByRole('link',{name:'Annuaire'}).click();await page.getByRole('searchbox').waitFor();
   await step('annuaire',async()=>{await page.locator('.directory-list li').first().waitFor();await scan('annuaire');await page.getByRole('searchbox').fill('zzqa-aucun-membre');await page.getByText('Aucun membre ne correspond à la recherche.').waitFor();});
   await step('return-from-directory',async()=>{await show('Lignes');check(await navButton(page,'Lignes').getAttribute('aria-pressed')==='true','Shared member page navigation failed');});
   await step('resize-without-reload',async()=>{await show('Stories');await page.setViewportSize(size.width===390?{width:844,height:390}:{width:390,height:844});await page.waitForTimeout(100);const r=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,header:getComputedStyle(document.querySelector('.atelier-header')).position}));check(r.scroll<=r.w+1&&r.header==='sticky','Resize causes overflow or loses sticky header');await page.setViewportSize(size);});
   if(size.width===390)await step('reduced-motion',async()=>{await show('Revue');await page.emulateMedia({reducedMotion:'reduce'});const disclosure=page.locator('.leadColumn .commentsDisclosure');check((await disclosure.evaluate(el=>getComputedStyle(el).transitionDuration)).split(',').every(v=>parseFloat(v)===0),'Reduced motion still animates disclosure');const toggle=page.locator('.leadColumn .openThread');await toggle.click();await toggle.click();await page.emulateMedia({reducedMotion:'no-preference'});});
   await step('logout',async()=>{await page.locator('header').getByRole('button',{name:'Déconnexion'}).click();await page.getByRole('tab',{name:/Connexion/}).waitFor();});
  }catch(error){failures.push({viewport,name:'entry',reason:error.message.split('\n')[0]});console.log('FAIL',viewport,'entry',error.message.split('\n')[0]);}
  if(pageErrors.length)failures.push({viewport,name:'page errors',reason:pageErrors.join('; ')});
  if(writes.length)failures.push({viewport,name:'unintended mutation',reason:writes.join('; ')});
  await context.close();
 }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({origin,reports,failures},null,2));
 console.log(JSON.stringify({reports:reports.length,failures,out},null,2));if(failures.length)process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exit(1)});
