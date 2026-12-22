import { Type } from 'class-transformer';
import { IsISO8601, IsInt, IsOptional, IsPositive } from 'class-validator';

export class CreateAppointmentDto {
  // Patientnél a kontroller mindig a bejelentkezett felhasználóra állítja; a személyzetnek kötelező megadnia
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Érvénytelen páciens azonosító!' })
  @IsPositive({ message: 'Érvénytelen páciens azonosító!' })
  patientId?: number;

  @Type(() => Number)
  @IsInt({ message: 'Válassz orvost!' })
  @IsPositive({ message: 'Válassz orvost!' })
  doctorId: number;

  @Type(() => Number)
  @IsInt({ message: 'Válassz szolgáltatást!' })
  @IsPositive({ message: 'Válassz szolgáltatást!' })
  serviceId: number;

  @IsISO8601({ strict: true }, { message: 'Érvénytelen kezdési időpont!' })
  startTime: string;

  // A befejezés időpontját a szerver a szolgáltatás időtartamából számolja (kezdés + időtartam),
  // a kliens által küldött értéket nem veszi át - így nem lehet a kezdés elé vagy a rendelési időn túlra tenni.
  // A mező a visszafelé kompatibilitás miatt maradt meg (a frontend továbbra is elküldi).
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Érvénytelen befejezési időpont!' })
  endTime?: string;
}
