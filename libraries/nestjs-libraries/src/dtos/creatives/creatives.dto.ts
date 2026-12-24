import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CreativeStatus } from '@prisma/client';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreativesQueryDto {
  @ValidateIf((o) => !!o.status)
  @IsIn(Object.values(CreativeStatus))
  status?: CreativeStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customer?: string;

  // the ones the person created or is assigned to
  @IsOptional()
  @IsString()
  mine?: string;

  // with mine: also the requests nobody has yet, and the ones the person made
  // a version of
  @IsOptional()
  @IsString()
  unassigned?: string;

  // the due date has passed and it is not approved yet
  @IsOptional()
  @IsString()
  overdue?: string;

  // the last changed first when it's left out
  @ValidateIf((o) => !!o.sort)
  @IsIn(['dueDate', 'publishDate'])
  sort?: 'dueDate' | 'publishDate';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  page?: number;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

// only the id, the path and the rest are read from the media library
export class CreativeMediaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string;
}

export class CreativeVersionDto {
  // left out = as in the current version
  @IsOptional()
  @IsString()
  @MaxLength(100000)
  content?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreativeMediaDto)
  media?: CreativeMediaDto[];

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CreateCreativeDto extends CreativeVersionDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  brief?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerId?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  channelIds: string[];

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsDateString()
  publishDate?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  assigneeIds?: string[];
}

// a field that is left out is not changed, null clears it
export class UpdateCreativeDto {
  @Transform(trim)
  @ValidateIf((o) => o.title !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  brief?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerId?: string | null;

  @ValidateIf((o) => o.channelIds !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  channelIds?: string[];

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsDateString()
  publishDate?: string | null;

  @ValidateIf((o) => o.assigneeIds !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  assigneeIds?: string[];
}

// their content is a caption that is written already, files are not read
export class CreativeRequestsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateCreativeDto)
  requests: CreateCreativeDto[];
}

export class CreativesSettingsDto {
  // 0 = the files are never deleted
  @IsInt()
  @Min(0)
  @Max(3650)
  retentionDays: number;
}

export class CreativeCommentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  message: string;

  // a pin: the image and the place on it, from 0 to 1
  @IsOptional()
  @IsInt()
  @Min(0)
  mediaIndex?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  x?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  y?: number;
}

export class CreativeChangesDto extends CreativeCommentDto {
  // the version that was looked at
  @IsInt()
  version: number;
}

export class ApproveCreativeDto {
  @IsInt()
  version: number;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  message?: string;
}

export class CreativeSendDto {
  @IsInt()
  version: number;
}

// The client's page, the name is what the client typed
export class ClientApproveDto {
  @IsInt()
  version: number;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class ClientChangesDto extends CreativeChangesDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class CreativeScheduledDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  postId: string;
}

export class CreativeClientDto {
  @Transform(trim)
  @ValidateIf((o) => !!o.website)
  @IsUrl()
  @MaxLength(500)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  about?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  brandNotes?: string;
}
