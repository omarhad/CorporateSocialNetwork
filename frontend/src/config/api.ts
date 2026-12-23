import axios from 'axios';
import {getSessionToken,sessionExpired} from './session';

const api = axios.create({
    baseURL: process.env.REACT_APP_API_URL,
    headers: {'Content-Type': 'application/json'}
});
api.interceptors.request.use(config=>{
    const token=getSessionToken();
    if(!config.url?.startsWith('/')||config.url.startsWith('//')||config.url.includes('\\'))throw Error('Only same API relative paths are allowed');
    if(token)config.headers.Authorization='Bearer '+token;else config.headers.delete('Authorization');
    return config;
},error=>{throw error;},{synchronous:true});
api.interceptors.response.use(response=>response,error=>{
    const token=getSessionToken();
    const authorization=error.config?.headers?.Authorization;
    if(error.response?.status===401 && token && authorization==='Bearer '+token &&
        !/\/auth\/(login|signup)$/.test(error.config?.url??'')){
        sessionExpired(token);
    }
    return Promise.reject(error);
});
export default api;
