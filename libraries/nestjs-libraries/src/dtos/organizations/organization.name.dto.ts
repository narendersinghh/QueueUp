import { IsDefined, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class OrganizationNameDto {
  @IsString()
  @IsDefined()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Enter a name' })
  @MaxLength(100, { message: 'Use at most 100 characters' })
  name: string;
}
