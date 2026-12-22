import { IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString({ message: 'Add meg az e-mail címet!' })
  @MaxLength(255, { message: 'Túl hosszú érték!' })
  email: string;

  @IsString({ message: 'Add meg a jelszót!' })
  @MaxLength(255, { message: 'Túl hosszú érték!' })
  password: string;
}
