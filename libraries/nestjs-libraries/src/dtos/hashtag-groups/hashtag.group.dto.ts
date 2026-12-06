import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  MAX_HASHTAGS,
  normalizeHashtags,
} from '@gitroom/helpers/utils/hashtags';

export class HashtagGroupDto {
  @IsString()
  @IsDefined()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(100)
  name: string;

  // a list or a text, saved as unique valid hashtags
  @IsDefined()
  @Transform(({ value }) =>
    typeof value === 'string' || Array.isArray(value)
      ? normalizeHashtags(value)
      : value
  )
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, { message: 'Add at least one valid hashtag' })
  @ArrayMaxSize(MAX_HASHTAGS, {
    message: `A group can have up to ${MAX_HASHTAGS} hashtags`,
  })
  hashtags: string[];

  // empty means the group is for all the customers
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value || undefined)
  customerId?: string;
}

export class HashtagGroupListDto {
  @IsOptional()
  @IsString()
  customer?: string;
}
