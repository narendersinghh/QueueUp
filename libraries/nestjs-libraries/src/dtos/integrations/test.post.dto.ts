import { IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { MediaDto } from '@gitroom/nestjs-libraries/dtos/media/media.dto';

export class TestPostDto {
  // An image of the media library to attach, the test post is text-only
  // without it
  @IsOptional()
  @ValidateNested()
  @Type(() => MediaDto)
  media?: MediaDto;
}
