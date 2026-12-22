import { ArrayMaxSize, IsArray, IsIn, IsString } from 'class-validator';
import { TeamRole } from '@prisma/client';

export class UpdateTeamMemberDto {
  @IsString()
  @IsIn(['USER', 'ADMIN'])
  role: 'USER' | 'ADMIN';

  // required: leaving them out must not turn a designer into a full member
  @IsArray()
  @IsIn(Object.values(TeamRole), { each: true })
  teamRoles: TeamRole[];

  // the clients they work for, empty = every client
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  customerIds: string[];
}
