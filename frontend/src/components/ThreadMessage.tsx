import {DirectoryMember,MessageReaction} from '../config/types';
import MemberAvatar from './MemberAvatar';
import MessageReactions from './MessageReactions';
export type ThreadRow={id:string;author:DirectoryMember;createdAt:string;content:string;reactions?:MessageReaction[]};
type Props={row:ThreadRow;className?:string;focusable?:boolean;quote?:ThreadRow|null;onQuote?:()=>void;onReply?:()=>void;onReact?:(emoji:string,active:boolean)=>void;userId?:string;busy:boolean};
export default function ThreadMessage({row,className='bubble',focusable,quote,onQuote,onReply,onReact,userId,busy}:Props){
 return <div id={focusable?'message-'+row.id:undefined} tabIndex={focusable?-1:undefined} className={className}><MemberAvatar member={row.author}/><div>
  <strong>{row.author.firstName} {row.author.lastName}</strong><time>{new Date(row.createdAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</time>
  {quote&&onQuote&&<button type="button" className="line-quote" onClick={onQuote}><strong>{quote.author.firstName} {quote.author.lastName}</strong><span>{quote.content}</span></button>}
  <p>{row.content}</p>{onReact&&<MessageReactions reactions={row.reactions} userId={userId} busy={busy} onReact={onReact}/>}</div>
  {onReply&&<button type="button" className="line-reply-action" aria-label={'Répondre au message de '+row.author.firstName+' '+row.author.lastName} title="Répondre à ce message" onClick={onReply}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 10V4L2 11l7 7v-6c8 0 11 2 13 6 0-7-4-10-13-8Z"/></svg></button>}
 </div>;
}
