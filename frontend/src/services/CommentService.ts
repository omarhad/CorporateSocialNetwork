import api from '../config/api';
import { Comment, CreateCommentPayload, UpdateCommentPayload } from '../config/types';

const CommentService = {
    async fetchComments(postId: string,before?:string): Promise<Comment[]> {
        const response = await api.get<Comment[]>(`/comments/${encodeURIComponent(postId)}`,{params:{limit:50,...(before?{before}:{})}});
        return response.data;
    },

    async createComment(postId: string, payload: CreateCommentPayload): Promise<Comment> {
        const response = await api.post<Comment>('/comments', { ...payload, postId });
        return response.data;
    },

    async updateComment(commentId: string, payload: UpdateCommentPayload): Promise<Comment> {
        const response = await api.put<Comment>(`/comments/${commentId}`, payload);
        return response.data;
    },

    async deleteComment(commentId: string): Promise<void> {
        await api.delete(`/comments/${commentId}`);
    },
};

export default CommentService;
