import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AtelierHeader from './AtelierHeader';
import './atelier.css';

export default function MemberLayout({children}:{children:ReactNode}) {
 return <div className="atelier-original member-page" data-mode={0}>
  <AtelierHeader/>
  <main className="shell member-main"><Link className="member-back" to="/">← Retour à l’accueil</Link>{children}</main>
 </div>;
}
