import { Prisma } from '@prisma/client';
import { memberSelect } from '../user/user.select';
export const reactionSelect={select:{userId:true,emoji:true},orderBy:[{emoji:'asc' as const},{userId:'asc' as const}]} as const;
export const commentInclude={author:{select:memberSelect},likes:{select:memberSelect},reactions:{select:{userId:true,emoji:true},orderBy:[{emoji:'asc' as const},{userId:'asc' as const}]}} satisfies Prisma.CommentInclude;
export const postInclude={author:{select:memberSelect},likes:{select:memberSelect},reactions:{select:{userId:true,emoji:true},orderBy:[{emoji:'asc' as const},{userId:'asc' as const}]},images:{select:{id:true,url:true,postId:true,mimeType:true}},_count:{select:{comments:true}},comments:{orderBy:[{createdAt:'desc' as const},{id:'desc' as const}],take:50,include:commentInclude}} satisfies Prisma.PostInclude;
