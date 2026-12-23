export interface AvatarMetadata {
    avatarMimeType?: string | null;
    avatarUpdatedAt?: string | null;
}

export interface User extends AvatarMetadata {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    birthdate: string;
    position: string;
    location: string;
    isAdmin: boolean;
}

export interface Image {
    mimeType?: string | null;
    id: string;
    url: string;
    post: number;
}

export type DirectoryMember = Pick<User, 'id' | 'firstName' | 'lastName' | 'avatarMimeType' | 'avatarUpdatedAt'>;

type Member = DirectoryMember;

export interface MessageReaction {userId:string;emoji:string}
export interface Comment {
    reactions?:MessageReaction[];
    replyToId?: string | null;
    replyToRoot?: boolean;
    id: string;
    content: string;
    createdAt: string;
    updatedAt: string;
    author: Member;
    post: number;
    likes: Member[];
}

export interface Post {
    reactions?:MessageReaction[];
    id: string;
    content: string;
    createdAt: string;
    updatedAt: string;
    author: Member;
    likes: Member[];
    comments: Comment[];
    _count?: {comments:number};
    images: Image[];
}

export interface CreatePostPayload {
    content: string;
    images?: { url: string }[];
}

export interface UpdatePostPayload {
    content?: string;
    images?: { id?: string; url: string }[];
}

export interface LoginPayload {
    email: string;
    password: string;
}

export interface SignupPayload {
    inviteToken?: string;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    birthdate?: string;
    position?: string;
    location?: string;
}

export interface UpdateProfilePayload {
    firstName?: string;
    lastName?: string;
    birthdate?: string | null;
    position?: string | null;
    location?: string | null;
}

export interface CreateCommentPayload {
    replyToId?: string;
    content: string;
}

export interface UpdateCommentPayload {
    content?: string;
}

export interface AuthContextData {
    user: User | null;
    token: string | null;
    login: (token: string, user: User) => void;
    logout: () => void;
    replaceUser: (user: User) => void;
    restoreError: boolean;
    retry: () => void;
}
