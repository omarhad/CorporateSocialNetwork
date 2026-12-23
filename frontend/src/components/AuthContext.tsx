import {createContext, ReactNode, useContext, useState, useEffect, useCallback, useRef} from 'react';
import { User, AuthContextData } from '../config/types';
import AuthService from '../services/AuthService';
import {getSessionToken,setSessionToken} from '../config/session';
import axios from 'axios';

interface AuthProviderProps { children: ReactNode; }
const AuthContext = createContext<AuthContextData>({} as AuthContextData);
export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const [user,setUser]=useState<User|null>(null);
    const [token,setToken]=useState<string|null>(()=>{const value=localStorage.getItem('groupomania-portfolio-token');setSessionToken(value);return value;});
    const [restoreError,setRestoreError]=useState(false);
    const [attempt,setAttempt]=useState(0);
    const mounted=useRef(true);
    useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
    const clear=useCallback((removeShared:boolean)=>{
      const previous=getSessionToken();setSessionToken(null);
      if(removeShared&&localStorage.getItem('groupomania-portfolio-token')===previous)localStorage.removeItem('groupomania-portfolio-token');
      setUser(null);setToken(null);setRestoreError(false);
    },[]);
    const login=(nextToken:string,profile:User)=>{
      if(!mounted.current)return;
      setSessionToken(nextToken);localStorage.setItem('groupomania-portfolio-token',nextToken);
      setRestoreError(false);setUser(profile);setToken(nextToken);
    };
    const logout=useCallback(()=>clear(true),[clear]);
    const retry=useCallback(()=>{setRestoreError(false);setAttempt(n=>n+1);},[]);
    useEffect(()=>{
      if(!token||user)return;
      let active=true;
      AuthService.me().then(profile=>{if(active&&getSessionToken()===token){if(profile)setUser(profile);else setRestoreError(true);}})
        .catch(error=>{if(!active||getSessionToken()!==token)return;if(axios.isAxiosError(error)&&error.response?.status===401)clear(true);else setRestoreError(true);});
      return()=>{active=false;};
    },[token,user,clear,attempt]);
    useEffect(()=>{
      const expired=(event:Event)=>{if((event as CustomEvent<string>).detail===getSessionToken())clear(true);};
      const changed=(event:StorageEvent)=>{if((event.key==='groupomania-portfolio-token'||event.key===null)&&getSessionToken()&&event.newValue!==getSessionToken())clear(false);};
      window.addEventListener('atelier-auth-expired',expired);window.addEventListener('storage',changed);
      return()=>{window.removeEventListener('atelier-auth-expired',expired);window.removeEventListener('storage',changed);};
    },[clear]);
    const replaceUser=(profile:User)=>setUser(old=>old?.id===profile.id?profile:old);
    return <AuthContext.Provider value={{user,token,login,logout,replaceUser,restoreError,retry}}>{children}</AuthContext.Provider>;
};
