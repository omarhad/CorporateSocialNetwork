import {usePrivateMedia,useMediaVisibility} from './privateMedia';

export default function PostPhoto({id,alt,eager=false}:{id:string;alt:string;eager?:boolean}) {
 const {ref,visible}=useMediaVisibility(eager);
 const {url,status}=usePrivateMedia({kind:'photo',id,enabled:visible,priority:eager});
 if(eager&&url)return <img src={url} alt={alt}/>;
 return <span ref={ref} style={{display:'grid',width:'100%',height:'100%',minHeight:url?0:24,placeItems:'center'}}>{url?<img src={url} alt={alt}/>:<span role="status">{status==='error'?'Photo indisponible':'Chargement de la photo.'}</span>}</span>;
}