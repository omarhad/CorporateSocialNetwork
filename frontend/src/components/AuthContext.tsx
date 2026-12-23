import {createContext, ReactNode, useContext, useState, useEffect, useCallback} from 'react';
import { User, AuthContextData } from '../config/types';
import AuthService from '../services/AuthService';
import axios from 'axios';

interface AuthProviderProps {
    children: ReactNode;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(localStorage.getItem('token'));

    const login = (token: string, user: User) => {
        localStorage.setItem('token', token);
        setUser(user);
        setToken(token);
    };

    const logout = useCallback(() => {
        localStorage.removeItem('token');
        setUser(null);
        setToken(null);
    }, []);

    useEffect(() => {
        if (!token || user) return;
        let active = true;
        AuthService.me().then(profile => { if (active) setUser(profile); })
          .catch(error => { if (active && axios.isAxiosError(error) && error.response?.status === 401) logout(); });
        return () => { active = false; };
    }, [token, user, logout]);

    return (
        <AuthContext.Provider value={{ user, token, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
