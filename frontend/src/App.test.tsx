import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import PostService from './services/PostService';
import AuthService from './services/AuthService';
import CommentService from './services/CommentService';
import { Post } from './config/types';

jest.mock('./services/PostService', () => ({ fetchPosts: jest.fn(), createPost: jest.fn(), toggleLike: jest.fn() }));
jest.mock('./services/AuthService', () => ({ me: jest.fn().mockResolvedValue(null) }));
jest.mock('./services/CommentService', () => ({ createComment: jest.fn() }));
jest.mock('./services/StoryService', () => ({ list: jest.fn().mockResolvedValue([]) }));
jest.mock('axios', () => ({ isAxiosError: () => false }));
beforeEach(() => { jest.mocked(AuthService.me).mockImplementation(async () => ({ id: "m1", email: "demo@example.invalid", firstName: "Camille", lastName: "Demo", birthdate: "", position: "", location: "", isAdmin: false })); });
afterEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    jest.clearAllMocks();
});

test('anonymous visitors must sign in before loading the feed', async () => {
    render(<App />);
    expect(await screen.findByRole('tab', { name: 'Login' })).toBeInTheDocument();
    expect(PostService.fetchPosts).not.toHaveBeenCalled();
});

test('shows an empty feed and signs out', async () => {
    localStorage.setItem('token', 'test');
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByText(/Aucune publication/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Déconnexion'));
    expect(localStorage.getItem('token')).toBeNull();
    expect(await screen.findByRole('tab', { name: 'Login' })).toBeInTheDocument();
});

test('distinguishes a failed request from an empty feed', async () => {
    localStorage.setItem('token', 'test');
    jest.mocked(PostService.fetchPosts).mockRejectedValue(new Error('offline'));
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible');
});


test('Revue opens its own discussion and persists replies', async () => {
    localStorage.setItem('token', 'test');
    const author = { id: 'm1', firstName: 'Camille', lastName: 'Demo' };
    const post: Post = {
        id: 'p1', content: 'Annonce d’équipe', createdAt: '2026-12-23T09:00:00Z',
        updatedAt: '2026-12-23T09:00:00Z', author, likes: [], images: [], comments: [],
    };
    jest.mocked(PostService.fetchPosts).mockResolvedValue([post]);
    jest.mocked(PostService.createPost).mockResolvedValue(post);
    jest.mocked(PostService.toggleLike).mockResolvedValue();
    jest.mocked(CommentService.createComment).mockResolvedValue({
        id: 'c1', content: 'Merci !', createdAt: '2026-12-23T09:10:00Z',
        updatedAt: '2026-12-23T09:10:00Z', author, post: 1, likes: [],
    });
    render(<App />);
    expect(await screen.findByText('Annonce d’équipe')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annonce' }));
    fireEvent.change(screen.getByLabelText('Que souhaites-tu partager ?'), { target: { value: 'Nouvelle annonce' } });
    fireEvent.click(screen.getByRole('button', { name: /Publier/ }));
    await waitFor(() => expect(PostService.createPost).toHaveBeenCalledWith({ content: 'Nouvelle annonce' }));
    await waitFor(() => expect(screen.queryByLabelText('Que souhaites-tu partager ?')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir la discussion/ }));
    expect(await screen.findByLabelText('Ta réponse')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Ta réponse'), { target: { value: 'Merci !' } });
    const button = screen.getByRole('button', { name: /Répondre/ });
    await screen.findByRole('button', { name: /Répondre/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(CommentService.createComment).toHaveBeenCalledWith('p1', { content: 'Merci !' }));
    await waitFor(() => expect(button).toBeDisabled());
});
