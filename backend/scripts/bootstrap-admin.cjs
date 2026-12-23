/* One-time, local operator command. Explicit DATABASE_URL and exact target are mandatory.
 * node scripts/bootstrap-admin.cjs --id USER_ID --confirm USER_ID
 * OR --email ACCOUNT_EMAIL --confirm ACCOUNT_EMAIL
 * Never use a default/implicit database or alter an existing administrator installation.
 */
const dbUrl=process.env.DATABASE_URL;
if(!dbUrl){console.error('Set DATABASE_URL explicitly for the intended database.');process.exit(1);}
const args=process.argv.slice(2);
const selector=args[0],value=args[1];
if(args.length!==4||!['--id','--email'].includes(selector)||!value||args[2]!=='--confirm'||args[3]!==value){
  console.error('Usage: bootstrap-admin.cjs --id USER_ID --confirm USER_ID (or --email ACCOUNT_EMAIL --confirm ACCOUNT_EMAIL)');process.exit(1);
}
const {PrismaClient,Prisma}=require('@prisma/client');
const prisma=new PrismaClient({datasources:{db:{url:dbUrl}}});
class BootstrapError extends Error {}
async function main(){
  await prisma.$transaction(async tx=>{
    if(await tx.user.count({where:{isAdmin:true}}))throw new BootstrapError('Un administrateur existe déjà ; utilisez la console d’administration.');
    const where=selector==='--id'?{id:value}:{email:value};
    const user=await tx.user.findUnique({where,select:{id:true,isActive:true,isAdmin:true}});
    if(!user?.isActive)throw new BootstrapError('Compte actif introuvable.');
    await tx.user.update({where:{id:user.id},data:{isAdmin:true},select:{id:true}});
    await tx.adminAudit.create({data:{actorId:user.id,targetId:user.id,action:'BOOTSTRAP_ADMIN',detail:'Initialisation explicite du premier administrateur par opérateur local.'}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  console.log('Premier administrateur initialisé. Utilisez ensuite la console d’administration.');
}
main().catch(error=>{console.error(error instanceof BootstrapError ? error.message : 'Initialisation refusée ; vérifier la configuration et l’état de la base.');process.exitCode=1;}).finally(()=>prisma.$disconnect());
