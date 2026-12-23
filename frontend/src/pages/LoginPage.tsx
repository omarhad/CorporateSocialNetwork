import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthService from '../services/AuthService';
import { useAuth } from '../components/AuthContext';
import AtelierHeader from '../components/AtelierHeader';
import '../components/atelier.css';

export default function LoginPage() {
 const [mode,setMode]=useState<'login'|'signup'>('login');
 const [firstName,setFirstName]=useState('');
 const [lastName,setLastName]=useState('');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [inviteToken,setInviteToken]=useState('');
 const [birthdate,setBirthdate]=useState('');
 const [position,setPosition]=useState('');
 const [location,setLocation]=useState('');
 const [visible,setVisible]=useState(false);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const navigate=useNavigate();
 const {login}=useAuth();
 const signup=mode==='signup';
 const choose=(value:'login'|'signup')=>{if(busy)return;setMode(value);setError('');setConfirmation('');};
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(busy)return;setError('');
  if(signup&&(password.length<12||new Blob([password]).size>72)){setError('Choisis un mot de passe de 12 caractères minimum et 72 octets maximum.');return;}
  if(signup&&password!==confirmation){setError('Les mots de passe ne correspondent pas.');return;}
  setBusy(true);
  try{
   const response=signup?await AuthService.signup({firstName:firstName.trim(),lastName:lastName.trim(),email:email.trim(),password,birthdate:birthdate||undefined,position:position.trim()||undefined,location:location.trim()||undefined,...(inviteToken.trim()?{inviteToken:inviteToken.trim()}:{})}):await AuthService.login({email:email.trim(),password});
   login(response.token,response.user);navigate('/');
  }catch{
   setError(signup?'Inscription impossible. Vérifie les informations ou utilise une autre adresse.':'Adresse e-mail ou mot de passe incorrect.');
  }finally{setBusy(false);}
 };
 return <div className="atelier-original auth-page" data-mode={0}>
  <AtelierHeader guest/>
  <main className="shell auth-layout">
   <section className="auth-editorial" aria-label="Bienvenue"><span className="mono rubric">RÉSEAU SOCIAL / 01</span><h1><em>#</em> Retrouver<br/>le fil.</h1><p>Les annonces, les échanges et les coulisses de ton équipe. Un espace pour rester au courant et reprendre la conversation.</p><figure><img src="/atelier-assets/atelier.jpg" alt="Un atelier de sérigraphie et une affiche Forme"/><figcaption className="mono">GROUPOMANIA · LES ÉCHANGES DU QUOTIDIEN</figcaption></figure></section>
   <section className="auth-card" aria-label={signup?'Inscription':'Connexion'}>
    <div className="auth-tabs" role="tablist" aria-label="Connexion ou inscription" onKeyDown={event=>{if(busy||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();const next=event.key==="Home"?"login":event.key==="End"?"signup":signup?"login":"signup";choose(next);document.getElementById("tab-"+next)?.focus();}}>
     <button id="tab-login" role="tab" tabIndex={signup?-1:0} disabled={busy} aria-selected={!signup} aria-controls="auth-form" onClick={()=>choose('login')}>01 &nbsp; Connexion</button>
     <button id="tab-signup" role="tab" tabIndex={signup?0:-1} disabled={busy} aria-selected={signup} aria-controls="auth-form" onClick={()=>choose('signup')}>02 &nbsp; Inscription</button>
    </div>
    <div className="auth-intro"><span className="mono">{signup?'REJOINDRE GROUPOMANIA':'ACCÈS MEMBRE'}</span><h2>{signup?'Bienvenue.':'Content de te revoir.'}</h2><p>{signup?'Crée ton compte pour participer aux échanges.':'Connecte-toi pour retrouver tes discussions.'}</p></div>
    <form id="auth-form" role="tabpanel" aria-labelledby={signup?'tab-signup':'tab-login'} onSubmit={submit} className="auth-form">
     {error&&<p role="alert" className="errorBox">{error}</p>}
     {signup&&<div className="auth-fields"><label>Prénom<input value={firstName} onChange={event=>setFirstName(event.target.value)} autoComplete="given-name" required/></label><label>Nom<input value={lastName} onChange={event=>setLastName(event.target.value)} autoComplete="family-name" required/></label></div>}
     <label>Adresse e-mail<input type="email" name="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="nom@exemple.fr" required/></label>
     <label>Mot de passe<input type={visible?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} value={password} onChange={event=>setPassword(event.target.value)} placeholder="••••••••" required/></label>
     {signup&&<small>12 caractères minimum, 72 octets maximum.</small>}{signup&&<label>Confirmer le mot de passe<input type={visible?'text':'password'} name="confirmation" autoComplete="new-password" value={confirmation} onChange={event=>setConfirmation(event.target.value)} required/></label>}
     <label className="auth-show"><input type="checkbox" checked={visible} onChange={event=>setVisible(event.target.checked)}/> Afficher {signup?'les mots de passe':'le mot de passe'}</label>
     {signup&&<label>Code d’invitation (si demandé)<input maxLength={128} value={inviteToken} onChange={event=>setInviteToken(event.target.value)} autoComplete="off"/></label>}{signup&&<details className="auth-optional"><summary>Plus de détails (facultatif)</summary><div className="auth-fields"><label>Poste<input value={position} onChange={event=>setPosition(event.target.value)} autoComplete="organization-title"/></label><label>Ville<input value={location} onChange={event=>setLocation(event.target.value)} autoComplete="address-level2"/></label></div><label>Date de naissance<input type="date" value={birthdate} onChange={event=>setBirthdate(event.target.value)} autoComplete="bday"/></label></details>}
     <button type="submit" className="cta auth-submit" disabled={busy}>{busy?'Un instant…':signup?'Créer mon compte':'Se connecter'} <span aria-hidden="true">↗</span></button>
    </form>
    <p className="auth-switch">{signup?'Tu as déjà un compte ?':'Pas encore de compte ?'} <button disabled={busy} onClick={()=>choose(signup?'login':'signup')}>{signup?'Se connecter':'Créer un compte'}</button></p>
   </section>
  </main>
  <footer className="shell auth-footer"><span className="mono">GROUPOMANIA / RÉSEAU SOCIAL</span><span>Un projet pour retrouver le contexte de chaque échange.</span></footer>
 </div>;
}
