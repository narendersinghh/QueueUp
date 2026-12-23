import { IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class AiSettingsDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  @Matches(/^sk-[A-Za-z0-9_-]{16,}$/, {
    message: 'This is not an OpenAI key, it starts with sk-',
  })
  key: string;
}
