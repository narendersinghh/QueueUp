import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

// the client filter for the files that belong to no client
export const NO_CLIENT = 'none';

export const mediaTypeFilters = [
  'image',
  'image-static',
  'video',
  'document',
] as const;
export type MediaTypeFilter = (typeof mediaTypeFilters)[number];

export class MediaFiltersDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  integration?: string;

  @ValidateIf((o) => !!o.type)
  @IsIn(mediaTypeFilters)
  type?: MediaTypeFilter;
}

export class MediaCustomerDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  ids: string[];

  // null for no client
  @ValidateIf((o) => o.customerId !== null)
  @IsString()
  @MaxLength(100)
  customerId: string | null;
}
