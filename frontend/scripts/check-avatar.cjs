const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const path=require('path');const fs=require('fs');const crypto=require('crypto');
const origin=process.env.QA_ORIGIN||'http://127.0.0.1:3001';
const api=process.env.QA_API_ORIGIN||'http://127.0.0.1:3000';
const host=url=>new URL(url).hostname;
if(!['127.0.0.1','localhost'].includes(host(origin))||!['127.0.0.1','localhost'].includes(host(api)))throw Error('Local demo only');
const check=(condition,message)=>{if(!condition)throw Error(message);};
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.QA_BROWSER?{executablePath:process.env.QA_BROWSER}:{})});const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});const page=await context.newPage();page.setDefaultTimeout(15000);page.on('response',async response=>{if(response.request().method()==='PUT'&&response.url().endsWith('/user/avatar')){console.log('Avatar upload HTTP',response.status());if(!response.ok())console.log('Avatar upload failure',await response.text());}});let token,id;const email='qa-avatar-'+crypto.randomUUID()+'@demo.invalid',password=crypto.randomBytes(24).toString('base64url');
try{
 await page.goto(origin);await page.getByRole('tab',{name:/Inscription/}).click();await page.getByLabel('Prénom').fill('QA');await page.getByLabel('Nom',{exact:true}).fill('Avatar');await page.getByLabel('Adresse e-mail').fill(email);await page.getByLabel('Mot de passe',{exact:true}).fill(password);await page.getByLabel('Confirmer le mot de passe').fill(password);await page.getByRole('button',{name:'Créer mon compte'}).click();await page.locator('header .member-profile-link').waitFor();
 token=await page.evaluate(()=>localStorage.getItem('token'));const me=await context.request.get(api+'/auth/me',{headers:{Authorization:'Bearer '+token}});check(me.ok(),'Synthetic account profile unavailable');id=(await me.json()).id;console.log('PASS synthetic signup');
 await page.locator('header .member-profile-link').click();await page.getByLabel('Poste').fill('Brouillon UI - ne pas enregistrer');
 const image=process.env.QA_AVATAR_IMAGE||path.resolve(__dirname,'../public/atelier-assets/canal.jpg');check(fs.existsSync(image),'Demo image missing');
 await page.getByLabel('Importer une photo de profil').setInputFiles(image);await page.getByAltText('Aperçu du profil').waitFor();console.log('PASS avatar preview');
 await page.getByRole('button',{name:'Enregistrer la photo'}).click();await page.getByText('Photo de profil enregistrée.').waitFor();console.log('PASS avatar upload notice');await page.locator('header .member-profile-link img').waitFor();await page.locator('.member-summary .memberAvatarImage').waitFor();console.log('PASS header/profile image');
 check(await page.getByLabel('Poste').inputValue()==='Brouillon UI - ne pas enregistrer','Photo save overwrote unsaved profile form');
 const headerSrc=await page.locator('header .member-profile-link img').getAttribute('src');check(headerSrc?.startsWith('blob:')&&headerSrc===await page.locator('.member-summary .memberAvatarImage').getAttribute('src'),'Avatar cache not shared');
 const output=process.env.QA_OUTPUT||path.join(require('os').tmpdir(),'groupomania-avatar-qa');fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'avatar-profile.png')});
 await page.reload();console.log('PASS reload');await page.locator('header .member-profile-link img').waitFor();await page.locator('.member-summary .memberAvatarImage').waitFor();check(await page.getByLabel('Poste').inputValue()==='','Unsaved profile draft was unexpectedly persisted');
 await page.locator('header').getByRole('link',{name:'Annuaire'}).click();await page.getByRole('searchbox').fill('QA Avatar');await page.locator('.directory-list li').filter({hasText:'QA Avatar'}).filter({has:page.getByRole('link',{name:/Mon profil/})}).locator('img').waitFor();console.log('PASS directory image');
 await page.locator('header .member-profile-link').click();await page.getByRole('button',{name:'Supprimer la photo'}).click();await page.getByRole('button',{name:'Confirmer la suppression'}).click();await page.getByText('Photo de profil supprimée.').waitFor();await page.locator('header .member-profile-link img').waitFor({state:'detached'});
 console.log('PASS avatar preview/upload/profile header/cache/draft/reload/directory/removal in synthetic account');
}finally{
 if(id&&token){const response=await context.request.delete(api+'/user/profile?id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+token}});console.log('Synthetic account cleanup HTTP',response.status());if(!response.ok())process.exitCode=1;}
 await context.close();await browser.close();
}})().catch(error=>{console.error(error.message);process.exitCode=1});
