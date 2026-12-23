import { useEffect, useState } from 'react';
import AdminService, { AdminActivity, AdminActivityDay } from '../services/AdminService';
import './activity-chart.css';

const series = [
  {key:'posts',label:'Publications Revue',color:'var(--activity-revue)'},
  {key:'discussions',label:'Discussions Lignes',color:'var(--activity-lignes)'},
  {key:'stories',label:'Stories',color:'var(--activity-stories)'},
  {key:'comments',label:'Commentaires',color:'var(--activity-comments)'},
] as const;
function dayDate(value:string){return new Date(value+'T12:00:00Z');}
function shortDate(value:string){return dayDate(value).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',timeZone:'UTC'});}
function longDate(value:string){return dayDate(value).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});}
function count(value:number){return value.toLocaleString('fr-FR');}
function total(day:AdminActivityDay){return series.reduce((sum,item)=>sum+day[item.key],0);}
function description(day:AdminActivityDay){return longDate(day.date)+' : '+series.map(s=>s.label+' '+count(day[s.key])).join(', ');}
function maxScale(days:AdminActivityDay[]){
  const largest=Math.max(0,...days.map(total));
  const order=10**Math.floor(Math.log10(Math.max(1,largest/4)));
  const step=Math.max(1,Math.ceil(largest/4/order)*order);
  return step*4;
}
export function ActivityChart({data}:{data:AdminActivity}){
  const [picked,setPicked]=useState(data.to);
  const selected=data.days.find(day=>day.date===picked)??data.days[data.days.length-1];
  if(!selected)return <p>Aucune période disponible.</p>;
  const max=maxScale(data.days);
  const grandTotal=data.days.reduce((sum,day)=>sum+total(day),0);
  return <figure className="activity-figure" aria-labelledby="activity-chart-title">
    <figcaption className="activity-period">Du {longDate(data.from)} au {longDate(data.to)} inclus · Heure de Paris</figcaption>
    <ul className="activity-legend" aria-label="Légende des séries">
      {series.map(item=><li key={item.key}><span aria-hidden="true" style={{background:item.color}}/>{item.label}</li>)}
    </ul>
    <div className="activity-total"><strong>{count(grandTotal)}</strong> {grandTotal===1?'création':'créations'} sur la période</div>
    <div className="activity-chart" aria-label="Activité quotidienne sur les 14 derniers jours">
      <div className="activity-axis" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i}>{count(max*(4-i)/4)}</span>)}</div>
      <div className="activity-plot">
        <div className="activity-gridlines" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i}/>)}</div>
        {data.days.map((day,index)=><button type="button" key={day.date} className={'activity-day'+(day.date===selected.date?' activity-picked':'')} aria-label={description(day)} aria-pressed={day.date===selected.date} title={description(day)} onClick={()=>setPicked(day.date)}>
          <span className="activity-column" aria-hidden="true">
            {series.map(item=>day[item.key]>0?<span key={item.key} className="activity-segment" style={{height:(day[item.key]/max*100)+'%',background:item.color}}/>:null)}
            {total(day)===0&&<span className="activity-zero"/>}
          </span>
          <span className={'activity-date'+(index%2===0||index===13?' activity-date-desktop':'')+(index%4===0||index===13?' activity-date-mobile':'')} aria-hidden="true">{shortDate(day.date)}</span>
        </button>)}
      </div>
    </div>
    <div className="activity-detail">
      <label>Afficher les chiffres du jour<select value={selected.date} onChange={event=>setPicked(event.target.value)} aria-label="Choisir le jour">
        {data.days.map(day=><option key={day.date} value={day.date}>{longDate(day.date)}</option>)}
      </select></label>
      <dl aria-label={'Détail du '+longDate(selected.date)}>{series.map(item=><div key={item.key}><dt><span style={{background:item.color}} aria-hidden="true"/>{item.label}</dt><dd>{count(selected[item.key])}</dd></div>)}</dl>
    </div>
    {grandTotal===0&&<p className="activity-none">Aucune création pendant ces 14 jours.</p>}
    <p className="activity-footnote">Les compteurs correspondent aux contenus encore présents dans la base, regroupés par jour de création. Le jour en cours est partiel.</p>
  </figure>;
}
export default function ActivitySection({revision=0}:{revision?:number}){
  const [data,setData]=useState<AdminActivity|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;setError(false);setData(null);
    AdminService.activity().then(value=>{if(live)setData(value);}).catch(()=>{if(live)setError(true);});
    return()=>{live=false;};
  },[revision,retry]);
  return <section className="activity-card" aria-labelledby="activity-chart-title">
    <h2 id="activity-chart-title">Activité des 14 derniers jours</h2>
    {error?<div role="alert" className="activity-error"><p>Impossible de charger l'activité.</p><button className="cta" onClick={()=>setRetry(n=>n+1)}>Réessayer</button></div>:data?<ActivityChart data={data}/>:<p role="status">Chargement de l'activité…</p>}
  </section>;
}
