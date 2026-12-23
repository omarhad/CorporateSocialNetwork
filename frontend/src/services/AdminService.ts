import api from '../config/api';
import { AvatarMetadata } from '../config/types';

export type ContentKind='revue'|'lignes'|'stories'|'commentaires';
export interface AdminOverview { users:number; admins:number; activeUsers:number; disabledUsers:number; posts:number; discussions:number; stories:number; comments:number; }
export interface AdminActivityDay { date:string; posts:number; discussions:number; stories:number; comments:number; }
export interface AdminActivity { timezone:string; from:string; to:string; days:AdminActivityDay[]; }
export interface AdminMember extends AvatarMetadata { id:string; email:string; firstName:string; lastName:string; isAdmin:boolean; isActive:boolean; }
export interface AdminContent { id:string; title?:string|null; content?:string|null; createdAt:string; author:{id:string;firstName:string;lastName:string}; commentCount:number; source?:'revue'|'lignes'|'stories'; }
export interface PreviewComment {id:string;content:string;createdAt:string;author:AdminContent['author']}
export interface AdminPreview {
 kind:'revue'|'lignes'|'stories';target:PreviewComment|null;
 post:{id:string;content:string;createdAt:string;author:AdminContent['author'];images:{id:string;url:string;mimeType:string|null}[];comments:PreviewComment[];_count:{comments:number}}|null;
 story:{id:string;title:string;caption:string;createdAt:string;author:AdminContent['author'];mimeType:string|null;demoIndex:number|null;comments:PreviewComment[];_count:{comments:number}}|null;
}
export interface AdminAudit { id:string; action:string; targetId:string|null; actorId:string|null; actor?:{id:string;firstName:string;lastName:string}|null; createdAt:string; detail:unknown; }
export interface AdminPage<T> { items:T[]; total:number; page:number; pageSize:number; }
const AdminService={
 overview:async()=>(await api.get<AdminOverview>('/admin/overview')).data,
 activity:async()=>(await api.get<AdminActivity>('/admin/activity')).data,
 users:async(search:string,page:number)=>(await api.get<AdminPage<AdminMember>>('/admin/users',{params:{search,page}})).data,
 updateUser:async(id:string,patch:Partial<Pick<AdminMember,'isAdmin'|'isActive'>>)=>(await api.patch<AdminMember>('/admin/users/'+encodeURIComponent(id),patch)).data,
 content:async(kind:ContentKind,search:string,page:number)=>(await api.get<AdminPage<AdminContent>>('/admin/content',{params:{kind,search,page}})).data,
 preview:async(kind:ContentKind,id:string,page=1)=>(await api.get<AdminPreview>('/admin/content/'+kind+'/'+encodeURIComponent(id),{params:{page}})).data,
 removeContent:async(kind:ContentKind,id:string)=>(await api.delete('/admin/content/'+kind+'/'+encodeURIComponent(id))).data,
 audit:async(page:number)=>(await api.get<AdminPage<AdminAudit>>('/admin/audit',{params:{page}})).data
};
export default AdminService;
