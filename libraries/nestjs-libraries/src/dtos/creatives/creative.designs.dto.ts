import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsHexColor,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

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

export class DesignTextDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  text: string;
}

export class CreateDesignDto {
  // new texts for a design need no other words
  @ValidateIf((o) => o.prompt || !o.designId || !o.texts)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  prompt?: string;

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

  // what is written on it. With a designId they go into that design, without AI
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => DesignTextDto)
  texts?: DesignTextDto[];
}

export class DesignLayoutDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Give the layout a name' })
  @MaxLength(60)
  name: string;
}

export const CONTENT_TYPES = ['single', 'carousel', 'text'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export class WriteContentDto {
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Say what it is about' })
  @MaxLength(3000)
  topic: string;

  @IsIn(CONTENT_TYPES)
  type: ContentType;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  channels: string[];

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(10)
  slides?: number;

  // its texts are written to fit into this layout
  @IsOptional()
  @IsUUID()
  layoutId?: string;
}

export class ClientBrandDto {
  @IsOptional()
  @IsString()
  logoId?: string | null;

  // for dark backgrounds, left out = stays as it is
  @IsOptional()
  @IsString()
  logoDarkId?: string | null;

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
