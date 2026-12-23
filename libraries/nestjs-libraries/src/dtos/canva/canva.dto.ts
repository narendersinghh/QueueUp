import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

// the ids are put in the addresses of Canva
export const CANVA_ID = /^[a-zA-Z0-9_-]{1,50}$/;

export const CANVA_SIZES = {
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

export const CANVA_FORMATS = ['png', 'pdf', 'mp4'] as const;

export class CanvaSettingsDto {
  @Trim()
  @IsString()
  @MinLength(1, { message: 'Enter the Client ID' })
  @MaxLength(200)
  clientId: string;

  // empty: keeps the saved one
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clientSecret?: string;
}

export class CanvaCallbackDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  code: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,200}$/)
  state: string;
}

export class CanvaDesignsDto {
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  query?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  continuation?: string;
}

export class CreateCanvaDesignDto {
  @IsIn(Object.keys(CANVA_SIZES))
  size: keyof typeof CANVA_SIZES;
}

export class CanvaExportDto {
  @IsString()
  @Matches(CANVA_ID)
  designId: string;

  @IsIn(CANVA_FORMATS)
  format: (typeof CANVA_FORMATS)[number];
}

export class CanvaExportIdDto {
  @IsString()
  @Matches(CANVA_ID)
  id: string;
}
