import {FormEvent,useEffect,useState} from 'react';
import EmojiField from './EmojiField';
export type PostDraft={subject:string;text:string;photos:File[]};
export const newPostDraft=():PostDraft=>({subject:'',text:'',photos:[]});
type Props={draft:PostDraft;onDraft:(value:PostDraft)=>void;view:'revue'|'lignes';busy:boolean;onClose:()=>void;onPublish:(content:string,photos:File[])=>void};
const MAX_PHOTOS=25,MAX_BYTES=50*1024*1024;
const photoTypes=['image/jpeg','image/png','image/gif','image/webp'];
export default function PostComposer({draft:onLoad,onDraft,view,busy,onClose,onPublish}:Props){
 const [draft,setDraft]=useState(onLoad),[previews,setPreviews]=useState<string[]>([]),[notice,setNotice]=useState('');
 const {subject,text,photos}=draft;
 const update=(next:PostDraft)=>{setDraft(next);onDraft(next);};
 useEffect(()=>{const urls=photos.map(file=>URL.createObjectURL(file));setPreviews(urls);return()=>urls.forEach(url=>URL.revokeObjectURL(url));},[photos]);
 const select=(incoming:ArrayLike<File>|null)=>{
  if(!incoming||busy)return;let bytes=photos.reduce((sum,file)=>sum+file.size,0);const next=[...photos];
  for(const file of Array.from(incoming)){if(!photoTypes.includes(file.type)||file.size<=0||file.size>5*1024*1024||next.length>=MAX_PHOTOS||bytes+file.size>MAX_BYTES)continue;next.push(file);bytes+=file.size;}
  setNotice(next.length-photos.length===incoming.length?'':'25 photos maximum, 5 Mo chacune, 50 Mo au total (JPEG, PNG, GIF, WebP).');update({...draft,photos:next});
 };
 const submit=(event:FormEvent)=>{event.preventDefault();if(busy)return;const content=[subject.trim(),text.trim()].filter(Boolean).join('\n');if(content.length>20000){setNotice('Le texte complet ne doit pas dépasser 20 000 caractères.');return;}if(!content&&!(view==='revue'&&photos.length))return;onPublish(content,photos);};
 return <form className="shell formBox" onSubmit={submit} onPaste={event=>{if(view!=='revue')return;const files=Array.from(event.clipboardData.files).filter(file=>file.type.startsWith('image/'));if(files.length){event.preventDefault();select(files);}}}>
  <div className="line"><strong>{view==='lignes'?'Nouvelle discussion':'Nouvelle annonce'}</strong><button type="button" disabled={busy} aria-label="Fermer la publication" onClick={onClose}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>
  <input placeholder="Sujet" maxLength={15000} disabled={busy} value={subject} onChange={event=>update({...draft,subject:event.target.value})} aria-label="Sujet"/>
  <label htmlFor="atelier-draft">Que souhaites-tu partager ?</label><EmojiField multiline id="atelier-draft" label="Que souhaites-tu partager ?" placeholder="Votre message." value={text} disabled={busy} onChange={value=>update({...draft,text:value})} maxLength={5000}/>
  {view==='revue'&&<><label className="photoChooser" onDragOver={event=>{if(event.dataTransfer.types.includes('Files')){event.preventDefault();event.currentTarget.classList.add('dragover');}}} onDragLeave={event=>event.currentTarget.classList.remove('dragover')} onDrop={event=>{event.preventDefault();event.currentTarget.classList.remove('dragover');select(event.dataTransfer.files);}}>Ajouter des photos <span>Glisser-déposer ici, ou coller avec Ctrl+V</span><input type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp,image/gif" onChange={event=>{select(event.target.files);event.target.value='';}}/></label><div className="photoPreviews">{previews.map((url,i)=><div key={url}><img src={url} alt={'Aperçu '+(i+1)}/><button type="button" disabled={busy} aria-label={'Retirer la photo '+(i+1)} onClick={()=>update({...draft,photos:photos.filter((_,index)=>index!==i)})}>×</button></div>)}</div></>}
  {notice&&<p role="alert">{notice}</p>}<button className="cta" disabled={busy||(!subject.trim()&&!text.trim()&&!(view==='revue'&&photos.length))}>Publier ↗</button>
 </form>
}
