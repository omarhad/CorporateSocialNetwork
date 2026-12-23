import { MAX_POST_PHOTOS } from '../post-limits';
import { ArrayMaxSize, IsArray, ValidateIf, IsString, Matches, MaxLength } from 'class-validator';

export class CreatePostDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(20000)
  content?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_POST_PHOTOS)
  @IsString({ each: true })
  @Matches(/^\/atelier-assets\/[a-zA-Z0-9._-]+$/, { each: true })
  images?: string[];
}
