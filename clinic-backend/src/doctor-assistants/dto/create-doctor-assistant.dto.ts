import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class CreateDoctorAssistantDto {
  @Type(() => Number)
  @IsInt({ message: 'Válassz orvost!' })
  @IsPositive({ message: 'Válassz orvost!' })
  doctorId: number;

  @Type(() => Number)
  @IsInt({ message: 'Válassz asszisztenst!' })
  @IsPositive({ message: 'Válassz asszisztenst!' })
  assistantId: number;
}
