import api from '../config/api';
import { User, UpdateProfilePayload, DirectoryMember } from '../config/types';

const UserService = {
    async getAvatar(userId:string,signal?:AbortSignal):Promise<Blob>{
        return (await api.get<Blob>('/user/avatar/'+encodeURIComponent(userId),{responseType:'blob',signal})).data;
    },
    async updateAvatar(file:File):Promise<User>{
        const body=new FormData();body.append('avatar',file);
        return (await api.put<User>('/user/avatar',body,{headers:{'Content-Type':'multipart/form-data'}})).data;
    },
    async deleteAvatar():Promise<User>{return (await api.delete<User>('/user/avatar')).data;},
    async getUserProfile(userId: string): Promise<User> {
        return (await api.get<User>('/user/profile', { params: { id:userId } })).data;
    },
    async updateProfile(userId: string, payload: UpdateProfilePayload): Promise<User> {
        return (await api.put<User>('/user/profile',payload,{params:{id:userId}})).data;
    },
    async deleteProfile(userId: string): Promise<void> {
        await api.delete('/user/profile',{params:{id:userId}});
    },
    async getUsers(search="",before?:string): Promise<DirectoryMember[]> {
        return (await api.get<DirectoryMember[]>('/user',{params:{limit:50,search,...(before?{before}:{})}})).data;
    },
};
export default UserService;
