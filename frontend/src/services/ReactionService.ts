import api from '../config/api';
const ReactionService={
 set:async(type:'post'|'comment',id:string,emoji:string,active:boolean)=>(await api.put('/like/reaction/'+type+'/'+encodeURIComponent(id),{emoji,active})).data,
};
export default ReactionService;