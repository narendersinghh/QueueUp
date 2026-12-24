import {
  IsDefined,
  IsEmail,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class ChangeEmailDto {
  @IsDefined()
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @IsString()
  @IsDefined()
  @MinLength(1, { message: 'Enter your current password' })
  currentPassword: string;
}

export class ConfirmEmailDto {
  @IsString()
  @IsDefined()
  @Matches(/^\d{6}$/, { message: 'Enter the 6 digits from the email' })
  code: string;
}
