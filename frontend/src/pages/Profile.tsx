import { FormEvent, useEffect, useRef, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import MemberLayout from '../components/MemberLayout';
import MemberAvatar from '../components/MemberAvatar';
import UserService from '../services/UserService';
import { User } from '../config/types';

const fields=(user:User)=>({
 firstName:user.firstName??'',lastName:user.lastName??'',position:user.position??'',
 location:user.location??'',birthdate:user.birthdate?.slice(0,10)??''
});
const avatarTypes=['image/jpeg','image/png','image/gif','image/webp'];
export default function Profile(){
 const {user,replaceUser}=useAuth();
 const [values,setValues]=useState(user?fields(user):{firstName:'',lastName:'',position:'',location:'',birthdate:''});
 const [fieldsFor,setFieldsFor]=useState(user?.id??null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [failed,setFailed]=useState(false);
 const [photo,setPhoto]=useState<File|null>(null);
 const [preview,setPreview]=useState('');
 const [photoBusy,setPhotoBusy]=useState(false);
 const [photoNotice,setPhotoNotice]=useState('');
 const [photoFailed,setPhotoFailed]=useState(false);
 const [confirmRemoval,setConfirmRemoval]=useState(false);
 const file=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(user&&fieldsFor!==user.id){setValues(fields(user));setFieldsFor(user.id);setPhoto(null);setConfirmRemoval(false);}},[user,fieldsFor]);
 useEffect(()=>{if(!photo){setPreview('');return;}const url=URL.createObjectURL(photo);setPreview(url);return()=>URL.revokeObjectURL(url);},[photo]);
 const change=(name:keyof typeof values,value:string)=>setValues(old=>({...old,[name]:value}));
 const choosePhoto=(candidate?:File)=>{
  if(!candidate||busy||photoBusy)return;
  if(!avatarTypes.includes(candidate.type)||candidate.size===0||candidate.size>5*1024*1024){setPhotoNotice('Choisis une image JPEG, PNG, GIF ou WebP de 5 Mo maximum.');setPhotoFailed(true);return;}
  setPhoto(candidate);setConfirmRemoval(false);setPhotoNotice('');setPhotoFailed(false);
 };
 const savePhoto=async()=>{
  if(!photo||photoBusy||busy)return;
  setPhotoBusy(true);setPhotoFailed(false);setPhotoNotice('');
  try{const updated=await UserService.updateAvatar(photo);replaceUser(updated);setPhoto(null);setPhotoNotice('Photo de profil enregistrée.');}
  catch{setPhotoFailed(true);setPhotoNotice('Impossible d’enregistrer la photo. Réessaie.');}
  finally{setPhotoBusy(false);}
 };
 const removePhoto=async()=>{
  if(!confirmRemoval||photoBusy||busy)return;
  setPhotoBusy(true);setPhotoFailed(false);setPhotoNotice('');
  try{const updated=await UserService.deleteAvatar();replaceUser(updated);setConfirmRemoval(false);setPhotoNotice('Photo de profil supprimée.');}
  catch{setPhotoFailed(true);setPhotoNotice('Impossible de supprimer la photo. Réessaie.');}
  finally{setPhotoBusy(false);}
 };
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(!user||busy||photoBusy)return;
  setBusy(true);setNotice('');setFailed(false);
  try{
   const updated=await UserService.updateProfile(user.id,{
    firstName:values.firstName.trim(),lastName:values.lastName.trim(),
    position:values.position.trim()||null,location:values.location.trim()||null,
    birthdate:values.birthdate||null
   });
   replaceUser(updated);setValues(fields(updated));setNotice('Profil enregistré.');
  }catch{setFailed(true);setNotice('Impossible d’enregistrer le profil. Réessaie.');}
  finally{setBusy(false);}
 };
 return <MemberLayout>
  <div className="member-heading"><span className="mono rubric">Espace personnel</span><h1>Mon <em>profil.</em></h1><p>Les informations personnelles de ton compte.</p></div>
  {!user?<p role="status">Chargement du profil…</p>:<div className="profileGrid">
   <aside className="member-summary">
    <section className="profileAvatarEditor" aria-label="Photo de profil" onDragOver={event=>{if(event.dataTransfer.types.includes('Files'))event.preventDefault();}} onDrop={event=>{event.preventDefault();choosePhoto(event.dataTransfer.files[0]);}} onPaste={event=>{const candidate=Array.from(event.clipboardData.files).find(value=>value.type.startsWith('image/'));if(candidate){event.preventDefault();choosePhoto(candidate);}}}>
     {preview?<span className="avatar memberAvatar"><img className="memberAvatarImage" src={preview} alt="Aperçu du profil"/></span>:<MemberAvatar member={user}/>}
     <input ref={file} type="file" accept={avatarTypes.join(',')} hidden aria-label="Importer une photo de profil" onChange={event=>{choosePhoto(event.target.files?.[0]);event.target.value='';}}/>
     <div className="avatarEditorActions">
      <button type="button" className="avatarAction" disabled={busy||photoBusy} onClick={()=>file.current?.click()}>{user.avatarMimeType?'Modifier la photo':'Ajouter une photo'}</button>
      {photo&&<><button type="button" className="cta" disabled={busy||photoBusy} onClick={()=>void savePhoto()}>Enregistrer la photo</button><button type="button" className="avatarAction" disabled={photoBusy} onClick={()=>{setPhoto(null);setPhotoNotice('');}}>Annuler</button></>}
      {!photo&&user.avatarMimeType&&!confirmRemoval&&<button type="button" className="avatarAction" disabled={busy||photoBusy} onClick={()=>setConfirmRemoval(true)}>Supprimer la photo</button>}
      {confirmRemoval&&<><p>Supprimer ta photo actuelle ?</p><button type="button" className="cta" disabled={busy||photoBusy} onClick={()=>void removePhoto()}>Confirmer la suppression</button><button type="button" disabled={photoBusy} className="avatarAction" onClick={()=>setConfirmRemoval(false)}>Annuler</button></>}
     </div>
     <small>JPEG, PNG, GIF ou WebP · 5 Mo maximum</small>
     {photoNotice&&<p role={photoFailed?'alert':'status'}>{photoNotice}</p>}
    </section>
    <h2>{user.firstName} {user.lastName}</h2><p>{user.position||'Membre de Groupomania'}</p><small>{user.email}</small><p className="member-private">Ton adresse e-mail et ta date de naissance ne sont pas affichées dans l’annuaire.</p>
   </aside>
   <form className="formBox auth-form profile-form" onSubmit={submit}>
    <div className="auth-fields"><label>Prénom<input disabled={busy} required maxLength={100} value={values.firstName} onChange={event=>change('firstName',event.target.value)}/></label><label>Nom<input disabled={busy} required maxLength={100} value={values.lastName} onChange={event=>change('lastName',event.target.value)}/></label></div>
    <label>Adresse e-mail<input readOnly value={user.email}/></label>
    <label>Poste<input disabled={busy} maxLength={120} value={values.position} onChange={event=>change('position',event.target.value)}/></label>
    <label>Lieu<input disabled={busy} maxLength={120} value={values.location} onChange={event=>change('location',event.target.value)}/></label>
    <label>Date de naissance<input disabled={busy} type="date" value={values.birthdate} onChange={event=>change('birthdate',event.target.value)}/></label>
    {notice&&<p role={failed?'alert':'status'}>{notice}</p>}
    <button className="cta" disabled={busy||photoBusy||!values.firstName.trim()||!values.lastName.trim()}>Enregistrer mon profil</button>
   </form>
  </div>}
 </MemberLayout>;
}
