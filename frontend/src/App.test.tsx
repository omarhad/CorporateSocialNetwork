import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import App from './App';
import {getSessionToken} from './config/session';
import {connectLines} from './services/LineStream';
import PostService from './services/PostService';
import AuthService from './services/AuthService';
import StoryService from './services/StoryService';
import CommentService from './services/CommentService';
import { Post } from './config/types';
import UserService from './services/UserService';
import { mergeNewest, mergePage, mergeComments } from './components/postPaging';
import { buildWirePaths, buildWireWindow } from './components/wirePaths';

jest.mock('./services/AdminService',()=>({overview:jest.fn(),users:jest.fn(),updateUser:jest.fn(),content:jest.fn(),removeContent:jest.fn(),audit:jest.fn()}));
jest.mock('./services/PostService', () => ({ fetchPosts: jest.fn(), fetchPostById:jest.fn(), mentions:jest.fn(), createPost: jest.fn(), createPostWithPhotos: jest.fn(), toggleLike: jest.fn(), getImage:jest.fn() }));
jest.mock('./services/UserService',()=>({getUsers:jest.fn(),updateProfile:jest.fn(),getAvatar:jest.fn(),updateAvatar:jest.fn(),deleteAvatar:jest.fn()}));
jest.mock('./services/AuthService', () => ({ me: jest.fn().mockResolvedValue(null), login:jest.fn(), signup:jest.fn() }));
jest.mock('./services/LineStream',()=>({connectLines:jest.fn().mockResolvedValue(undefined)}));
jest.mock('./services/CommentService', () => ({ createComment: jest.fn(), fetchComments:jest.fn() }));
jest.mock('./services/StoryService', () => ({ list: jest.fn().mockResolvedValue([]), listSaved:jest.fn().mockResolvedValue([]), save:jest.fn().mockResolvedValue({saved:true}), like:jest.fn(), comment:jest.fn(), publish:jest.fn(), media:jest.fn() }));
jest.mock('./services/ReactionService',()=>({set:jest.fn()}));
jest.mock('axios', () => ({ isAxiosError: () => false }));
beforeEach(() => { jest.mocked(PostService.mentions).mockResolvedValue([]);jest.mocked(AuthService.me).mockImplementation(async () => ({ id: "m1", email: "demo@example.invalid", firstName: "Camille", lastName: "Demo", birthdate: "", position: "", location: "", isAdmin: false })); });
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
    const thread=screen.getByRole('button', { name: /Ouvrir la discussion/ });
    expect(await screen.findByLabelText('Ta réponse')).toBeVisible();
    fireEvent.click(thread);expect(thread).toHaveAttribute('aria-expanded','false');expect(screen.getByLabelText('Ta réponse')).toBeDisabled();
    fireEvent.click(thread);expect(thread).toHaveAttribute('aria-expanded','true');expect(screen.getByLabelText('Ta réponse')).toBeVisible();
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
    jest.mocked(StoryService.listSaved).mockResolvedValue([]);jest.mocked(StoryService.save).mockResolvedValue({saved:true});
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
        fireEvent.click(screen.getByRole('button',{name:'Garder'}));
        fireEvent.click((await screen.findAllByRole('button',{name:'Gardées (1)'}))[0]);
        expect(screen.getByRole('button',{name:/Story 1 Camille/})).toBeInTheDocument();
        expect(screen.queryByRole('button',{name:/Story 2 Camille/})).not.toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button',{name:'Toutes'})[0]);
        expect(screen.getByRole('button',{name:/Story 2 Camille/})).toBeInTheDocument();
    } finally {window.matchMedia=original;}
});

