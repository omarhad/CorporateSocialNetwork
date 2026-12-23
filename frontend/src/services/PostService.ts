import api from '../config/api';
import { Post, CreatePostPayload, UpdatePostPayload } from '../config/types';

const PostService = {
    async toggleLike(id: string): Promise<void> {
        await api.post('/like/post/' + encodeURIComponent(id));
    },

    async fetchPosts(space: "REVUE" | "LINES" = "REVUE"): Promise<Post[]> {
        const response = await api.get<Post[]>('/post', { params: { space } });
        return response.data;
    },

    async createPost(payload: CreatePostPayload, space: "REVUE" | "LINES" = "REVUE"): Promise<Post> {
        try {
            const response = await api.post<Post>('/post', payload, { params: { space } });
            return response.data;
        } catch (error) {
            throw new Error('Failed to create post');
        }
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
        try {
            const response = await api.get<Post>(`/post/${id}`);
            return response.data;
        } catch (error) {
            throw new Error('Failed to fetch post by id');
        }
    },
};

export default PostService;
