import {
  IsEmail,
  IsOptional,
  IsString,
  IsISO8601,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// The public policy pages (privacy, terms, data deletion) that social
// platforms ask for when an app is submitted for review
export class LegalPagesDto {
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  companyName: string;

  @Transform(trim)
  @ValidateIf((o) => !!o.contactEmail)
  @IsEmail({}, { message: 'The contact email is not valid' })
  @MaxLength(200)
  contactEmail: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @Transform(trim)
  @ValidateIf((o) => !!o.website)
  @IsUrl({ require_protocol: true }, { message: 'The website must start with https://' })
  @MaxLength(300)
  website?: string;

  @Transform(trim)
  @ValidateIf((o) => !!o.effectiveDate)
  @IsISO8601({ strict: true }, { message: 'The date must be YYYY-MM-DD' })
  @MaxLength(10)
  effectiveDate?: string;

  // own text replacing the built-in template of a page, capped so that all
  // of them and the docs notes fit in the default 100kb JSON body limit
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  privacy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  terms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  dataDeletion?: string;

  // shown on the first page of the public documentation (/docs/start)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  docsNotes?: string;
}
