import {FormEvent,useState} from 'react';
import EmojiField from './EmojiField';
type Props={postId:string;drafts:React.MutableRefObject<Record<string,string>>;disabled?:boolean;busy:boolean;inputId?:string;placeholder?:string;onRespond:(value:string)=>Promise<boolean>};
export default function ReplyComposer({postId,drafts,disabled,busy,inputId,placeholder,onRespond}:Props){
 const [value,setValue]=useState(()=>drafts.current[postId]??'');
 const change=(next:string)=>{drafts.current[postId]=next;setValue(next)};
 const submit=async(event:FormEvent)=>{event.preventDefault();if(!value.trim()||busy||disabled)return;const sent=value;if(await onRespond(sent)){if(drafts.current[postId]===sent){drafts.current[postId]='';setValue(old=>old===sent?'':old);}}};
 return <form className="reply" onSubmit={submit}><EmojiField id={inputId} label="Ta réponse" placeholder={placeholder} disabled={disabled||busy} value={value} onChange={change}/><button className="send" disabled={disabled||busy||!value.trim()} aria-label="Répondre"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button></form>
}
