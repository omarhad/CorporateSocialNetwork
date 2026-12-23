import {useNavigate} from 'react-router-dom';
import {useAuth} from '../components/AuthContext';
import AtelierHeader from '../components/AtelierHeader';
import AuthService from '../services/AuthService';
import '../components/atelier.css';
export default function LoginPage(){
 const {login}=useAuth();const navigate=useNavigate();
 const enter=async()=>{const {token,user}=await AuthService.login({email:'demo@demo.invalid',password:''});login(token,user);navigate('/');};
 return <div className="atelier-original auth-page" data-mode={0}><AtelierHeader guest/><main className="shell auth-layout"><section className="auth-editorial"><span className="mono rubric">GROUPOMANIA / PORTFOLIO</span><h1><em>#</em> Retrouver<br/>le fil.</h1><p>Découvre les trois espaces complémentaires du réseau social interne.</p></section><section className="auth-card"><div className="auth-intro"><span className="mono">DÉMONSTRATION</span><h2>Explore librement.</h2><p>Aucun compte réel, aucune connexion à un serveur. Les changements sont temporaires et privés dans ce navigateur.</p></div><button className="cta" type="button" onClick={()=>void enter()}>Entrer dans la démo</button></section></main></div>;
}
