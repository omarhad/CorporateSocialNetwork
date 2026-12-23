import PrivateRoute from './components/PrivateRoute';
import DocumentScrollbar from './components/DocumentScrollbar';
import React, { useLayoutEffect, lazy, Suspense } from 'react';
import { HashRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
const UserList = lazy(() => import('./pages/UserList'));
const Home = lazy(() => import('./pages/Home'));
const Profile = lazy(() => import('./pages/Profile'));
const Admin = lazy(() => import('./pages/Admin'));
import { AuthProvider } from './components/AuthContext';
const LoginPage = lazy(() => import('./pages/LoginPage'));


// A new screen begins at its top before painting. Opening a composer or
// toggling local content is not navigation and must not interrupt reading.
function ScreenPosition() {
 const { pathname, search } = useLocation();
 const view = new URLSearchParams(search).get('view') ?? 'revue';
 useLayoutEffect(() => {
  if (window.scrollY || window.scrollX) window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
 }, [pathname, view]);
 return null;
}

const App: React.FC = () => (
  <AuthProvider><Router><ScreenPosition/><div className="demo-notice" role="note">DÉMO PORTFOLIO · Données fictives · Actions temporaires, sans serveur. Ne saisis aucune donnée personnelle.</div><div className="App" id="groupomania-content"><Suspense fallback={<div role="status" aria-live="polite">Chargement…</div>}><Routes>
   <Route element={<PrivateRoute />}>
    <Route path="/" element={<Home />} />
    <Route path="/profile" element={<Profile />} />
    <Route path="/users" element={<UserList />} />
    <Route path="/admin" element={<Admin />} />
   </Route>
   <Route path="/login" element={<LoginPage />} />
   <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense></div><DocumentScrollbar/></Router></AuthProvider>
);
export default App;
