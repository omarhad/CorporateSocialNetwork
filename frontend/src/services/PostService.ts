import api from '../config/api';
import { Post, CreatePostPayload, UpdatePostPayload } from '../config/types';

const PostService = {
    async toggleLike(id: string,active:boolean): Promise<void> {
        await api.put('/like/post/' + encodeURIComponent(id),{active});
    },

    async fetchPosts(space: "REVUE" | "LINES" = "REVUE", before?: string): Promise<Post[]> {
        const response = await api.get<Post[]>('/post', { params: { space, commentsLimit:50, limit:100, ...(before?{before}:{}) } });
        return response.data;
    },

    async mentions(ids:string[],since:number):Promise<string[]> {
        return (await api.get<{postIds:string[]}>('/post/mentions',{params:{ids:ids.join(','),since:new Date(since).toISOString()}})).data.postIds;
    },

    async createPost(payload: CreatePostPayload, space: "REVUE" | "LINES" = "REVUE"): Promise<Post> {
        try {
            const response = await api.post<Post>('/post', payload, { params: { space } });
            return response.data;
        } catch (error) {
            throw new Error('Failed to create post');
        }
    },

    async createPostWithPhotos(payload: CreatePostPayload, photos: File[]): Promise<Post> {
        const form = new FormData();
        form.append('content', payload.content);
        photos.forEach(photo => form.append('images', photo));
        const response = await api.post<Post>('/post', form, { params: { space:'REVUE' }, headers: { 'Content-Type': 'multipart/form-data' } });
        return response.data;
    },

    async getImage(id: string,signal?:AbortSignal): Promise<Blob> {
        return (await api.get<Blob>('/post/image/'+encodeURIComponent(id), {responseType:'blob',signal})).data;
    },

    async updatePost(id: string, payload: UpdatePostPayload): Promise<Post> {
        try {
            const response = await api.put<Post>(`/post/${id}`, payload);
            return response.data;
        } catch (error) {
            throw new Error('Failed to update post');
        }
    },

    async deletePost(id: string): Promise<void> {
        try {
            await api.delete(`/post/${id}`);
        } catch (error) {
            throw new Error('Failed to delete post');
        }
    },

    async fetchPostById(id: string): Promise<Post> {
        return (await api.get<Post>(`/post/${encodeURIComponent(id)}`)).data;
    },
};

export default PostService;
