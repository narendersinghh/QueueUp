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
  @IsDefined()
  @IsEmail()
  @ValidateIf((o) => o.sendEmail)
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

  // the clients they work for, empty = every client. The invite is kept in a
  // cookie, more would not fit
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  customerIds?: string[];
}
