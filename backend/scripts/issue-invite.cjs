/* Operator-only: explicit DB URL, intended email and confirmation mandatory.
   Prints a single-use invitation once; transmit privately, never commit it. */
const dbUrl=process.env.DATABASE_URL;
const [flag,rawEmail,confirm,confirmation]=process.argv.slice(2);
const email=rawEmail?.trim().toLowerCase();
if(!dbUrl||flag!=='--email'||confirm!=='--confirm'||confirmation!==rawEmail||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
 console.error('Usage: set DATABASE_URL explicitly, then node scripts/issue-invite.cjs --email ADDRESS --confirm ADDRESS');
 process.exit(1);
}
const {randomBytes,createHash}=require('node:crypto');
const {PrismaClient}=require('@prisma/client');
const prisma=new PrismaClient({datasources:{db:{url:dbUrl}}});
(async()=>{
 const token=randomBytes(32).toString('base64url'),tokenHash=createHash('sha256').update(token).digest('hex');
 const expiresAt=new Date(Date.now()+24*60*60*1000);
 await prisma.$transaction(async tx=>{
  if(await tx.user.findFirst({where:{email:{equals:email,mode:'insensitive'}},select:{id:true}}))throw Error('An account already exists.');
  // Disable previous pending tokens for the same recipient (not a user account change).
  await tx.signupInvite.updateMany({where:{email,usedAt:null},data:{expiresAt:new Date()}});
  await tx.signupInvite.create({data:{email,tokenHash,expiresAt}});
 });
 console.log('Invitation single use, expires '+expiresAt.toISOString()+': '+token);
})().catch(err=>{console.error(err.message==='An account already exists.'?err.message:'Could not issue invitation. Check explicit DB configuration.');process.exitCode=1;}).finally(()=>prisma.$disconnect());