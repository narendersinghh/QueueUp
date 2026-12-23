import { IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreditLimitDto {
  @IsString()
  @MaxLength(50)
  identifier: string;

  // in USD, 0 = only once the balance is empty
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  limit: number;
}
