import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/validation';

export class CreateServiceDto {
  @Trim()
  @IsString({ message: 'A szolgáltatás neve kötelező!' })
  @IsNotEmpty({ message: 'A szolgáltatás neve kötelező!' })
  @MaxLength(100, { message: 'A szolgáltatás neve túl hosszú!' })
  name: string;

  @Type(() => Number)
  @IsInt({ message: 'Az időtartam egész perc legyen!' })
  @Min(5, { message: 'Az időtartam legalább 5 perc legyen!' })
  @Max(480, { message: 'Az időtartam legfeljebb 480 perc lehet!' })
  durationMinutes: number;

  @Type(() => Number)
  @IsInt({ message: 'Az ár egész szám legyen!' })
  @Min(0, { message: 'Az ár nem lehet negatív!' })
  price: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
