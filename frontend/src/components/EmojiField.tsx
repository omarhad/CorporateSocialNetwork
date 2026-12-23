import {useEffect,useId,useRef,useState} from 'react';
export const emojis=[
 ['😀','Sourire'],['😂','Rire'],['😊','Souriant'],['😍','Adoration'],['🥰','Affection'],['🤩','Émerveillé'],['😎','Cool'],['😉','Clin d’œil'],
 ['🤔','Réflexion'],['😅','Rire gêné'],['😢','Tristesse'],['😮','Surprise'],['😡','Colère'],['🙏','Merci'],['👍','Pouce levé'],['👎','Pouce baissé'],
 ['👏','Applaudissements'],['🙌','Célébration'],['🤝','Poignée de main'],['💪','Courage'],['❤️','Cœur'],['🔥','Feu'],['🎉','Fête'],['✨','Étincelles'],
 ['✅','Validé'],['❌','Refusé'],['💡','Idée'],['🚀','Fusée'],['👀','Regard'],['💬','Discussion'],['📌','Épingle'],['☕','Café']
];
type Props={value:string;onChange:(value:string)=>void;label:string;placeholder?:string;disabled?:boolean;maxLength?:number;multiline?:boolean;id?:string};
export default function EmojiField({value,onChange,label,placeholder,disabled,maxLength=4000,multiline,id}:Props){
 const [open,setOpen]=useState(false),uid=useId();
 const input=useRef<HTMLInputElement|HTMLTextAreaElement|null>(null),root=useRef<HTMLDivElement>(null),toggle=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
 const insert=(emoji:string)=>{const el=input.current,start=el?.selectionStart??value.length,end=el?.selectionEnd??start;const next=value.slice(0,start)+emoji+value.slice(end);if(next.length>maxLength)return;onChange(next);setOpen(false);requestAnimationFrame(()=>{el?.focus();el?.setSelectionRange(start+emoji.length,start+emoji.length);});};
 const props={id,'aria-label':label,placeholder,disabled,maxLength,value,onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>onChange(event.target.value)};
 return <div ref={root} className="emoji-field" onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);toggle.current?.focus();}else if(open&&e.target!==input.current)e.stopPropagation();}}>
  {open&&<div id={uid} className="emoji-picker" role="group" aria-label="Choisir un émoji">{emojis.map(([emoji,name])=><button type="button" key={emoji} aria-label={name} title={name} disabled={value.length-(input.current?.selectionEnd??0)+(input.current?.selectionStart??0)+emoji.length>maxLength} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(emoji)}>{emoji}</button>)}</div>}
  {multiline?<textarea {...props} ref={el=>{input.current=el;}}/>:<input {...props} ref={el=>{input.current=el;}}/>}
  <button type="button" ref={toggle} className="emoji-toggle" aria-label="Ajouter un émoji" aria-expanded={open} aria-controls={open?uid:undefined} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={event=>{setOpen(o=>!o);if(!open&&event.detail===0)requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('.emoji-picker button:not(:disabled)')?.focus());}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14c1.7 2.7 6.3 2.7 8 0"/><path d="M9 9h.01M15 9h.01" strokeWidth="3"/></svg></button>
 </div>;
}