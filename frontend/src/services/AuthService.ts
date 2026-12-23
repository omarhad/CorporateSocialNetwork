import api from '../config/api';
import { LoginPayload, SignupPayload, User } from '../config/types';

const AuthService = {
    async me(): Promise<User> { const response=await api.get<User>('/auth/me'); return response.data; },
    async login(payload: LoginPayload): Promise<{ token: string; user: User }> {
        const response = await api.post<{ token: string; user: User }>('/auth/login', payload);
        return response.data;
    },

    async signup(payload: SignupPayload): Promise<{ token: string; user: User }> {
        const response = await api.post<{ token: string; user: User }>('/auth/signup', payload);
        return response.data;
    },
};

export default AuthService;
