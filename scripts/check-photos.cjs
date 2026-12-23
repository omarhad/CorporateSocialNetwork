const fs=require('fs'),assert=require('node:assert/strict');
const api=process.env.CSN_TEST_API_URL||'http://127.0.0.1:3000';
async function main(){
 const response=await fetch(api+'/auth/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'qa-photo-'+Date.now()+'@demo.invalid',password:crypto.randomUUID(),firstName:'QA',lastName:'Photo'})}); assert.equal(response.status,201);
 const {token}=await response.json(), h={Authorization:'Bearer '+token};
 const bytes=fs.readFileSync(require('node:path').join(__dirname,'../frontend/public/atelier-assets/atelier.jpg'));
 const form=new FormData();form.append('content','QA photo');form.append('images',new Blob([bytes],{type:'image/jpeg'}),'atelier.jpg');form.append('images',new Blob([bytes],{type:'image/jpeg'}),'atelier2.jpg');
 const created=await fetch(api+'/post',{method:'POST',headers:h,body:form});assert.equal(created.status,201,await created.clone().text());const post=await created.json();
 const feed=await (await fetch(api+'/post',{headers:h})).json();const row=feed.find(p=>p.id===post.id);assert.equal(row.images.length,2);assert.equal(row.images[0].mimeType,'image/jpeg');assert.ok(!('media'in row.images[0]));console.log('PASS deux photos dans Revue, métadonnées sans octets');
 const media=await fetch(api+'/post/image/'+row.images[0].id,{headers:h});assert.equal(media.status,200);assert.ok(bytes.equals(Buffer.from(await media.arrayBuffer())));console.log('PASS photo récupérée et identique après actualisation');
 assert.equal((await fetch(api+'/post/image/'+row.images[0].id)).status,401);console.log('PASS image inaccessible sans connexion');
 const bad=new FormData();bad.append('content','QA invalid');bad.append('images',new Blob(['not a photo'],{type:'image/jpeg'}),'fake.jpg');assert.equal((await fetch(api+'/post',{method:'POST',headers:h,body:bad})).status,400);console.log('PASS faux JPEG rejeté');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
