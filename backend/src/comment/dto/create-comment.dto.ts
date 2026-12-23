import { IsNotEmpty, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  content: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  postId: string;

  @ValidateIf((_,value)=>value!==undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  replyToId?: string;
}
