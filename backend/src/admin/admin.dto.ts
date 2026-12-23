import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
export const contentKinds = ['revue','lignes','stories','commentaires'] as const;
export type AdminContentKind = typeof contentKinds[number];
export class AdminPageDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @ValidateIf((_, value) => value !== undefined) @IsString() @MaxLength(100) search?: string;
}
export class AdminContentPageDto extends AdminPageDto { @IsIn(contentKinds) kind: AdminContentKind; }
export class AdminUserPatchDto {
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isAdmin?: boolean;
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isActive?: boolean;
}
