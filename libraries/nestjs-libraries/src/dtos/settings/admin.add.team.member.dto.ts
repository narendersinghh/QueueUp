import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import { TeamRole } from '@prisma/client';

export class AdminAddTeamMemberDto {
  @IsDefined()
  @IsEmail({}, { message: 'Enter a valid email' })
  email: string;

  @IsString()
  @IsIn(['USER', 'ADMIN'])
  role: string;

  // graphic designer and / or content creator, only for the role USER
  @IsOptional()
  @IsArray()
  @IsIn(Object.values(TeamRole), { each: true })
  teamRoles?: TeamRole[];

  // the clients they work for, empty = every client
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  customerIds?: string[];
}
