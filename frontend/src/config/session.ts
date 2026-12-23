// The API always uses this tab's authenticated identity, never an asynchronously changed shared token.
let activeToken:string|null=null;
export const getSessionToken=()=>activeToken;
const listeners=new Set<()=>void>();
export const subscribeSessionChange=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export const setSessionToken=(token:string|null)=>{if(activeToken===token)return;activeToken=token;listeners.forEach(listener=>listener());};
export const sessionExpired=(token:string|null)=>{if(token&&token===activeToken)window.dispatchEvent(new CustomEvent('atelier-auth-expired',{detail:token}));};
