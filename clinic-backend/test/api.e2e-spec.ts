import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createValidationPipe } from '../src/common/validation';
import { JwtStrategy } from '../src/auth/jwt.strategy';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';
import { AppointmentsController } from '../src/appointments/appointments.controller';
import { AppointmentsService } from '../src/appointments/appointments.service';
import { DoctorAssistantsService } from '../src/doctor-assistants/doctor-assistants.service';
import { AuditLogService } from '../src/audit-log/audit-log.service';

// HTTP-szintű integrációs teszt: egy valódi Nest alkalmazáson keresztül, valódi HTTP kérésekkel
// ellenőrizzük, hogy a JWT-hitelesítés, a globális ValidationPipe és a kontrollerek jogosultsági
// szabályai együtt is helyesen működnek. Az adatbázist (a service réteget) mock helyettesíti, így
// a teszt PostgreSQL nélkül, bárhol futtatható.
const SECRET = 'e2e-teszt-kulcs';

const users: Record<number, any> = {
  1: { id: 1, email: 'admin@example.com', role: 'ADMIN', isBlocked: false },
  2: { id: 2, email: 'orvos@example.com', role: 'DOCTOR', isBlocked: false },
  4: { id: 4, email: 'asszisztens@example.com', role: 'ASSISTANT', isBlocked: false },
  5: { id: 5, email: 'paciens@example.com', role: 'PATIENT', isBlocked: false },
  6: { id: 6, email: 'tiltott@example.com', role: 'PATIENT', isBlocked: true },
};

describe('API (HTTP integrációs teszt)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const usersService = {
    findOne: jest.fn((id: number) => Promise.resolve(users[id] ?? null)),
    update: jest.fn().mockResolvedValue({ id: 5 }),
    remove: jest.fn().mockResolvedValue({}),
  };
  const appointmentsService = { create: jest.fn().mockResolvedValue({ id: 100 }) };
  const authService = { register: jest.fn().mockResolvedValue({ id: 50 }), login: jest.fn() };
  const token = (id: number, secret = SECRET) => jwt.sign({ sub: id, role: users[id]?.role }, { secret });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule, JwtModule.register({ secret: SECRET })],
      controllers: [AuthController, UsersController, AppointmentsController],
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
        { provide: UsersService, useValue: usersService },
        { provide: AppointmentsService, useValue: appointmentsService },
        { provide: AuthService, useValue: authService },
        { provide: AuditLogService, useValue: { record: jest.fn() } },
        { provide: DoctorAssistantsService, useValue: { getDoctorIdsForAssistant: jest.fn().mockResolvedValue([2]) } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createValidationPipe());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  describe('hitelesítés', () => {
    it('token nélkül 401', () => request(app.getHttpServer()).get('/users/me').expect(401));

    it('más kulccsal aláírt (hamisított) tokennel 401', () =>
      request(app.getHttpServer()).get('/users/me').set('Authorization', `Bearer ${token(1, 'hamis-kulcs')}`).expect(401));

    it('letiltott felhasználó érvényes tokennel is 401', () =>
      request(app.getHttpServer()).get('/users/me').set('Authorization', `Bearer ${token(6)}`).expect(401));
  });

  describe('felhasználókezelés', () => {
    it('asszisztens nem tilthatja le az admint (403)', async () => {
      await request(app.getHttpServer())
        .patch('/users/1')
        .set('Authorization', `Bearer ${token(4)}`)
        .send({ isBlocked: true })
        .expect(403);
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('a passwordHash mezőt adminként sem lehet beküldeni (400)', async () => {
      const res = await request(app.getHttpServer())
        .patch('/users/5')
        .set('Authorization', `Bearer ${token(1)}`)
        .send({ passwordHash: '$2b$10$hamis' })
        .expect(400);
      expect(res.body.message).toBe('Nem engedélyezett mező a kérésben: passwordHash');
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('orvos nem törölhet felhasználót (403)', () =>
      request(app.getHttpServer()).delete('/users/5').set('Authorization', `Bearer ${token(2)}`).expect(403));

    it('orvos módosíthatja a páciens telefonszámát (200)', async () => {
      await request(app.getHttpServer())
        .patch('/users/5')
        .set('Authorization', `Bearer ${token(2)}`)
        .send({ phone: '+36 30 123 4567' })
        .expect(200);
      expect(usersService.update).toHaveBeenCalledWith(5, expect.objectContaining({ phone: '+36 30 123 4567' }));
    });

    it('nem szám azonosítóra 400 (ParseIntPipe)', () =>
      request(app.getHttpServer()).patch('/users/abc').set('Authorization', `Bearer ${token(1)}`).send({ firstName: 'X' }).expect(400));
  });

  describe('regisztráció', () => {
    const body = { username: 'ujfelhasznalo', email: 'uj@example.com', password: 'Jelszo123', firstName: 'Új', lastName: 'Felhasználó' };

    it('szerepkör megadásával 400', async () => {
      await request(app.getHttpServer()).post('/auth/register').send({ ...body, role: 'ADMIN' }).expect(400);
      expect(authService.register).not.toHaveBeenCalled();
    });

    it('rövid jelszóval 400, magyar hibaüzenettel', async () => {
      const res = await request(app.getHttpServer()).post('/auth/register').send({ ...body, password: 'rovid' }).expect(400);
      expect(res.body.message).toContain('legalább 8 karakter');
    });

    it('érvényes adatokkal 201', () => request(app.getHttpServer()).post('/auth/register').send(body).expect(201));
  });

  describe('időpontfoglalás', () => {
    it('a páciens más nevében küldött foglalása is a saját nevére kerül', async () => {
      await request(app.getHttpServer())
        .post('/appointments')
        .set('Authorization', `Bearer ${token(5)}`)
        .send({ patientId: 99, doctorId: '2', serviceId: '1', startTime: '2030-03-12T09:00:00.000Z' })
        .expect(201);
      expect(appointmentsService.create).toHaveBeenCalledWith(expect.objectContaining({ patientId: 5, doctorId: 2, serviceId: 1 }));
    });

    it('asszisztens csak a hozzá rendelt orvoshoz foglalhat (403)', () =>
      request(app.getHttpServer())
        .post('/appointments')
        .set('Authorization', `Bearer ${token(4)}`)
        .send({ patientId: 5, doctorId: 12, serviceId: 1, startTime: '2030-03-12T09:00:00.000Z' })
        .expect(403));

    it('a státuszt a kliens nem állíthatja be (400)', () =>
      request(app.getHttpServer())
        .post('/appointments')
        .set('Authorization', `Bearer ${token(5)}`)
        .send({ doctorId: 2, serviceId: 1, startTime: '2030-03-12T09:00:00.000Z', status: 'COMPLETED' })
        .expect(400));
  });
});
