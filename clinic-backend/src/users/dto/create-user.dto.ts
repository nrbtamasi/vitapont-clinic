import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  OptionalField,
  PHONE_REGEX,
  TAJ_REGEX,
  TIME_OF_DAY_REGEX,
  Trim,
} from '../../common/validation';

export const USER_ROLES = ['PATIENT', 'DOCTOR', 'ASSISTANT', 'ADMIN'];

// Publikus regisztráció (POST /auth/register): szerepkört NEM lehet megadni, mindig PATIENT lesz.
// A jelszó minimális hosszát itt, szerveroldalon is kikényszerítjük (nem csak a kliensen).
export class RegisterDto {
  @Trim()
  @IsString({ message: 'A felhasználónév kötelező!' })
  @Length(3, 50, { message: 'A felhasználónév 3-50 karakter hosszú lehet!' })
  username: string;

  @Trim()
  @IsEmail({}, { message: 'Érvénytelen e-mail cím!' })
  @MaxLength(255, { message: 'Az e-mail cím túl hosszú!' })
  email: string;

  @IsString({ message: 'A jelszó kötelező!' })
  @MinLength(MIN_PASSWORD_LENGTH, { message: `A jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie!` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `A jelszó legfeljebb ${MAX_PASSWORD_LENGTH} karakter lehet!` })
  password: string;

  @Trim()
  @IsString({ message: 'A keresztnév kötelező!' })
  @MaxLength(100, { message: 'A keresztnév túl hosszú!' })
  firstName: string;

  @Trim()
  @IsString({ message: 'A vezetéknév kötelező!' })
  @MaxLength(100, { message: 'A vezetéknév túl hosszú!' })
  lastName: string;

  @OptionalField()
  @Matches(PHONE_REGEX, { message: 'Érvénytelen telefonszám!' })
  phone?: string;

  @OptionalField()
  @Matches(TAJ_REGEX, { message: 'A TAJ szám csak számjegyeket tartalmazhat!' })
  tajNumber?: string;
}

// Felhasználó létrehozása a vezérlőpultról (POST /users, csak személyzet). A szerepkört csak admin
// adhatja meg - ezt a kontroller ellenőrzi, itt csak az értékkészletet validáljuk.
export class CreateUserDto extends RegisterDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(USER_ROLES, { message: 'Érvénytelen szerepkör!' })
  role?: string;

  // Csak DOCTOR szerepkörnél értelmezett: saját rendelési idő ("HH:mm"), ha üres, 08:00-18:00 az alapértelmezett
  @OptionalField()
  @Matches(TIME_OF_DAY_REGEX, { message: 'A rendelési idő formátuma ÓÓ:PP kell legyen!' })
  workStartTime?: string | null;

  @OptionalField()
  @Matches(TIME_OF_DAY_REGEX, { message: 'A rendelési idő formátuma ÓÓ:PP kell legyen!' })
  workEndTime?: string | null;
}
