import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../components/AuthContext';
import MemberLayout from '../components/MemberLayout';
import MemberAvatar from '../components/MemberAvatar';
import { DirectoryMember } from '../config/types';
import UserService from '../services/UserService';

export default function UserList(){
 const {user}=useAuth();
 const [members,setMembers]=useState<DirectoryMember[]|null>(null);
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const [query,setQuery]=useState('');
 const [hasMore,setHasMore]=useState(false),[loadingMore,setLoadingMore]=useState(false);const generation=useRef(0);
 const safeMembers=(result:DirectoryMember[])=>result.map(({id,firstName,lastName,avatarMimeType,avatarUpdatedAt})=>({id,firstName,lastName,avatarMimeType,avatarUpdatedAt}));
 useEffect(()=>{
  let active=true;const number=++generation.current;setFailed(false);setHasMore(false);setLoadingMore(false);
  const load=()=>{UserService.getUsers(query.trim()).then(result=>{if(active&&number===generation.current){setMembers(safeMembers(result));setHasMore(result.length===50);}}).catch(()=>{if(active)setFailed(true);});};
  const timer=window.setTimeout(load,query.trim()?220:0);
  return()=>{active=false;window.clearTimeout(timer);};
 },[attempt,query]);
 const more=async()=>{if(!members?.length||loadingMore)return;const number=generation.current;setLoadingMore(true);
  try{const result=await UserService.getUsers(query.trim(),members[members.length-1].id);if(number===generation.current){setMembers(old=>Array.from(new Map([...(old??[]),...safeMembers(result)].map(item=>[item.id,item])).values()));setHasMore(result.length===50);}}
  catch{if(number===generation.current)setFailed(true);}finally{if(number===generation.current)setLoadingMore(false);}
 };
 const terms=query.trim().toLocaleLowerCase('fr').split(/\s+/).filter(Boolean);
 const filtered=(members??[]).filter(member=>terms.every(term=>(member.firstName+' '+member.lastName).toLocaleLowerCase('fr').includes(term)));
 return <MemberLayout>
  <div className="member-heading"><span className="mono rubric">Le réseau</span><h1>L’<em>annuaire.</em></h1><p>Retrouve les membres de Groupomania par leur nom.</p></div>
  <div className="directory-search"><label htmlFor="member-search">Rechercher un membre</label><input id="member-search" type="search" maxLength={80} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Prénom ou nom"/></div>
  {failed?<div role="alert" className="formBox"><p>Impossible de charger l’annuaire.</p><button className="cta" onClick={()=>setAttempt(value=>value+1)}>Réessayer</button></div>:members===null?<p role="status">Chargement de l’annuaire…</p>:<>
   <p className="mono directory-count">{filtered.length} membre{filtered.length!==1?'s':''}</p>
   <ul className="directory-list">{filtered.map(member=><li key={member.id}><MemberAvatar member={member}/><strong>{member.firstName} {member.lastName}</strong>{member.id===user?.id&&<Link to="/profile">Mon profil →</Link>}</li>)}</ul>
   {hasMore&&<div className="loadOlder"><button disabled={loadingMore} onClick={()=>void more()}>{loadingMore?"Chargement…":"Afficher plus de membres"}</button></div>}{filtered.length===0&&<p className="directory-empty">Aucun membre ne correspond à la recherche.</p>}
  </>}
 </MemberLayout>;
}
