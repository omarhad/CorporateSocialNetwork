import {useEffect,useRef,useState} from 'react';
import AdminService,{AdminContent,AdminPreview,ContentKind,PreviewComment} from '../services/AdminService';
import {usePrivateMedia} from './privateMedia';
import {safeDemoAsset} from './mediaUrls';
import PostPhoto from './PostPhoto';
import PhotoViewer from './PhotoViewer';
import {drawClip} from './atelierClips';

function formatDate(value:string){return new Date(value).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'});}
function Comment({item,onRemove}:{item:PreviewComment;onRemove?:()=>void}){return <div className="admin-preview-comment"><strong>{item.author.firstName} {item.author.lastName}</strong> <time>{formatDate(item.createdAt)}</time><p>{item.content}</p>{onRemove&&<button type="button" className="admin-comment-remove" aria-label={"Supprimer le commentaire de "+item.author.firstName+" "+item.author.lastName} onClick={onRemove}>Supprimer ce commentaire</button>}</div>;}
function VideoPreview({story}:{story:NonNullable<AdminPreview['story']>}){
 const [playing,setPlaying]=useState(false);
 const {url,status}=usePrivateMedia({kind:'video',id:story.id,revision:story.createdAt,enabled:story.demoIndex===null});const failed=status==='error';
 const canvas=useRef<HTMLCanvasElement>(null);

 useEffect(()=>{
  if(story.demoIndex===null)return;
  const ctx=canvas.current?.getContext('2d');if(!ctx)return;
  const index=story.demoIndex,start=performance.now();let frame=0;
  const paint=(now:number)=>{drawClip(ctx,index,playing?((now-start)%12000)/12000:0.42);if(playing)frame=requestAnimationFrame(paint);};
  paint(start);return()=>cancelAnimationFrame(frame);
 },[story.demoIndex,playing]);
 return story.demoIndex!==null?<div className="admin-preview-video"><canvas ref={canvas} width={540} height={960} aria-label="Animation de démonstration"/><button type="button" onClick={()=>setPlaying(p=>!p)}>{playing?'Mettre en pause':'Lire la démonstration'}</button></div>:url?<video className="admin-preview-video" src={url} controls playsInline preload="metadata" aria-label="Vidéo à modérer"/>:<p role="status">{failed?'Vidéo indisponible.':'Chargement de la vidéo.'}</p>;
}
export default function ModerationPreview({kind,item,revision,onClose,onRemove,onRemoveComment}:{kind:ContentKind;item:AdminContent;revision:number;onClose:()=>void;onRemove:()=>void;onRemoveComment:(id:string,content:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null),close=useRef<HTMLButtonElement>(null);
 const [data,setData]=useState<AdminPreview|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0),[photo,setPhoto]=useState<number|null>(null),[commentPage,setCommentPage]=useState(1);
 useEffect(()=>{const dialog=ref.current;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;if(dialog&&!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}close.current?.focus();return()=>{if(dialog?.open&&typeof dialog.close==='function')dialog.close();if(previous?.isConnected)previous.focus();};},[]);
 useEffect(()=>{let active=true;setData(null);setFailed(false);AdminService.preview(kind,item.id,commentPage).then(value=>{if(active){const total=(value.post??value.story)?._count.comments??0;const last=Math.max(1,Math.ceil(total/50));if(commentPage>last){setCommentPage(last);return;}setData(value);}}).catch(()=>{if(active)setFailed(true);});return()=>{active=false;};},[kind,item.id,retry,revision,commentPage]);
 const parent=data?.post??data?.story;
 const photos=(data?.post?.images??[]).map((image,index)=>({...image,alt:'Photo '+(index+1)+' de la publication'}));
 const comments=parent?.comments??[];
 return <dialog ref={ref} className="admin-confirm admin-preview" aria-labelledby="admin-preview-title" onCancel={e=>{e.preventDefault();onClose();}}>
  <header className="admin-preview-heading"><div><span className="mono rubric">Modération · Aperçu</span><h2 id="admin-preview-title">{item.title||'Contenu à modérer'}</h2></div><button ref={close} type="button" aria-label="Fermer l’aperçu" onClick={onClose}>Fermer</button></header>
  {failed?<div role="alert"><p>Impossible de charger le contenu.</p><button type="button" onClick={()=>setRetry(x=>x+1)}>Réessayer</button></div>:!data?<p role="status">Chargement de l’aperçu.</p>:<>
   {data.target&&<section className="admin-preview-target"><h3>Commentaire à modérer</h3><Comment item={data.target}/></section>}
   {parent&&<section><h3>{data.target?'Contenu d’origine':data.kind==='stories'?'Story':data.kind==='lignes'?'Discussion':'Publication'}</h3>
    <p className="mono">{parent.author.firstName} {parent.author.lastName} · {formatDate(parent.createdAt)}</p>
    <p className="admin-preview-text">{data.post?.content??data.story?.caption}</p>
    {photos.length>0&&<div className="admin-preview-photos" aria-label="Photos à modérer">{photos.map((image,index)=><button type="button" key={image.id} aria-label={'Agrandir la photo '+(index+1)} onClick={()=>setPhoto(index)}>{image.mimeType?<PostPhoto id={image.id} alt={image.alt}/>:safeDemoAsset(image.url)?<img src={safeDemoAsset(image.url)!} alt={image.alt}/>:<span>Photo indisponible</span>}</button>)}</div>}
    {data.story&&<VideoPreview story={data.story}/>}
    <h3>{parent._count.comments} commentaire(s)</h3>{comments.length?comments.map(comment=><Comment key={comment.id} item={comment} onRemove={()=>onRemoveComment(data.kind==="stories"?"story:"+comment.id:comment.id,comment.content)}/>):<p>Aucun commentaire.</p>}
        {(commentPage>1||parent._count.comments>50)&&<div className="admin-pagination" aria-label="Pages de commentaires"><button type="button" disabled={commentPage===1} onClick={()=>setCommentPage(p=>p-1)}>Précédents</button><span>Page {commentPage} / {Math.max(1,Math.ceil(parent._count.comments/50))}</span><button type="button" disabled={commentPage*50>=parent._count.comments} onClick={()=>setCommentPage(p=>p+1)}>Suivants</button></div>}
   </section>}
  </>}
  <footer className="admin-actions admin-preview-actions"><button type="button" onClick={onClose}>Retour</button><button type="button" className="admin-danger" disabled={!data} onClick={onRemove}>Supprimer</button></footer>
  {photo!==null&&<PhotoViewer items={photos} initialIndex={photo} onClose={()=>setPhoto(null)}/>}
 </dialog>;
}