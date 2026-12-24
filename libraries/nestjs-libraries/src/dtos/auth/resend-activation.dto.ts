import { IsDefined, IsEmail, IsString } from 'class-validator';

export class ResendActivationDto {
  @IsString()
  @IsDefined()
  @IsEmail({}, { message: 'Enter a valid email' })
  email: string;
}

