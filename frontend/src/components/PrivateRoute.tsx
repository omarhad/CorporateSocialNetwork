import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext';
import AtelierHeader from './AtelierHeader';
import './atelier.css';

export default function PrivateRoute(){
 const {token,user,restoreError,retry,logout}=useAuth();
 if(!token)return <Navigate to="/login" replace/>;
 if(!user)return <div className="atelier-original auth-page" data-mode={0}><AtelierHeader guest/><main className="shell member-main"><div className="formBox">{restoreError?<><p role="alert">Impossible de restaurer ta session. Vérifie la connexion.</p><button className="cta" onClick={retry}>Réessayer</button><button type="button" onClick={logout}>Se reconnecter</button></>:<p role="status">Vérification de la session…</p>}</div></main></div>;
 return <Outlet/>;
}
