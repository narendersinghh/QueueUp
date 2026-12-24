import {
  IsDefined,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AcceptInviteDto {
  // only when the invitation is not for one address
  @IsOptional()
  @IsEmail({}, { message: 'Enter a valid email' })
  email?: string;

  // not for someone who has an account already
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsString()
  @IsDefined()
  @MinLength(3)
  @MaxLength(64)
  password: string;
}
