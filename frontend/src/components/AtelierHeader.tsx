import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import GroupomaniaBrand from './GroupomaniaBrand';
import MemberAvatar from './MemberAvatar';

export type AtelierView='revue'|'lignes'|'stories';
const slots:AtelierView[]=['revue','lignes','stories'];
const labels=['Revue','Lignes','Stories'];
const composeLabels=['Annonce','Discussion','Vidéo'];

export default function AtelierHeader({view,onView,onCreate,guest=false}:{
 view?:AtelierView;onView?:(view:AtelierView)=>void;onCreate?:()=>void;guest?:boolean;
}){
 const {user,logout}=useAuth();
 const navigate=useNavigate();
 const {pathname}=useLocation();
 const go=(next:AtelierView)=>onView?onView(next):navigate(next==='revue'?'/':'/?view='+next);
 const compose=()=>onCreate?onCreate():navigate('/?compose=1');
 const action=composeLabels[view?slots.indexOf(view):0];
 return <header className="atelier-header"><div className={'shell bar atelier-bar'+(guest?' guest-bar':'')+(user?.isAdmin&&!guest?' admin-bar':'')}>
  <GroupomaniaBrand/>
  {guest?<span className="mono auth-header-label">Le réseau social de ton équipe</span>:<>
   <nav aria-label="Navigation principale">{slots.map((item,index)=><button className="navbtn" key={item} aria-pressed={item===view} onClick={()=>go(item)}><b>0{index+1}</b>{labels[index]}</button>)}</nav>
   <div className="tools">
    <button className="cta feed-compose" aria-label={action} onClick={compose}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg><span>{action}</span></button>
    <Link className="member-directory-link" to="/users" aria-label="Annuaire" aria-current={pathname==='/users'?'page':undefined}><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="9" cy="7" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/></svg><span>Annuaire</span></Link>
    {user?.isAdmin&&<Link className="member-admin-link" to="/admin" aria-label="Administration" title="Administration" aria-current={pathname==='/admin'?'page':undefined}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6l-9-4Z"/><path d="m8 12 3 3 5-6"/></svg></Link>}
    <Link className="member-profile-link" to="/profile" aria-label="Mon profil" aria-current={pathname==='/profile'?'page':undefined}><MemberAvatar member={user??undefined}/></Link>
    <button className="member-logout" aria-label="Déconnexion" onClick={logout}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 4H4v16h6m4-13 5 5-5 5m-6-5h11"/></svg><span>Déconnexion</span></button>
   </div>
  </>}
 </div></header>;
}
