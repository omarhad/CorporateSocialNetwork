const { PrismaClient }=require('@prisma/client');
const bcrypt=require('bcrypt');
const db=new PrismaClient();
const people=[['lina','Lina','Martin'],['sam','Sam','Benali'],['jo','Jo','Rivière'],['omar','Omar','Démo'],['lou','Lou','Simon'],['noe','Noé','Tran']];
const topics=[
 ['forme','Le bleu de la série « Forme »','La presse est réparée et le bleu est validé. On tire 30 affiches à 14 h. Rendez-vous à l’atelier avec les cadres et le papier crème.',0,'/atelier-assets/atelier.jpg',699],
 ['vinyle','Un disque pour vendredi ?','Vendredi à 17 h, écoute collective en salle bleue. Chacun apporte un vinyle.',1,'/atelier-assets/canal.jpg',531],
 ['portrait','Les portraits du collectif','Je passe demain matin à l’atelier avec mon appareil pour le mur du hall. Le thème retenu : les gestes du métier.',2,'/atelier-assets/canal.jpg',581],
 ['catalogue','Le papier du catalogue','Les deux maquettes sont sur la grande table. Vous avez jusqu’à jeudi pour choisir la couverture verte ou bleue.',4,'/atelier-assets/canal.jpg',503],
 ['cafe','Petit-déjeuner dans la cour','Le soleil est de retour. Café dans la cour avant la réunion ?',5,'/atelier-assets/canal.jpg',490]
];
const chats=[
 [[0,490,'Premier essai sur papier crème. On garde le bleu ou on tente le rouge ?'],[2,520,'Je vote pour le bleu.'],[0,555,'La presse est réparée !'],[4,587,'J’ai gardé le papier crème de côté.'],[0,632,'Je lance 30 exemplaires à 14 h.'],[2,699,'@Omar Est-ce que tu peux apporter les cadres à l’atelier avant 14 h ?']],
 [[1,531,'Vendredi, on écoute un disque au studio.'],[3,536,'Je peux ramener la platine.'],[5,574,'J’ai trouvé un pressage de Stereolab hier soir.'],[1,661,'On se retrouve à 17 h dans la salle bleue.'],[5,691,'Je prends les enceintes.']],
 [[2,581,'Je prépare le mur du hall. Des portraits posés ou sur le vif ?'],[0,596,'Sur le vif !'],[4,638,'On garde les machines en arrière-plan ?'],[2,673,'Oui, j’aimerais montrer un peu de l’atelier aussi.']],
 [[4,503,'Les deux maquettes sont sur la grande table.'],[1,526,'La verte est superbe.'],[4,615,'Oui, du 120 g recyclé.'],[0,650,'@Omar Tu peux nous confirmer le budget pour la version verte ?']],
 [[5,490,'Café dans la cour ?'],[1,503,'J’arrive avec les croissants.'],[2,522,'Je descends !']]
];
const date=t=>{const d=new Date();d.setHours(0,0,0,0);d.setMinutes(t);return d;};
async function run(){
 if(!process.env.ATELIER_DEMO_PASSWORD)throw Error('ATELIER_DEMO_PASSWORD required');
 if(!process.env.DATABASE_URL?.includes('127.0.0.1:55433/csn_portfolio'))throw Error('Expected isolated portfolio database');
 const hash=await bcrypt.hash(process.env.ATELIER_DEMO_PASSWORD,10);
 for(const [id,firstName,lastName] of people)await db.user.upsert({where:{id:'demo-'+id},update:{},create:{id:'demo-'+id,email:id+'@demo.invalid',password:hash,firstName,lastName}});
 for(let i=0;i<topics.length;i++){
  const [key,title,body,author,img,at]=topics[i],authorId='demo-'+people[author][0];
  const postId='demo-revue-'+key;
  await db.post.upsert({where:{id:postId},update:{},create:{id:postId,content:title+'\n'+body,authorId,space:'REVUE',createdAt:date(at),images:{create:{url:img}}}});
  if(i!==0)for(let j=1;j<chats[i].length;j++){const [who,t,text]=chats[i][j];await db.comment.upsert({where:{id:'demo-forum-'+key+'-'+j},update:{},create:{id:'demo-forum-'+key+'-'+j,content:text,authorId:'demo-'+people[who][0],postId,createdAt:date(t)}});}
  const chatId='demo-lignes-'+key,[firstWho,firstAt,firstBody]=chats[i][0];
  await db.post.upsert({where:{id:chatId},update:{},create:{id:chatId,content:title+'\n'+firstBody,authorId:'demo-'+people[firstWho][0],space:'LINES',createdAt:date(firstAt)}});
  for(let j=1;j<chats[i].length;j++){const [who,t,text]=chats[i][j];await db.comment.upsert({where:{id:'demo-line-'+key+'-'+j},update:{},create:{id:'demo-line-'+key+'-'+j,content:text,authorId:'demo-'+people[who][0],postId:chatId,createdAt:date(t)}});}
 }
 for(const [index,title,who,caption] of [[2,'Reliure','lina','Du papier à l’objet : les étapes d’une reliure.'],[1,'Vinyle','noe','Une pause musicale dans les coulisses de l’atelier.'],[0,'Forme','lou','L’encre, le papier, le geste. Un tirage prend forme.']]){
  await db.story.upsert({where:{id:'demo-story-'+index},update:{},create:{id:'demo-story-'+index,title,caption,authorId:'demo-'+who,demoIndex:index,createdAt:date(700-index)}});
 }
 console.log('Jeu de demonstration : 5 annonces, 5 discussions, 3 stories.');
}
run().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
