import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { TeamRole } from '@prisma/client';

export class AddTeamMemberDto {
  // without it anyone with the link can join, once
  @IsDefined()
  @IsEmail({}, { message: 'Enter a valid email' })
  @ValidateIf((o) => o.sendEmail || !!o.email)
  email: string;

  @IsString()
  @IsIn(['USER', 'ADMIN'])
  role: string;

  @IsDefined()
  @IsBoolean()
  sendEmail: boolean;

  // graphic designer and / or content creator, only for the role USER
  @IsOptional()
  @IsArray()
  @IsIn(Object.values(TeamRole), { each: true })
  teamRoles?: TeamRole[];

  // the clients they work for, empty = every client
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  customerIds?: string[];
}
