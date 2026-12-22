import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ValidateIf } from 'class-validator';

// Szerveroldali bemenet-validáció (globálisan, a main.ts-ben bekapcsolva):
// - whitelist + forbidNonWhitelisted: a DTO-ban nem szereplő mezőt (pl. passwordHash, id) tartalmazó
//   kérést 400-as hibával elutasítjuk, így ismeretlen mező soha nem juthat el az adatbázisig;
// - transform: a DTO osztály példánya érkezik a kontrollerbe, a @Type(() => Number) mezők számmá alakulnak
//   (a HTML <select> mezők stringként küldik az azonosítókat).
// A hibaüzenetből egyetlen, magyar nyelvű szöveget készítünk, mert a frontend az err.error.message-et
// egy az egyben megjeleníti a felhasználónak.
export function createValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new BadRequestException(firstValidationMessage(errors)),
  });
}

function firstValidationMessage(errors: ValidationError[]): string {
  for (const error of errors) {
    if (error.constraints) {
      if (error.constraints.whitelistValidation) {
        return `Nem engedélyezett mező a kérésben: ${error.property}`;
      }
      // A class-validator a dekorátorokat alulról felfelé futtatja, ezért a legfelső (legáltalánosabb,
      // pl. "kötelező mező") szabály üzenete a lista végén van - ezt mutatjuk meg elsőként.
      const messages = Object.values(error.constraints);
      if (messages.length) {
        return messages[messages.length - 1];
      }
    }
    if (error.children?.length) {
      return firstValidationMessage(error.children);
    }
  }
  return 'Érvénytelen kérés!';
}

// Opcionális mező, amelynél az üres string és a null is "nincs megadva"-nak számít (a frontend űrlapjai
// az üresen hagyott mezőt ''-ként küldik) - ilyenkor a mező többi szabályát nem ellenőrizzük.
export function OptionalField() {
  return ValidateIf((_obj, value) => value !== undefined && value !== null && value !== '');
}

// Szöveges mezők elejéről/végéről levágja a szóközöket (pl. véletlenül bemásolt e-mail cím)
export function Trim() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
}

// "HH:mm" formátum (00:00-23:59), a rendelési időhöz
export const TIME_OF_DAY_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
// Telefonszám: opcionális +, utána számjegyek, szóköz, kötőjel, zárójel (pl. "+36 30 111 2233")
export const PHONE_REGEX = /^\+?[0-9 ()-]{6,20}$/;
// TAJ szám: számjegyek, opcionálisan szóközzel tagolva (a meglévő adatok miatt nem kötjük pontosan 9 jegyhez)
export const TAJ_REGEX = /^[0-9 ]{1,20}$/;

export const MIN_PASSWORD_LENGTH = 8;
// A bcrypt csak az első 72 bájtot veszi figyelembe, ennél hosszabb jelszót nem engedünk
export const MAX_PASSWORD_LENGTH = 72;
