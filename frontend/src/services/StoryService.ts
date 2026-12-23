import api from '../config/api';
import { User } from '../config/types';
type Member = Pick<User,'id'|'firstName'|'lastName'>;
export interface StoryComment { id:string; content:string; createdAt:string; author:Member }
export interface Story { id:string; title:string; caption:string; createdAt:string; mimeType:string|null; demoIndex:number|null; author:Member; comments:StoryComment[]; likes:{userId:string}[] }
const StoryService={
 async list(){return (await api.get<Story[]>('/stories')).data;},
 async media(id:string){return (await api.get<Blob>('/stories/'+encodeURIComponent(id)+'/media',{responseType:'blob'})).data;},
 async publish(file:File,title:string,caption:string){const body=new FormData();body.append('video',file);body.append('title',title);body.append('caption',caption);return (await api.post<Story>('/stories',body,{headers:{'Content-Type':'multipart/form-data'}})).data;},
 async comment(id:string,content:string){return (await api.post<StoryComment>('/stories/'+encodeURIComponent(id)+'/comment',{content})).data;},
 async like(id:string){return (await api.post<{liked:boolean}>('/stories/'+encodeURIComponent(id)+'/like')).data;},
};
export default StoryService;
