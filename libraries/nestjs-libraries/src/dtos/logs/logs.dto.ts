import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

// long client payloads are cut instead of refused, so the report still lands
const truncate =
  (max: number) =>
  ({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.slice(0, max) : value;

export class LogsSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  activityRetentionDays?: number;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  errorRetentionDays?: number;
}

class LogsPageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  @IsOptional()
  @IsIn(['org', 'all'])
  scope?: 'org' | 'all';
}

export class ActivityLogQueryDto extends LogsPageDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}

export class ErrorLogFiltersDto {
  @IsOptional()
  @IsIn(['open', 'resolved', 'all'])
  status?: 'open' | 'resolved' | 'all';

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  level?: string;

  @IsOptional()
  @IsString()
  q?: string;

  // bulk-filter only, "all" is honoured for instance admins only
  @IsOptional()
  @IsIn(['org', 'all'])
  scope?: 'org' | 'all';
}

export class ErrorLogQueryDto extends LogsPageDto {
  @IsOptional()
  @IsIn(['open', 'resolved', 'all'])
  status?: 'open' | 'resolved' | 'all';

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  level?: string;

  @IsOptional()
  @IsString()
  q?: string;

  // export only: comma separated ids of the selected rows
  @IsOptional()
  @IsString()
  ids?: string;
}

export class ErrorLogBulkDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  ids: string[];

  @IsIn(['resolve', 'reopen', 'delete'])
  action: 'resolve' | 'reopen' | 'delete';
}

export class ErrorLogBulkFilterDto {
  @IsIn(['resolve', 'reopen', 'delete'])
  action: 'resolve' | 'reopen' | 'delete';

  @IsDefined()
  @ValidateNested()
  @Type(() => ErrorLogFiltersDto)
  filters: ErrorLogFiltersDto;
}

export class ClientErrorDto {
  @IsString()
  @IsDefined()
  @Transform(truncate(2000))
  message: string;

  @IsOptional()
  @IsString()
  @Transform(truncate(20000))
  stack?: string;

  @IsOptional()
  @IsString()
  @Transform(truncate(2000))
  url?: string;

  @IsOptional()
  @IsString()
  @Transform(truncate(20000))
  componentStack?: string;

  @IsOptional()
  @IsIn(['error', 'warning'])
  level?: 'error' | 'warning';

  @IsOptional()
  @IsIn(['frontend'])
  source?: 'frontend';

  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown>;
}
