import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  firstName?: string;
  @IsOptional()
  @IsString()
  lastName?: string;
  @IsOptional()
  @IsDateString()
  birthdate?: string;
  @IsOptional()
  @IsString()
  position?: string;
  @IsOptional()
  @IsString()
  location?: string;
}
