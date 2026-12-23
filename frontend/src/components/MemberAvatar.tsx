import { DirectoryMember } from '../config/types';
import {usePrivateMedia,useMediaVisibility} from './privateMedia';

export default function MemberAvatar({member}:{member?:DirectoryMember}){
 const {ref,visible}=useMediaVisibility();
 const {url}=usePrivateMedia({kind:'avatar',id:member?.avatarMimeType?member.id:null,revision:member?.avatarUpdatedAt??member?.avatarMimeType,enabled:visible});
 const initials=member?((member.firstName[0]||'')+(member.lastName[0]||'')):'G';
 return <span ref={ref} className="avatar memberAvatar" aria-hidden="true">{url?<img className="memberAvatarImage" src={url} alt=""/>:initials}</span>;
}