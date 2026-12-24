import {
  IsDefined,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';

export class ChangePasswordDto {
  @IsString()
  @IsDefined()
  @MinLength(1, { message: 'Enter your current password' })
  currentPassword: string;

  @IsString()
  @IsDefined()
  @MinLength(8, { message: 'Use at least 8 characters' })
  @MaxLength(64, { message: 'Use at most 64 characters' })
  password: string;

  @IsString()
  @IsDefined()
  @IsIn([makeId(10)], {
    message: 'The passwords are not the same',
  })
  @ValidateIf((o) => o.password !== o.repeatPassword)
  repeatPassword: string;
}
