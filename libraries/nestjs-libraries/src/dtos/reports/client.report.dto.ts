import {
  IsIn,
  IsOptional,
  IsString,
  IsTimeZone,
  Matches,
  MaxLength,
} from 'class-validator';

export class ClientReportQueryDto {
  // the month of the report, YYYY-MM
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'month must be formatted as YYYY-MM',
  })
  month: string;

  // empty = every channel of the organization
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customer?: string;

  // the timezone the month starts and ends in (the user's), UTC when empty
  @IsOptional()
  @IsTimeZone()
  timezone?: string;
}

export class ChannelResultsQueryDto {
  // the month of the report, YYYY-MM
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'month must be formatted as YYYY-MM',
  })
  month: string;

  // the platform charges for reading the numbers and someone asked for them
  @IsOptional()
  @IsIn(['true'])
  paid?: string;
}
