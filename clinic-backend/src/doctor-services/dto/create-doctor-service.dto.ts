import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class CreateDoctorServiceDto {
  @Type(() => Number)
  @IsInt({ message: 'Válassz orvost!' })
  @IsPositive({ message: 'Válassz orvost!' })
  doctorId: number;

  @Type(() => Number)
  @IsInt({ message: 'Válassz szolgáltatást!' })
  @IsPositive({ message: 'Válassz szolgáltatást!' })
  serviceId: number;
}
