import { IsOptional, IsString, MaxLength } from 'class-validator';

export class OrganizationLogoDto {
  // a picture of the media library, empty = no logo
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mediaId?: string | null;
}
