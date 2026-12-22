import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { OptionalField, PHONE_REGEX, TAJ_REGEX, TIME_OF_DAY_REGEX, Trim } from '../../common/validation';
import { USER_ROLES } from './create-user.dto';

// Saját profil módosítása (PATCH /users/me): csak a személyes adatok. Szerepkör, tiltás, jelszó
// és rendelési idő itt nem szerepel, így ezeket a kérés törzséből sem lehet átírni.
export class UpdateProfileDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 50, { message: 'A felhasználónév 3-50 karakter hosszú lehet!' })
  username?: string;

  @IsOptional()
  @Trim()
  @IsEmail({}, { message: 'Érvénytelen e-mail cím!' })
  @MaxLength(255, { message: 'Az e-mail cím túl hosszú!' })
  email?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100, { message: 'A keresztnév túl hosszú!' })
  firstName?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100, { message: 'A vezetéknév túl hosszú!' })
  lastName?: string;

  @OptionalField()
  @Matches(PHONE_REGEX, { message: 'Érvénytelen telefonszám!' })
  phone?: string | null;

  @OptionalField()
  @Matches(TAJ_REGEX, { message: 'A TAJ szám csak számjegyeket tartalmazhat!' })
  tajNumber?: string | null;
}

// Felhasználó módosítása a vezérlőpultról (PATCH /users/:id). A DTO az összes, egyáltalán módosítható
// mezőt felsorolja (engedélylista); hogy ebből a hívó szerepköre alapján mit írhat át ténylegesen,
// azt a UsersController dönti el (pl. szerepkört és rendelési időt csak admin).
export class UpdateUserDto extends UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(USER_ROLES, { message: 'Érvénytelen szerepkör!' })
  role?: string;

  @IsOptional()
  @IsBoolean({ message: 'A tiltás értéke csak igaz/hamis lehet!' })
  isBlocked?: boolean;

  @OptionalField()
  @Matches(TIME_OF_DAY_REGEX, { message: 'A rendelési idő formátuma ÓÓ:PP kell legyen!' })
  workStartTime?: string | null;

  @OptionalField()
  @Matches(TIME_OF_DAY_REGEX, { message: 'A rendelési idő formátuma ÓÓ:PP kell legyen!' })
  workEndTime?: string | null;
}
