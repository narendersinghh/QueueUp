import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdaterSettingsDto {
  @Transform(trim)
  @IsString()
  @MaxLength(140)
  @Matches(/^[A-Za-z0-9-]+\/(?!\.+$)[A-Za-z0-9._-]+$/, {
    message: 'The repository must look like owner/name',
  })
  repo: string;

  @IsIn(['commit', 'release'])
  mode: 'commit' | 'release';

  // a git branch name, without the characters git does not allow
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(/^(?![./]|.*\/\.|.*\.\.|.*\/$|.*\.lock$)[A-Za-z0-9._\/-]+$/, {
    message: 'The branch name is not valid',
  })
  branch: string;

  @IsBoolean()
  includePrereleases: boolean;

  @IsBoolean()
  autoCheck: boolean;

  // empty keeps the saved token
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  @Matches(/^[A-Za-z0-9_]*$/, {
    message: 'The token can only contain letters, numbers and underscores',
  })
  token?: string;

  @IsOptional()
  @IsBoolean()
  removeToken?: boolean;
}

export class UpdaterStatusDto {
  @IsOptional()
  @IsString()
  refresh?: string;
}
