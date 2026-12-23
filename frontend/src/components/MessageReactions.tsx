import {useEffect,useId,useRef,useState} from 'react';
import {MessageReaction} from '../config/types';
import {emojis} from './EmojiField';
const canonical=(value:string)=>value.normalize('NFC').replace(/\uFE0F/g,'');
const emojiPattern=new RegExp(String.raw`^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F})$`,'u');
type Props={reactions?:MessageReaction[];userId?:string;busy:boolean;onReact:(emoji:string,active:boolean)=>void};
export default function MessageReactions({reactions=[],userId,busy,onReact}:Props){
 const [open,setOpen]=useState(false),[custom,setCustom]=useState(''),[invalid,setInvalid]=useState(false);
 const root=useRef<HTMLDivElement>(null),toggle=useRef<HTMLButtonElement>(null),uid=useId();
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node)){setOpen(false);setInvalid(false);}};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 const groups=new Map<string,Set<string>>();
 groups.set('👍',new Set());
 for(const reaction of reactions){const key=canonical(reaction.emoji);if(!groups.has(key))groups.set(key,new Set());groups.get(key)!.add(reaction.userId);}
 const active=(emoji:string)=>!!userId&&groups.get(canonical(emoji))?.has(userId)===true;
 const select=(value:string)=>{if(busy||!userId)return;const normalized=canonical(value.trim());if(!normalized||normalized.length>32||!emojiPattern.test(value.trim())){setInvalid(true);return;}setInvalid(false);setOpen(false);setCustom('');onReact(normalized,!active(normalized));};
 const label=(emoji:string)=>emojis.find(([e])=>canonical(e)===emoji)?.[1]??emoji;
 return <div ref={root} className="message-reactions" aria-label="Réactions au message" onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();setOpen(false);toggle.current?.focus();}}}>
  <div className="reaction-chips">{Array.from(groups.entries()).map(([emoji,members])=><button type="button" className="reaction-chip" key={emoji} aria-pressed={active(emoji)} aria-label={(active(emoji)?'Retirer la réaction ':'Réagir avec ')+label(emoji)+' ('+members.size+')'} title={label(emoji)+' · '+members.size+' réaction(s)'} disabled={busy||!userId} onClick={()=>select(emoji)}><span className="reaction-emoji">{emoji}</span>{members.size>0&&<span>{members.size}</span>}</button>)}
   <button ref={toggle} type="button" className="reaction-add" aria-label="Ajouter une réaction" aria-expanded={open} aria-controls={open?uid:undefined} disabled={busy||!userId} onClick={event=>{setOpen(v=>!v);setInvalid(false);if(!open&&event.detail===0)requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('.reaction-grid button:not(:disabled)')?.focus());}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="12" r="7"/><path d="M7 13c1.4 2.1 4.6 2.1 6 0M8 9h.01M12 9h.01M19 3v6M16 6h6"/></svg></button>
  </div>
  {open&&<div className="reaction-picker" id={uid}><div className="reaction-grid" role="group" aria-label="Choisir une réaction">{emojis.map(([emoji,name])=><button type="button" key={emoji} aria-label={name} title={name} aria-pressed={active(emoji)} disabled={busy} onClick={()=>select(emoji)}>{emoji}</button>)}</div><div className="reaction-custom"><input aria-label="Autre émoji" placeholder="Autre émoji (Win + .)" maxLength={32} value={custom} onChange={event=>{setCustom(event.target.value);setInvalid(false);}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();select(custom);}}}/><button type="button" disabled={busy||!custom.trim()} onClick={()=>select(custom)}>Ajouter</button></div>{invalid&&<p role="alert">Choisis un seul émoji.</p>}</div>}
 </div>;
}