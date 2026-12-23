import api from '../config/api';
import { User } from '../config/types';
type Member = Pick<User,'id'|'firstName'|'lastName'|'avatarMimeType'|'avatarUpdatedAt'>;
export interface StoryComment { id:string; content:string; createdAt:string; author:Member }
export interface Story { id:string; title:string; caption:string; createdAt:string; mimeType:string|null; demoIndex:number|null; author:Member; comments:StoryComment[]; likes:{userId:string}[]; saved?:boolean; _count?:{comments:number} }
const StoryService={
 async list(before?:string){return (await api.get<Story[]>('/stories',{params:{limit:20,...(before?{before}:{})}})).data;},
 async listSaved(before?:string){return (await api.get<Story[]>('/stories/saved',{params:{limit:20,...(before?{before}:{})}})).data;},
 async save(id:string,active:boolean){return (await api.put<{saved:boolean}>('/stories/'+encodeURIComponent(id)+'/saved',{active})).data;},
 async media(id:string,signal?:AbortSignal){return (await api.get<Blob>('/stories/'+encodeURIComponent(id)+'/media',{responseType:'blob',signal})).data;},
 async publish(file:File,title:string,caption:string){const body=new FormData();body.append('video',file);body.append('title',title);body.append('caption',caption);return (await api.post<Story>('/stories',body,{headers:{'Content-Type':'multipart/form-data'}})).data;},
 async comments(id:string,before?:string){return (await api.get<StoryComment[]>('/stories/'+encodeURIComponent(id)+'/comments',{params:{limit:50,...(before?{before}:{})}})).data;},
 async comment(id:string,content:string){return (await api.post<StoryComment>('/stories/'+encodeURIComponent(id)+'/comment',{content})).data;},
 async like(id:string,active:boolean){return (await api.put<{liked:boolean}>('/stories/'+encodeURIComponent(id)+'/like',{active})).data;},
};
export default StoryService;
