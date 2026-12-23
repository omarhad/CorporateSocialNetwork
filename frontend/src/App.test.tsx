import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import PostService from './services/PostService';
import AuthService from './services/AuthService';
import StoryService from './services/StoryService';
import CommentService from './services/CommentService';
import { Post } from './config/types';

jest.mock('./services/PostService', () => ({ fetchPosts: jest.fn(), createPost: jest.fn(), createPostWithPhotos: jest.fn(), toggleLike: jest.fn() }));
jest.mock('./services/AuthService', () => ({ me: jest.fn().mockResolvedValue(null), login:jest.fn(), signup:jest.fn() }));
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
    expect(await screen.findByRole('tab', { name: /Connexion/ })).toBeInTheDocument();
    expect(PostService.fetchPosts).not.toHaveBeenCalled();
});

test('shows an empty feed and signs out', async () => {
    localStorage.setItem('token', 'test');
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByText(/Aucune publication/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Déconnexion'));
    expect(localStorage.getItem('token')).toBeNull();
    expect(await screen.findByRole('tab', { name: /Connexion/ })).toBeInTheDocument();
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

test('photo composer accepts a drop, clipboard image, and removes an attachment', async () => {
    localStorage.setItem('token', 'test');
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(file => 'blob:' + (file as File).name);
    URL.revokeObjectURL = jest.fn();
    try {
        render(<App />);
        await screen.findByText(/Aucune publication/);
        fireEvent.click(screen.getByRole('button', {name:'Annonce'}));
        const first=new File(['a'],'one.png',{type:'image/png'});
        const second=new File(['b'],'two.png',{type:'image/png'});
        const zone=screen.getByText('Ajouter des photos',{exact:false}).closest('label')!;
        fireEvent.drop(zone,{dataTransfer:{files:[first]}});
        expect(await screen.findByAltText('Aperçu 1')).toBeInTheDocument();
        fireEvent.paste(screen.getByLabelText('Que souhaites-tu partager ?'),{clipboardData:{files:[second]}});
        expect(await screen.findByAltText('Aperçu 2')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button',{name:'Retirer la photo 1'}));
        await waitFor(()=>expect(screen.queryByAltText('Aperçu 2')).not.toBeInTheDocument());
        jest.mocked(PostService.createPostWithPhotos).mockResolvedValue({} as Post);
        fireEvent.click(screen.getByRole('button',{name:/Publier/}));
        await waitFor(()=>expect(PostService.createPostWithPhotos).toHaveBeenCalledWith({content:''},[second]));
        await waitFor(()=>expect(screen.queryByLabelText('Que souhaites-tu partager ?')).not.toBeInTheDocument());
    } finally { URL.createObjectURL=previousCreate; URL.revokeObjectURL=previousRevoke; }
});

test('Stories exposes and filters saved videos', async()=>{
    localStorage.setItem('token','test');
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    const original=window.matchMedia;
    window.matchMedia=jest.fn().mockReturnValue({matches:false});
    const author={id:'m1',firstName:'Camille',lastName:'Demo'};
    jest.mocked(StoryService.list).mockResolvedValue(['s1','s2'].map((id,index)=>({
        id,title:'Story '+(index+1),caption:'Démo',createdAt:'2026-12-23T09:00:00Z',mimeType:null,demoIndex:null,author,comments:[],likes:[]
    })));
    try {
        render(<App />);
        await screen.findByText(/Aucune publication/);
        fireEvent.click(screen.getByRole('button',{name:/03 Stories/}));
        await screen.findByRole('button',{name:/Story 1 Camille/});
        fireEvent.click(screen.getByRole('button',{name:'Garder',exact:true}));
        fireEvent.click(screen.getAllByRole('button',{name:'Gardées (1)',exact:true})[0]);
        expect(screen.getByRole('button',{name:/Story 1 Camille/})).toBeInTheDocument();
        expect(screen.queryByRole('button',{name:/Story 2 Camille/})).not.toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button',{name:'Toutes',exact:true})[0]);
        expect(screen.getByRole('button',{name:/Story 2 Camille/})).toBeInTheDocument();
    } finally {window.matchMedia=original;}
});

test('the redesigned connection submits credentials and opens Atelier', async()=>{
    const user={id:'m1',email:'qa@demo.invalid',firstName:'QA',lastName:'Demo',birthdate:'',position:'',location:'',isAdmin:false};
    jest.mocked(AuthService.login).mockResolvedValue({user,token:'test'});
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    render(<App/>);
    await screen.findByRole('tab',{name:/Connexion/});
    fireEvent.change(screen.getByLabelText('Adresse e-mail'),{target:{value:'qa@demo.invalid'}});
    fireEvent.change(screen.getByLabelText('Mot de passe',{exact:true}),{target:{value:'test-password'}});
    fireEvent.click(screen.getByRole('button',{name:'Se connecter'}));
    await screen.findByText(/Aucune publication/);
    expect(AuthService.login).toHaveBeenCalledWith({email:'qa@demo.invalid',password:'test-password'});
});
test('the redesigned signup protects the confirmation and submits a valid account',async()=>{
    const user={id:'m1',email:'qa@demo.invalid',firstName:'QA',lastName:'Demo',birthdate:'',position:'',location:'',isAdmin:false};
    jest.mocked(AuthService.signup).mockResolvedValue({user,token:'test'});
    jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
    render(<App/>);
    fireEvent.click(await screen.findByRole('tab',{name:/Inscription/}));
    fireEvent.change(screen.getByLabelText('Prénom'),{target:{value:'QA'}});
    fireEvent.change(screen.getByLabelText('Nom',{exact:true}),{target:{value:'Demo'}});
    fireEvent.change(screen.getByLabelText('Adresse e-mail'),{target:{value:'qa@demo.invalid'}});
    fireEvent.change(screen.getByLabelText('Mot de passe',{exact:true}),{target:{value:'test-password'}});
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'),{target:{value:'bad-confirmation'}});
    fireEvent.click(screen.getByRole('button',{name:/Créer mon compte/}));
    expect(await screen.findByRole('alert')).toHaveTextContent('ne correspondent pas');
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'),{target:{value:'test-password'}});
    fireEvent.click(screen.getByRole('button',{name:/Créer mon compte/}));
    await screen.findByText(/Aucune publication/);
    expect(AuthService.signup).toHaveBeenCalledWith(expect.objectContaining({firstName:'QA',lastName:'Demo',email:'qa@demo.invalid',password:'test-password'}));
});

test('Lignes supports twenty wires in a five-wire viewport and independent toggles', async () => {
    localStorage.setItem('token','test');
    const author={id:'m1',firstName:'Camille',lastName:'Demo'};
    const lines:Post[]=Array.from({length:20},(_,i)=>({
        id:'lane-'+i,content:'Discussion '+i,createdAt:'2026-12-23T09:00:00Z',
        updatedAt:'2026-12-23T09:00:00Z',author,comments:[],likes:[],images:[],
    }));
    jest.mocked(PostService.fetchPosts).mockResolvedValue(lines);
    const {container}=render(<App/>);
    fireEvent.click(await screen.findByRole('button',{name:/Lignes/}));
    const filter=(i:number)=>screen.getByRole('button',{name:'Discussion '+i,exact:true});
    const tracks=()=>new Set(Array.from(container.querySelectorAll('.wires path'),path=>path.getAttribute('data-track-id')));
    await waitFor(()=>expect(tracks().size).toBe(20));
    const weave=container.querySelector<HTMLElement>('.weave')!;
    expect(weave.style.getPropertyValue('--network')).toBe('120px');
    expect(container.querySelector<SVGElement>('.wires')!.style.width).toBe('480px');
    fireEvent.click(filter(0));
    fireEvent.click(filter(3));
    expect(filter(0)).toHaveAttribute('aria-pressed','false');
    expect(filter(3)).toHaveAttribute('aria-pressed','false');
    expect(tracks().size).toBe(18);
    expect(tracks().has('lane-0')).toBe(false);
    expect(weave.style.getPropertyValue('--network')).toBe('120px');
    fireEvent.click(filter(0));
    expect(tracks().size).toBe(19);
    expect(filter(0)).toHaveAttribute('aria-pressed','true');
    expect(filter(3)).toHaveAttribute('aria-pressed','false');
    fireEvent.click(screen.getByRole('button',{name:/Masquer les trac/}));
    expect(container.querySelector('.wireViewport')).not.toBeInTheDocument();
    expect(weave.style.getPropertyValue('--network')).toBe('0px');
    Array.from({length:20},(_,i)=>i).filter(i=>i!==3).forEach(i=>fireEvent.click(filter(i)));
    expect(container.querySelector('.junction.noSelection')).toBeInTheDocument();
    expect(screen.queryByText('Aucune discussion affichée')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Afficher toutes les discussions'}));
    expect(container.querySelector('.junction')).toBeInTheDocument();
    expect(filter(3)).toHaveAttribute('aria-pressed','true');
});