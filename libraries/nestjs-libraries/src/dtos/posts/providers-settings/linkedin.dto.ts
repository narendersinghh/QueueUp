import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { JSONSchema } from 'class-validator-jsonschema';

// LinkedIn's standardized data, the number is LinkedIn's id
export const linkedinSeniorities = [
  { value: '1', label: 'Unpaid' },
  { value: '2', label: 'Training' },
  { value: '3', label: 'Entry' },
  { value: '4', label: 'Senior' },
  { value: '5', label: 'Manager' },
  { value: '6', label: 'Director' },
  { value: '7', label: 'VP' },
  { value: '8', label: 'CXO' },
  { value: '9', label: 'Partner' },
  { value: '10', label: 'Owner' },
];

export const linkedinJobFunctions = [
  { value: '1', label: 'Accounting' },
  { value: '2', label: 'Administrative' },
  { value: '3', label: 'Arts and Design' },
  { value: '4', label: 'Business Development' },
  { value: '5', label: 'Community and Social Services' },
  { value: '6', label: 'Consulting' },
  { value: '7', label: 'Education' },
  { value: '8', label: 'Engineering' },
  { value: '9', label: 'Entrepreneurship' },
  { value: '10', label: 'Finance' },
  { value: '11', label: 'Healthcare Services' },
  { value: '12', label: 'Human Resources' },
  { value: '13', label: 'Information Technology' },
  { value: '14', label: 'Legal' },
  { value: '15', label: 'Marketing' },
  { value: '16', label: 'Media and Communication' },
  { value: '17', label: 'Military and Protective Services' },
  { value: '18', label: 'Operations' },
  { value: '19', label: 'Product Management' },
  { value: '20', label: 'Program and Project Management' },
  { value: '21', label: 'Purchasing' },
  { value: '22', label: 'Quality Assurance' },
  { value: '23', label: 'Real Estate' },
  { value: '24', label: 'Research' },
  { value: '25', label: 'Sales' },
  { value: '26', label: 'Customer Success and Support' },
];

export class LinkedinDto {
  @IsBoolean()
  @IsOptional()
  post_as_images_carousel: boolean;

  @IsString()
  @IsOptional()
  carousel_name?: string;

  @IsOptional()
  @IsIn(['none', 'link', 'poll'])
  @JSONSchema({
    description:
      'link adds a preview card of link_url (with at most one image, used as its picture), poll adds a poll (no media)',
  })
  attachment?: 'none' | 'link' | 'poll';

  @ValidateIf((o) => o.attachment === 'link')
  @IsUrl(
    { require_protocol: true, protocols: ['http', 'https'] },
    { message: 'The link of the card must start with https://' }
  )
  link_url?: string;

  @ValidateIf((o) => o.attachment === 'link' && !!o.link_title)
  @IsString()
  @MaxLength(400)
  @JSONSchema({ description: "Empty: read from the page's own title" })
  link_title?: string;

  @ValidateIf((o) => o.attachment === 'link' && !!o.link_description)
  @IsString()
  @MaxLength(4000)
  link_description?: string;

  @ValidateIf((o) => o.attachment === 'poll')
  @IsString()
  @MinLength(1, { message: 'The poll needs a question' })
  @MaxLength(140, { message: 'The poll question can have 140 characters' })
  poll_question?: string;

  @ValidateIf((o) => o.attachment === 'poll')
  @IsArray()
  @ArrayMinSize(2, { message: 'A poll needs at least 2 options' })
  @ArrayMaxSize(4, { message: 'A poll can have 4 options' })
  @IsString({ each: true })
  @MinLength(1, { each: true, message: 'A poll option is empty' })
  @MaxLength(30, {
    each: true,
    message: 'A poll option can have 30 characters',
  })
  poll_options?: string[];

  @IsOptional()
  @IsIn(['ONE_DAY', 'THREE_DAYS', 'SEVEN_DAYS', 'FOURTEEN_DAYS'])
  poll_duration?: 'ONE_DAY' | 'THREE_DAYS' | 'SEVEN_DAYS' | 'FOURTEEN_DAYS';

  @IsOptional()
  @IsArray()
  @IsIn(
    linkedinSeniorities.map((p) => p.value),
    { each: true }
  )
  @JSONSchema({
    description: `LinkedIn Page only: show the post only to these seniorities. ${linkedinSeniorities
      .map((p) => `${p.value} ${p.label}`)
      .join(', ')}`,
  })
  target_seniorities?: string[];

  @IsOptional()
  @IsArray()
  @IsIn(
    linkedinJobFunctions.map((p) => p.value),
    { each: true }
  )
  @JSONSchema({
    description: `LinkedIn Page only: show the post only to these job functions. ${linkedinJobFunctions
      .map((p) => `${p.value} ${p.label}`)
      .join(', ')}`,
  })
  target_functions?: string[];

  @IsOptional()
  @Matches(/^\s*(\d+\s*(,\s*\d+\s*)*)?$/, {
    message: 'Locations must be LinkedIn location numbers separated by commas',
  })
  @JSONSchema({
    description:
      'LinkedIn Page only: show the post only in these locations, LinkedIn geo ids separated by commas (102713980 is India)',
  })
  target_locations?: string;
}