test('the redesigned connection submits credentials and opens Groupomania', async()=>{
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
    const filter=(i:number)=>screen.getByRole('button',{name:'Discussion '+i});
    const tracks=()=>new Set(Array.from(container.querySelectorAll('.wires path'),path=>path.getAttribute('data-track-id')));
    await waitFor(()=>expect(tracks().size).toBe(20));
    expect(container.querySelectorAll('.wires path').length).toBeLessThanOrEqual(40);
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

test('a single filtered Revue announcement exposes every stored photo inline and keeps comments',async()=>{
 localStorage.setItem('token','test');
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const post:Post={id:'with-photos',content:'Annonce avec cinq photos',createdAt:'2026-12-23T09:00:00Z',updatedAt:'2026-12-23T09:00:00Z',author,comments:[],likes:[],images:Array.from({length:5},(_,i)=>({id:'photo-'+i,url:'',post:1,mimeType:'image/png'}))};
 jest.mocked(PostService.fetchPosts).mockResolvedValue([post]);
 jest.mocked(PostService.getImage).mockImplementation(async id=>new Blob([id],{type:'image/png'}));
 const previousCreate=URL.createObjectURL,previousRevoke=URL.revokeObjectURL;
 URL.createObjectURL=jest.fn(()=> 'blob:photo');URL.revokeObjectURL=jest.fn();
 try{
  const mounted=render(<App/>);
  const pictures=await screen.findAllByAltText(/Photo [1-5] de la publication/);
  expect(pictures).toHaveLength(5);
  expect(screen.getByLabelText('Ta réponse')).toBeInTheDocument();
  expect(PostService.getImage).toHaveBeenCalledTimes(5);
  mounted.unmount();
 }finally{URL.createObjectURL=previousCreate;URL.revokeObjectURL=previousRevoke;}
});

test('owner profile displays and saves only the current authenticated member',async()=>{
 localStorage.setItem('token','test');
 window.history.replaceState({},'','/profile');
 jest.mocked(UserService.updateProfile).mockResolvedValue({id:'m1',email:'demo@example.invalid',firstName:'Camille',lastName:'Demo',birthdate:'',position:'Architecte',location:'',isAdmin:false});
 render(<App/>);
 fireEvent.change(await screen.findByLabelText('Poste'),{target:{value:'Architecte'}});
 fireEvent.click(screen.getByRole('button',{name:'Enregistrer mon profil'}));
 await screen.findByText('Profil enregistré.');
 expect(UserService.updateProfile).toHaveBeenCalledWith('m1',expect.objectContaining({position:'Architecte'}));
 expect(screen.getByText('Architecte')).toBeInTheDocument();
});

test('directory only exposes member names, even if an old server returns more fields',async()=>{
 localStorage.setItem('token','test');
 window.history.replaceState({},'','/users');
 const leaked={id:'m2',firstName:'Alex',lastName:'Autre',email:'private@example.invalid',birthdate:'2000-01-01',position:'Private'};
 jest.mocked(UserService.getUsers).mockResolvedValue([{id:'m1',firstName:'Camille',lastName:'Demo'},leaked]);
 render(<App/>);
 expect(await screen.findByText('Alex Autre')).toBeInTheDocument();
 expect(screen.queryByText('private@example.invalid')).not.toBeInTheDocument();
 expect(screen.queryByText('2000-01-01')).not.toBeInTheDocument();
 fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Camille'}});
 expect(screen.queryByText('Alex Autre')).not.toBeInTheDocument();
 expect(screen.getByText('Camille Demo')).toBeInTheDocument();
});

test('newest snapshot retains loaded old pages, without retaining deleted recent posts',()=>{
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const post=(i:number):Post=>({id:'p'+String(i).padStart(3,'0'),createdAt:new Date(2026,0,i+1).toISOString(),updatedAt:'',content:'Post '+i,author,images:[],likes:[],comments:[]});
 const current=Array.from({length:130},(_,i)=>post(i));
 const newest=Array.from({length:102},(_,i)=>post(i+28)).filter(p=>p.id!=='p100').concat(post(130)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,100);
 const merged=mergeNewest(current,newest);
 expect(merged.some(p=>p.id==='p000')).toBe(true);
 expect(merged.some(p=>p.id==='p100')).toBe(false);
 expect(merged.some(p=>p.id==='p130')).toBe(true);
 expect(new Set(mergePage(merged,[post(0)]).map(p=>p.id)).size).toBe(merged.length);
});

test('wire geometry retains one base and one active path per track across many messages',()=>{
 const ids=Array.from({length:20},(_,i)=>'track-'+i);
 const rows=Array.from({length:200},(_,i)=>({post:{id:ids[i%ids.length]}}));
 const paths=buildWirePaths(ids,rows);
 expect(paths).toHaveLength(20);
 expect(paths.every(path=>path.line.includes('V16000'))).toBe(true);
 expect(paths.every(path=>path.active)).toBe(true);
});


test('shared member navigation is identical across Revue, profile and directory',async()=>{
 localStorage.setItem('token','test');
 jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
 jest.mocked(UserService.getUsers).mockResolvedValue([{id:'m1',firstName:'Camille',lastName:'Demo'}]);
 const {container}=render(<App/>);
 await screen.findByText(/Aucune publication/);
 const menu=()=>Array.from(container.querySelectorAll('header .atelier-bar nav button')).map(button=>button.textContent);
 const expected=menu();
 expect(expected).toEqual(['01Revue','02Lignes','03Stories']);
 fireEvent.click(screen.getByRole('link',{name:'Mon profil'}));
 await screen.findByLabelText('Poste');expect(menu()).toEqual(expected);
 fireEvent.click(screen.getByRole('link',{name:'Annuaire'}));
 await screen.findByRole('searchbox');expect(menu()).toEqual(expected);
 fireEvent.click(screen.getByRole('button',{name:'02 Lignes'}));expect(menu()).toEqual(expected);
 expect(await screen.findByRole('button',{name:'02 Lignes'})).toHaveAttribute('aria-pressed','true');
 expect(window.location.search).toContain('view=lignes');
 fireEvent.click(screen.getByRole('link',{name:'Mon profil'}));
 await screen.findByLabelText('Poste');
 fireEvent.click(screen.getByRole('button',{name:'Annonce'}));
 expect(await screen.findByLabelText('Sujet')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Fermer la publication'}));
 expect(screen.queryByLabelText('Sujet')).not.toBeInTheDocument();
});

test('public login and signup share the guest header without member-only links',async()=>{
 const {container}=render(<App/>);
 await screen.findByRole('tab',{name:/Connexion/});
 expect(container.querySelector('header.atelier-header .guest-bar')).toBeInTheDocument();
 expect(screen.queryByRole('link',{name:'Mon profil'})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'02 Lignes'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('tab',{name:/Inscription/}));
 expect(container.querySelector('header.atelier-header .guest-bar')).toBeInTheDocument();
 expect(screen.queryByRole('link',{name:'Annuaire'})).not.toBeInTheDocument();
});


test('a leading Revue announcement keeps every photo, comments and reply inline when the right column remains',async()=>{
 localStorage.setItem('token','test');
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const lead:Post={id:'lead',content:'Annonce principale',createdAt:'2026-12-23T09:00:00Z',updatedAt:'2026-12-23T09:00:00Z',author,comments:[{id:'comment-a',content:'Commentaire déjà ouvert',createdAt:'2026-12-23T09:30:00Z',updatedAt:'2026-12-23T09:30:00Z',author,likes:[],post:1}],likes:[],images:Array.from({length:3},(_,i)=>({id:'lead-photo-'+i,url:'',post:1,mimeType:'image/png'}))};
 const other:Post={...lead,id:'other',content:'Annonce secondaire',createdAt:'2026-12-23T08:30:00Z',images:[],comments:[]};
 jest.mocked(PostService.fetchPosts).mockResolvedValue([lead,other]);
 jest.mocked(PostService.getImage).mockImplementation(async id=>new Blob([id],{type:'image/png'}));
 const previousCreate=URL.createObjectURL,previousRevoke=URL.revokeObjectURL;URL.createObjectURL=jest.fn(()=> 'blob:lead');URL.revokeObjectURL=jest.fn();
 const mounted=render(<App/>);
 try{
  expect(await screen.findByText('Commentaire déjà ouvert')).toBeInTheDocument();
  expect(screen.getByLabelText('Ta réponse')).toBeInTheDocument();
  expect(await screen.findAllByAltText(/Photo [1-3] de la publication/)).toHaveLength(3);
  expect(mounted.container.querySelector('.secondary')).toBeInTheDocument();
  const leadButton=screen.getByRole('button',{name:'Ouvrir la discussion : Annonce principale'});
  expect(leadButton).toHaveAttribute('aria-expanded','true');
  expect(leadButton.querySelector('.threadArrow')).toBeInTheDocument();
  fireEvent.click(leadButton);expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(leadButton).toHaveAttribute('aria-expanded','false');expect(leadButton.querySelector('svg path')).toHaveAttribute('d','M4 12h16m-7-7 7 7-7 7');expect(screen.getByLabelText('Ta réponse')).toBeDisabled();
  fireEvent.click(leadButton);expect(leadButton).toHaveAttribute('aria-expanded','true');expect(screen.getByLabelText('Ta réponse')).toBeVisible();
  const secondaryButton=screen.getByRole('button',{name:'Ouvrir la discussion : Annonce secondaire'});
  expect(secondaryButton).toHaveAttribute('aria-expanded','false');
  expect(secondaryButton.querySelector('svg path')).toHaveAttribute('d','M4 12h16m-7-7 7 7-7 7');
  fireEvent.click(secondaryButton);
  const dialog=await screen.findByRole('dialog',{name:'Discussion'});
  expect(within(dialog).getByLabelText('Ta réponse')).toBeInTheDocument();
  expect(within(dialog).getByRole('heading',{name:'Annonce secondaire'})).toBeInTheDocument();
  expect(screen.getByText('Commentaire déjà ouvert')).toBeInTheDocument();
  expect(secondaryButton).toHaveAttribute('aria-expanded','true');
  expect(secondaryButton.querySelector('.threadArrow')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button',{name:'Fermer'}));
  expect(secondaryButton).toHaveAttribute('aria-expanded','false');
  expect(secondaryButton.querySelector('svg path')).toHaveAttribute('d','M4 12h16m-7-7 7 7-7 7');
 }finally{mounted.unmount();URL.createObjectURL=previousCreate;URL.revokeObjectURL=previousRevoke;}
});


test('profile avatar upload updates the authenticated header and preserves an unsaved profile form',async()=>{
 localStorage.setItem('token','test');
 window.history.replaceState({},'','/profile');
 const updated={id:'m1',email:'demo@example.invalid',firstName:'Camille',lastName:'Demo',birthdate:'',position:'',location:'',isAdmin:false,avatarMimeType:'image/png',avatarUpdatedAt:'2026-12-23T09:00:00Z'};
 jest.mocked(UserService.updateAvatar).mockResolvedValue(updated);
 jest.mocked(UserService.getAvatar).mockResolvedValue(new Blob(['server'],{type:'image/png'}));
 jest.mocked(UserService.deleteAvatar).mockResolvedValue({...updated,avatarMimeType:null,avatarUpdatedAt:null});
 const previousCreate=URL.createObjectURL,previousRevoke=URL.revokeObjectURL;
 URL.createObjectURL=jest.fn(blob=>blob instanceof File?'blob:preview':'blob:server');URL.revokeObjectURL=jest.fn();
 const mounted=render(<App/>);
 try{
  fireEvent.change(await screen.findByLabelText('Poste'),{target:{value:'Brouillon non enregistré'}});
  const image=new File(['image'],'avatar.png',{type:'image/png'});
  fireEvent.change(screen.getByLabelText('Importer une photo de profil'),{target:{files:[image]}});
  expect(await screen.findByAltText('Aperçu du profil')).toHaveAttribute('src','blob:preview');
  fireEvent.click(screen.getByRole('button',{name:'Enregistrer la photo'}));
  await screen.findByText('Photo de profil enregistrée.');
  await waitFor(()=>expect(mounted.container.querySelector('.member-profile-link img')).toHaveAttribute('src','blob:server'));
  expect(UserService.updateAvatar).toHaveBeenCalledWith(image);
  expect(UserService.getAvatar).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Poste')).toHaveValue('Brouillon non enregistré');
  fireEvent.click(screen.getByRole('button',{name:'Supprimer la photo'}));expect(UserService.deleteAvatar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Confirmer la suppression'}));
  await screen.findByText('Photo de profil supprimée.');
  expect(mounted.container.querySelector('.member-profile-link img')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Poste')).toHaveValue('Brouillon non enregistré');
 }finally{mounted.unmount();URL.createObjectURL=previousCreate;URL.revokeObjectURL=previousRevoke;}
});

test('large Revue gallery keeps five previews and opens remaining photos at the sixth',async()=>{
 localStorage.setItem('token','test');
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const post:Post={id:'large-gallery',content:'Grande galerie',createdAt:'2026-12-23T09:00:00Z',updatedAt:'2026-12-23T09:00:00Z',author,comments:[],likes:[],images:Array.from({length:25},(_,i)=>({id:'photo-'+i,url:'',post:1,mimeType:'image/png'}))};
 jest.mocked(PostService.fetchPosts).mockResolvedValue([post]);
 jest.mocked(PostService.getImage).mockImplementation(async id=>new Blob([id],{type:'image/png'}));
 const previousCreate=URL.createObjectURL,previousRevoke=URL.revokeObjectURL;
 URL.createObjectURL=jest.fn(()=> 'blob:photo');URL.revokeObjectURL=jest.fn();
 try{
  const mounted=render(<App/>);
  const pictures=await screen.findAllByAltText(/Photo [1-5] de la publication/);
  expect(pictures).toHaveLength(5);
  fireEvent.click(screen.getByRole('button',{name:'Voir les 20 autres photos'}));
  expect(await screen.findByText('Photo 6 sur 25')).toBeInTheDocument();
  mounted.unmount();
 }finally{URL.createObjectURL=previousCreate;URL.revokeObjectURL=previousRevoke;}
});
test('network failure on session restore offers a retry without exposing protected content',async()=>{
 localStorage.setItem('token','test');jest.mocked(AuthService.me).mockRejectedValueOnce(Error('offline'));
 jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
 render(<App/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de restaurer');
 expect(PostService.fetchPosts).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Réessayer'}));
 expect(await screen.findByText(/Aucune publication/)).toBeInTheDocument();
});
test('a different token in another tab cannot be used with the current account identity',async()=>{
 localStorage.setItem('token','first-session');jest.mocked(PostService.fetchPosts).mockResolvedValue([]);
 render(<App/>);await screen.findByText(/Aucune publication/);
 localStorage.setItem('token','second-session');
 expect(getSessionToken()).toBe('first-session');
 act(()=>window.dispatchEvent(new StorageEvent('storage',{key:'token',oldValue:'first-session',newValue:'second-session'})));
 expect(await screen.findByRole('tab',{name:/Connexion/})).toBeInTheDocument();
 expect(getSessionToken()).toBeNull();expect(localStorage.getItem('token')).toBe('second-session');
});
test('a late initial Lignes HTTP response cannot overwrite a newer SSE snapshot',async()=>{
 localStorage.setItem('token','test');const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const post=(id:string,content:string):Post=>({id,content,createdAt:'2026-12-23T09:00:00Z',updatedAt:'2026-12-23T09:00:00Z',author,comments:[],likes:[],images:[]});
 let resolve!:(posts:Post[])=>void;
 jest.mocked(PostService.fetchPosts).mockImplementation(space=>space==='LINES'?new Promise(r=>resolve=r):Promise.resolve([]));
 let receive:Parameters<typeof connectLines>[1]|undefined;
 jest.mocked(connectLines).mockImplementation(async(_signal,callback)=>{receive=callback});
 render(<App/>);await screen.findByText(/Aucune publication/);
 fireEvent.click(screen.getByRole('button',{name:/Lignes/}));await waitFor(()=>expect(receive).toBeDefined());
 act(()=>receive!({type:'snapshot',posts:[post('p1','Message récent')]}));
 expect(await screen.findByRole('button',{name:'Message récent'})).toBeInTheDocument();
 await act(async()=>resolve([post('p2','Ancienne réponse')]));
 expect(screen.queryByRole('button',{name:'Ancienne réponse'})).not.toBeInTheDocument();
 act(()=>receive!({type:'delta',upserts:[post('p1','Message modifié')],removed:[]}));
 expect(await screen.findByRole('button',{name:'Message modifié'})).toBeInTheDocument();
});
test('virtualized graph keeps bounded paths and preserves lane ordering through prior events',()=>{
 const ids=['a','b','c'];
 const events=['a','b','a','c','b','a'].map(id=>({post:{id}}));
 const paths=buildWireWindow(ids,events,3,6);
 expect(paths).toHaveLength(3);expect(paths.every(row=>row.line.includes('V240'))).toBe(true);
 expect(paths.find(row=>row.id==='c')!.line.startsWith('M9 0')).toBe(true);
});
test('limited comments keep already loaded older comments through fresh feed snapshots',()=>{
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const comment=(n:number)=>({id:'c'+n,content:'C'+n,createdAt:new Date(2026,0,1,0,n).toISOString(),updatedAt:new Date(2026,0,1,0,n).toISOString(),author,post:1,likes:[]});
 const base:Post={id:'p',content:'Post',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',author,comments:[comment(3),comment(4)],likes:[],images:[],_count:{comments:4}};
 const current={...base,comments:mergeComments(base.comments,[comment(1),comment(2)])};
 const fresh={...base,comments:[comment(4),comment(5)],_count:{comments:5}};
 expect(mergeNewest([current],[fresh])[0].comments.map(c=>c.id)).toEqual(['c1','c2','c3','c4','c5']);
});

test('Mentions includes matches from older comments found by the server, without loading every comment',async()=>{
 localStorage.setItem('token','test');
 const author={id:'m1',firstName:'Camille',lastName:'Demo'};
 const post:Post={id:'old-mention',content:'Annonce externe',createdAt:'2026-12-23T09:00:00Z',updatedAt:'2026-12-23T09:00:00Z',author,comments:[],likes:[],images:[],_count:{comments:80}};
 jest.mocked(PostService.fetchPosts).mockResolvedValue([post]);jest.mocked(PostService.mentions).mockResolvedValue(['old-mention']);
 render(<App/>);await screen.findByText('Annonce externe');await waitFor(()=>expect(PostService.mentions).toHaveBeenCalled());
 fireEvent.click(await screen.findByRole('button',{name:/Mentions 1/}));
 expect(await screen.findByText('Annonce externe')).toBeInTheDocument();
 expect(screen.getByText('Afficher les 80 messages précédents')).toBeInTheDocument();
});
