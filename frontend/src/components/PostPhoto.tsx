import {useEffect,useState} from 'react';
import PostService from '../services/PostService';

export default function PostPhoto({id,alt}:{id:string;alt:string}) {
 const [url,setUrl]=useState('');
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let alive=true,local='';
  setFailed(false);setUrl('');
  PostService.getImage(id).then(blob=>{if(alive){local=URL.createObjectURL(blob);setUrl(local);}}).catch(()=>{if(alive)setFailed(true);});
  return()=>{alive=false;if(local)URL.revokeObjectURL(local);};
 },[id]);
 return url?<img src={url} alt={alt}/>:<span role="status">{failed?'Photo indisponible':'Chargement de la photo…'}</span>;
}
