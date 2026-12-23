import { FormEvent, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../components/AuthContext';
import MemberLayout from '../components/MemberLayout';
import MemberAvatar from '../components/MemberAvatar';
import ModerationPreview from '../components/ModerationPreview';
import ActivitySection from '../components/ActivityChart';
import AdminService, { AdminAudit, AdminContent, AdminMember, AdminOverview, AdminPage, ContentKind } from '../services/AdminService';
import './admin.css';

type Section='overview'|'users'|'content'|'audit';
type Result=AdminOverview|AdminPage<AdminMember>|AdminPage<AdminContent>|AdminPage<AdminAudit>;
type Confirmation={title:string;description:string;run:()=>Promise<unknown>;success:string;keepPreview?:boolean};
const sections:[Section,string][]=[['overview','Vue d’ensemble'],['users','Membres'],['content','Modération'],['audit','Journal']];
const kinds:[ContentKind,string][]=[['revue','Revue'],['lignes','Lignes'],['stories','Stories'],['commentaires','Commentaires']];
const overviewLabels:[keyof AdminOverview,string][]=[['users','Membres'],['admins','Administrateurs'],['activeUsers','Comptes actifs'],['disabledUsers','Comptes suspendus'],['posts','Publications'],['discussions','Discussions'],['stories','Stories'],['comments','Commentaires']];
function date(value:string){const d=new Date(value);return Number.isNaN(d.getTime())?'—':d.toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'});}
const actionLabels:Record<string,string>={USER_UPDATE:'Mise à jour d’un compte',CONTENT_DELETE:'Suppression de contenu',BOOTSTRAP_ADMIN:'Création du premier administrateur'};
function detail(value:unknown){if(value===null||value===undefined)return '—';return typeof value==='string'?value:JSON.stringify(value);}
function isPage(value:Result|null):value is AdminPage<AdminMember>|AdminPage<AdminContent>|AdminPage<AdminAudit>{return !!value&&'items' in value;}

function ConfirmDialog({confirmation,busy,error,onCancel,onConfirm}:{confirmation:Confirmation;busy:boolean;error:boolean;onCancel:()=>void;onConfirm:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const cancel=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const dialog=ref.current;if(dialog&&!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}cancel.current?.focus();return()=>{if(dialog?.open&&typeof dialog.close==='function')dialog.close();};},[]);
 return <dialog ref={ref} className="admin-confirm" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-description" onCancel={event=>{event.preventDefault();if(!busy)onCancel();}}>
  <span className="mono rubric">Confirmation</span><h2 id="admin-confirm-title">{confirmation.title}</h2><p id="admin-confirm-description">{confirmation.description}</p>
  {error&&<p role="alert">L’action a échoué. Vérifie tes droits ou réessaie.</p>}
  <div className="admin-actions"><button ref={cancel} disabled={busy} onClick={onCancel}>Annuler</button><button className="cta" disabled={busy} onClick={onConfirm}>{busy?'Traitement…':'Confirmer'}</button></div>
 </dialog>;
}

function AdminDashboard(){
 const {user}=useAuth();
 const [section,setSection]=useState<Section>('overview');
 const [kind,setKind]=useState<ContentKind>('revue');
 const [query,setQuery]=useState('');
 const [search,setSearch]=useState('');
 const [page,setPage]=useState(1);
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState<Result|null>(null);
 const [failed,setFailed]=useState(false);
 const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
 const [preview,setPreview]=useState<AdminContent|null>(null);
 const [busy,setBusy]=useState(false);
 const [mutationError,setMutationError]=useState(false);
 const [notice,setNotice]=useState('');
 const origin=useRef<HTMLElement|null>(null);

 useEffect(()=>{
  let active=true;setResult(null);setFailed(false);
  const request:Promise<Result>=section==='overview'?AdminService.overview():section==='users'?AdminService.users(search,page):section==='content'?AdminService.content(kind,search,page):AdminService.audit(page);
  request.then(value=>{if(active)setResult(value);}).catch(()=>{if(active)setFailed(true);});
  return()=>{active=false;};
 },[section,kind,page,search,revision]);
 const select=(next:Section)=>{setSection(next);setPage(1);setSearch('');setQuery('');setResult(null);setNotice('');};
 const selectKind=(next:ContentKind)=>{if(kind===next)return;setKind(next);setPage(1);setSearch('');setQuery('');setResult(null);setNotice('');};
 const searchFor=(event:FormEvent)=>{event.preventDefault();setPage(1);setSearch(query.trim());setRevision(x=>x+1);};
 const ask=(next:Confirmation)=>{origin.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setMutationError(false);setConfirmation(next);};
 const close=()=>{setConfirmation(null);requestAnimationFrame(()=>origin.current?.focus());};
 const confirm=async()=>{if(!confirmation||busy)return;setBusy(true);setMutationError(false);try{await confirmation.run();setNotice(confirmation.success);setConfirmation(null);if(!confirmation.keepPreview)setPreview(null);if(!confirmation.keepPreview&&section==='content'&&paged?.items.length===1&&page>1)setPage(x=>x-1);setRevision(x=>x+1);}catch{setMutationError(true);}finally{setBusy(false);}};
 const changeMember=(member:AdminMember,type:'isAdmin'|'isActive')=>{
  const next=!member[type];
  const action=type==='isAdmin'?(next?'Accorder le rôle administrateur':'Retirer le rôle administrateur'):(next?'Réactiver le compte':'Suspendre le compte');
  ask({title:action,description:action+' de '+member.firstName+' '+member.lastName+' ('+member.email+') ?',run:()=>AdminService.updateUser(member.id,{[type]:next}),success:'Le compte a été mis à jour.'});
 };
 const remove=(item:AdminContent)=>ask({title:kind==='commentaires'?'Supprimer ce commentaire ?':'Supprimer ce contenu ?',description:(kind==='commentaires'?'Ce commentaire sera supprimé définitivement. ':'La suppression est définitive pour ce contenu et ses commentaires. ')+(item.title||item.content||item.id).slice(0,120),run:()=>AdminService.removeContent(kind,item.id),success:'Le contenu a été supprimé.'});
 const removeComment=(id:string,content:string)=>ask({title:'Supprimer ce commentaire ?',description:'Seul ce commentaire sera supprimé définitivement. Le contenu d’origine sera conservé. '+content.slice(0,120),run:()=>AdminService.removeContent('commentaires',id),success:'Le commentaire a été supprimé.',keepPreview:kind!=='commentaires'||preview?.id!==id});
 const paginate=(next:number)=>{setPage(next);setResult(null);};
 const paged=isPage(result)?result:null;
 return <MemberLayout>
  <div className="member-heading admin-heading"><span className="mono rubric">Gestion du réseau</span><h1>L’<em>administration.</em></h1><p>Gérer les accès, modérer les contenus et suivre les opérations de Groupomania.</p></div>
  <nav className="admin-nav" aria-label="Administration">{sections.map(([key,label])=><button type="button" key={key} aria-pressed={section===key} onClick={()=>{if(section!==key)select(key);}}>{label}</button>)}</nav>
  {notice&&<p role="status" className="admin-notice">{notice}</p>}
  {section==='content'&&<div className="admin-kinds" aria-label="Type de contenu">{kinds.map(([key,label])=><button key={key} aria-pressed={kind===key} onClick={()=>selectKind(key)}>{label}</button>)}</div>}
  {(section==='users'||section==='content')&&<form className="admin-search" onSubmit={searchFor}><label htmlFor="admin-search">{section==='users'?'Rechercher un membre':'Rechercher un contenu'}</label><div><input id="admin-search" type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={section==='users'?'Nom ou e-mail':'Titre ou texte'}/><button className="cta" type="submit">Rechercher</button></div></form>}
  {failed?<div className="formBox" role="alert"><p>Impossible de charger cette section.</p><button className="cta" onClick={()=>setRevision(x=>x+1)}>Réessayer</button></div>:result===null?<p role="status">Chargement…</p>:<>
   {section==='overview'&&!isPage(result)&&<><dl className="admin-overview">{overviewLabels.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{result[key].toLocaleString('fr-FR')}</dd></div>)}</dl><ActivitySection revision={revision}/></>}
   {section==='users'&&paged&&<ul className="admin-list">{(paged.items as AdminMember[]).map(member=><li key={member.id}>
    <div className="admin-member"><MemberAvatar member={member}/><div><strong>{member.firstName} {member.lastName}</strong><p>{member.email}</p><div className="admin-badges"><span>{member.isAdmin?'Administrateur':'Membre'}</span><span>{member.isActive?'Actif':'Suspendu'}</span>{member.id===user?.id&&<span>Ton compte</span>}</div></div></div>
    <div className="admin-actions"><button disabled={member.id===user?.id} onClick={()=>changeMember(member,'isAdmin')}>{member.isAdmin?'Retirer admin':'Promouvoir admin'}</button><button className={member.isActive?'admin-danger':''} disabled={member.id===user?.id} onClick={()=>changeMember(member,'isActive')}>{member.isActive?'Suspendre':'Réactiver'}</button></div>
   </li>)}</ul>}
   {section==='content'&&paged&&<ul className="admin-list">{(paged.items as AdminContent[]).map(item=><li key={item.id}><div className="admin-content"><strong>{item.title||'Sans titre'}</strong><p>{item.content}</p><span className="mono">{item.author.firstName} {item.author.lastName} · {date(item.createdAt)}{item.source?' · '+(kinds.find(([key])=>key===item.source)?.[1]??item.source):' · '+item.commentCount+' commentaire(s)'}</span></div><div className="admin-actions"><button onClick={()=>setPreview(item)}>Prévisualiser</button></div></li>)}</ul>}
   {section==='audit'&&paged&&<ul className="admin-list admin-audit">{(paged.items as AdminAudit[]).map(item=><li key={item.id}><div className="admin-content"><strong>{actionLabels[item.action]??item.action}</strong><p>{detail(item.detail)}</p><span className="mono">Acteur : {item.actor?item.actor.firstName+' '+item.actor.lastName:item.actorId??'—'} · Cible : {item.targetId??'—'}</span></div><time dateTime={item.createdAt}>{date(item.createdAt)}</time></li>)}</ul>}
   {paged&&<><p className="mono admin-count">{paged.total} résultat(s)</p>{paged.items.length===0&&<p>Aucun résultat.</p>}<div className="admin-pagination"><button disabled={page<=1} onClick={()=>paginate(page-1)}>Précédent</button><span>Page {page} / {Math.max(1,Math.ceil(paged.total/paged.pageSize))}</span><button disabled={page*paged.pageSize>=paged.total} onClick={()=>paginate(page+1)}>Suivant</button></div></>}
  </>}
  {preview&&<ModerationPreview key={preview.id} kind={kind} item={preview} revision={revision} onRemoveComment={removeComment} onClose={()=>setPreview(null)} onRemove={()=>remove(preview)}/>}
  {confirmation&&<ConfirmDialog confirmation={confirmation} busy={busy} error={mutationError} onCancel={close} onConfirm={confirm}/>}
 </MemberLayout>;
}

export default function Admin(){
 const {user}=useAuth();
 if(!user)return <MemberLayout><p role="status">Vérification des droits…</p></MemberLayout>;
 if(!user.isAdmin)return <Navigate to="/" replace/>;
 return <AdminDashboard/>;
}
