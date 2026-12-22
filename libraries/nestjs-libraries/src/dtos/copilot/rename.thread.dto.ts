import { IsString, MaxLength, MinLength } from 'class-validator';

export class RenameThreadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title: string;
}
