import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateReviewLinkDto {
  // empty = every channel of the organization
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerId?: string;

  @IsDateString()
  from: string;

  @IsDateString()
  to: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  expiresInDays?: number;
}

export class ReviewDecisionsQueryDto {
  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}

export class PostReviewDecisionDto {
  @IsIn(['APPROVED', 'CHANGES_REQUESTED'])
  status: 'APPROVED' | 'CHANGES_REQUESTED';

  // required to request changes, the agency needs to know what to change
  @Transform(trim)
  @ValidateIf((o) => o.status === 'CHANGES_REQUESTED' || !!o.comment)
  @IsString()
  @MaxLength(2000)
  @IsNotEmpty()
  comment?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reviewerName?: string;
}
