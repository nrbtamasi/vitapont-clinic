import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { createValidationPipe } from './validation';
import { CreateUserDto, RegisterDto } from '../users/dto/create-user.dto';
import { UpdateProfileDto, UpdateUserDto } from '../users/dto/update-user.dto';
import { CreateAppointmentDto } from '../appointments/dto/create-appointment.dto';
import { CreateServiceDto } from '../services/dto/create-service.dto';
import { LoginDto } from '../auth/dto/login.dto';

// A globális ValidationPipe viselkedése (szerveroldali bemenet-validáció): ugyanazzal a pipe-pal
// teszteljük, amit a main.ts is használ.
const pipe = createValidationPipe();
const validate = (metatype: any, value: any) =>
  pipe.transform(value, { type: 'body', metatype } as ArgumentMetadata);

async function expectRejected(metatype: any, value: any, message: string) {
  const error = await validate(metatype, value).catch((e) => e);
  expect(error).toBeInstanceOf(BadRequestException);
  expect(error.message).toContain(message);
}

const validRegistration = {
  username: 'teszt',
  email: 'teszt@example.com',
  password: 'Jelszo123',
  firstName: 'Teszt',
  lastName: 'Elek',
};

describe('Szerveroldali bemenet-validáció', () => {
  describe('regisztráció', () => {
    it('elfogadja az érvényes adatokat, és levágja a szóközöket az e-mail címről', async () => {
      const result = await validate(RegisterDto, { ...validRegistration, email: '  teszt@example.com ' });
      expect(result.email).toBe('teszt@example.com');
    });

    it('elutasítja a 8 karakternél rövidebb jelszót', async () => {
      await expectRejected(RegisterDto, { ...validRegistration, password: 'rovid' }, 'legalább 8 karakter');
    });

    it('elutasítja, ha szerepkört is küldenek (admin jog igénylése)', async () => {
      await expectRejected(RegisterDto, { ...validRegistration, role: 'admin' }, 'Nem engedélyezett mező a kérésben: role');
    });

    it('elutasítja az érvénytelen e-mail címet', async () => {
      await expectRejected(RegisterDto, { ...validRegistration, email: 'nem-email' }, 'Érvénytelen e-mail cím');
    });

    it('hiányzó jelszónál a "kötelező" üzenetet adja (nem a hosszra vonatkozót)', async () => {
      const { password, ...withoutPassword } = validRegistration;
      await expectRejected(RegisterDto, withoutPassword, 'A jelszó kötelező');
    });
  });

  describe('felhasználó módosítása', () => {
    it('elutasítja a passwordHash mezőt (jelszó-hash átírási kísérlet)', async () => {
      await expectRejected(UpdateUserDto, { passwordHash: 'x' }, 'Nem engedélyezett mező a kérésben: passwordHash');
    });

    it('a saját profil végponton nem engedi a tiltás és a szerepkör átírását', async () => {
      await expectRejected(UpdateProfileDto, { isBlocked: false }, 'Nem engedélyezett mező a kérésben: isBlocked');
      await expectRejected(UpdateProfileDto, { role: 'ADMIN' }, 'Nem engedélyezett mező a kérésben: role');
    });

    it('a rendelési idő csak ÓÓ:PP formátumú lehet, de üres/null értékkel törölhető', async () => {
      await expectRejected(UpdateUserDto, { workStartTime: '25:00' }, 'ÓÓ:PP');
      await expect(validate(UpdateUserDto, { workStartTime: null, workEndTime: '' })).resolves.toBeDefined();
      await expect(validate(UpdateUserDto, { workStartTime: '08:30' })).resolves.toBeDefined();
    });

    it('a szerepkört nagybetűsre alakítja, és csak létező szerepkört enged', async () => {
      await expect(validate(CreateUserDto, { ...validRegistration, role: 'doctor' })).resolves.toMatchObject({ role: 'DOCTOR' });
      await expectRejected(CreateUserDto, { ...validRegistration, role: 'superuser' }, 'Érvénytelen szerepkör');
    });
  });

  describe('időpontfoglalás', () => {
    it('a stringként érkező azonosítókat számmá alakítja (HTML select)', async () => {
      const result = await validate(CreateAppointmentDto, { doctorId: '2', serviceId: '1', startTime: '2027-01-12T09:00:00.000Z' });
      expect(result.doctorId).toBe(2);
      expect(result.serviceId).toBe(1);
    });

    it('elutasítja a nem szám orvos-azonosítót és az érvénytelen dátumot', async () => {
      await expectRejected(CreateAppointmentDto, { doctorId: 'abc', serviceId: 1, startTime: '2027-01-12T09:00:00Z' }, 'Válassz orvost');
      await expectRejected(CreateAppointmentDto, { doctorId: 2, serviceId: 1, startTime: 'holnap' }, 'Érvénytelen kezdési időpont');
    });

    it('nem engedi a státusz kliensoldali megadását', async () => {
      await expectRejected(
        CreateAppointmentDto,
        { doctorId: 2, serviceId: 1, startTime: '2027-01-12T09:00:00Z', status: 'COMPLETED' },
        'Nem engedélyezett mező a kérésben: status',
      );
    });
  });

  it('szolgáltatásnál nem enged negatív árat és túl rövid időtartamot', async () => {
    await expectRejected(CreateServiceDto, { name: 'X', durationMinutes: 30, price: -1 }, 'nem lehet negatív');
    await expectRejected(CreateServiceDto, { name: 'X', durationMinutes: 1, price: 100 }, 'legalább 5 perc');
  });

  it('üres bejelentkezési kérésre magyar hibaüzenetet ad', async () => {
    await expectRejected(LoginDto, {}, 'Add meg az e-mail címet');
  });
});
