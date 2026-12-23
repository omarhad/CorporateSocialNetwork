import { IsDateString, IsOptional, IsString, MaxLength, Matches, ValidateIf } from 'class-validator';

export class UpdateUserDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  @Matches(/\S/)
  firstName?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  @Matches(/\S/)
  lastName?: string;
  @IsOptional()
  @IsDateString()
  birthdate?: string | null;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  position?: string | null;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string | null;
}
