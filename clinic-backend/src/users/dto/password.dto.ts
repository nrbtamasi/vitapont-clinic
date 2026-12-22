import { IsString, MaxLength, MinLength } from 'class-validator';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../common/validation';

// Saját jelszó módosítása (PATCH /users/me/password)
export class ChangePasswordDto {
  @IsString({ message: 'Add meg a jelenlegi jelszavadat!' })
  currentPassword: string;

  @IsString({ message: 'Add meg az új jelszót!' })
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `A jelszó legfeljebb ${MAX_PASSWORD_LENGTH} karakter lehet!` })
  newPassword: string;
}

// Jelszó-visszaállítás adminként (PATCH /users/:id/password)
export class ResetPasswordDto {
  @IsString({ message: 'Add meg az új jelszót!' })
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `A jelszó legfeljebb ${MAX_PASSWORD_LENGTH} karakter lehet!` })
  newPassword: string;
}
