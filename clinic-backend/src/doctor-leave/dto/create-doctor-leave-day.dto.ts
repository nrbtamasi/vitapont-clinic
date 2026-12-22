import { Type } from 'class-transformer';
import { IsInt, IsPositive, Matches } from 'class-validator';

export class CreateDoctorLeaveDayDto {
  @Type(() => Number)
  @IsInt({ message: 'Válassz orvost!' })
  @IsPositive({ message: 'Válassz orvost!' })
  doctorId: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'A dátum formátuma ÉÉÉÉ-HH-NN kell legyen!' })
  date: string; // 'YYYY-MM-DD'
}
