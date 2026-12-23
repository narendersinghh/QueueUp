import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { AI_PROVIDERS } from '@gitroom/nestjs-libraries/openai/ai.providers';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class AiServiceDto {
  @IsIn(AI_PROVIDERS.map((p) => p.id))
  provider: string;

  // services of the list have their own address
  @Trim()
  @ValidateIf((o) => o.provider === 'custom')
  @IsUrl(
    {
      require_tld: false,
      require_protocol: true,
      protocols: ['http', 'https'],
    },
    {
      message: 'Enter the whole address, for example https://ai.example.com/v1',
    }
  )
  @MaxLength(500)
  baseUrl?: string;

  // empty: keeps the key in use
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  key?: string;
}

export class AiModelsDto extends AiServiceDto {
  @IsOptional()
  @IsBoolean()
  images?: boolean;
}

export class AiSettingsDto extends AiServiceDto {
  @Trim()
  @IsString()
  @MinLength(1, { message: 'Choose a model' })
  @MaxLength(200)
  model: string;
}
