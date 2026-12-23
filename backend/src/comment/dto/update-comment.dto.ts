import { IsString, Matches, MaxLength } from 'class-validator';

export class UpdateCommentDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(4000)
  content: string;
}
