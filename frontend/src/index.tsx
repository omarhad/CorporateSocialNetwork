import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './interaction-motion.css';

if (!sessionStorage.getItem('groupomania-demo-started')) { localStorage.setItem('groupomania-portfolio-token','local-demo-only'); sessionStorage.setItem('groupomania-demo-started','1'); }
const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
