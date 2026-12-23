import api from './api';
import {setSessionToken} from './session';
import {AxiosAdapter} from 'axios';
const original=api.defaults.adapter;
afterEach(()=>{api.defaults.adapter=original;setSessionToken(null);});
test('request token is captured synchronously before another login microtask',async()=>{
 const captured:string[]=[];
 api.defaults.adapter=((config)=>{captured.push(String(config.headers.Authorization));return Promise.resolve({data:{},status:200,statusText:'OK',headers:{},config});}) as AxiosAdapter;
 setSessionToken('identity-a');const request=api.get('/user');setSessionToken('identity-b');await request;
 expect(captured).toEqual(['Bearer identity-a']);
});
test('relative requests without an active session remove inherited Authorization',async()=>{
 api.defaults.adapter=((config)=>Promise.resolve({data:config.headers.Authorization,status:200,statusText:'OK',headers:{},config})) as AxiosAdapter;
 setSessionToken(null);expect((await api.get('/user',{headers:{Authorization:'Bearer stale'}})).data).toBeUndefined();
});
test('an absolute URL cannot attach a private session token',async()=>{
 let called=false;api.defaults.adapter=((config)=>{called=true;return Promise.resolve({data:{},status:200,statusText:'OK',headers:{},config});}) as AxiosAdapter;
 setSessionToken('identity-a');await expect(api.get('https://example.invalid/path')).rejects.toThrow('relative paths');expect(called).toBe(false);
});
