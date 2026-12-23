import {
  ArrayMaxSize,
  IsArray,
  IsHexColor,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const DESIGN_SIZES = {
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};
export type DesignSize = keyof typeof DESIGN_SIZES;

// auto: a design, with a picture of the image service in it when that helps
export const DESIGN_METHODS = ['auto', 'design', 'picture'] as const;
export type DesignMethod = (typeof DESIGN_METHODS)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateDesignDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  prompt: string;

  @IsOptional()
  @IsIn(Object.keys(DESIGN_SIZES))
  size?: DesignSize;

  @IsOptional()
  @IsIn(DESIGN_METHODS)
  method?: DesignMethod;

  @IsOptional()
  @IsString()
  customerId?: string;

  // photos to use in it
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  mediaIds?: string[];

  // the design to change, the prompt then says what
  @IsOptional()
  @IsUUID()
  designId?: string;
}

export class ClientBrandDto {
  @IsOptional()
  @IsString()
  logoId?: string | null;

  @IsArray()
  @ArrayMaxSize(6)
  @IsHexColor({ each: true })
  colors: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  headingFont?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  textFont?: string | null;
}
