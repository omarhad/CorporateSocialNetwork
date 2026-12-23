import {
  IsOptional,
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsString, MinLength, MaxLength, Matches,
} from 'class-validator';

export class SignupDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(12)
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  inviteToken?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  firstName: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  lastName: string;

  @IsOptional()
  @IsDateString()
  birthdate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  position?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;
}
