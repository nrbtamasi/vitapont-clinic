import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

// Lásd appointments.service.spec.ts tetején lévő megjegyzést: itt is szándékosan kézzel írt mock
// függőségekkel, közvetlen példányosítással teszteljük a service-t, a @nestjs/testing (ESM-only
// csomag) helyett, ami a jelenlegi ts-jest beállítással nem futtatható.
jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let usersService: any;
  let jwtService: any;
  let doctorAssistantsService: any;

  beforeEach(() => {
    usersService = { findByEmail: jest.fn(), create: jest.fn() };
    jwtService = { sign: jest.fn().mockReturnValue('signed-jwt-token') };
    doctorAssistantsService = { getDoctorIdsForAssistant: jest.fn().mockResolvedValue([]) };
    service = new AuthService(usersService, jwtService, doctorAssistantsService);
    jest.clearAllMocks();
  });

  it('elutasítja a bejelentkezést, ha az email cím nem létezik', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    await expect(service.login('ismeretlen@example.com', 'akarmi')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('elutasítja a bejelentkezést hibás jelszóval', async () => {
    usersService.findByEmail.mockResolvedValue({ id: 1, passwordHash: 'hash', isBlocked: false });
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);
    await expect(service.login('user@example.com', 'rossz-jelszo')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('elutasítja a bejelentkezést, ha a fiók blokkolva van, még helyes jelszóval is', async () => {
    usersService.findByEmail.mockResolvedValue({ id: 1, passwordHash: 'hash', isBlocked: true });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    await expect(service.login('user@example.com', 'jo-jelszo')).rejects.toThrow('le van tiltva');
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('sikeres bejelentkezéskor tokent ad vissza, és a payload tartalmazza a szerepkört', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 1,
      email: 'user@example.com',
      role: 'PATIENT',
      isBlocked: false,
      passwordHash: 'hash',
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result = await service.login('user@example.com', 'jo-jelszo');

    expect(result).toEqual({ access_token: 'signed-jwt-token' });
    expect(jwtService.sign).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 1, email: 'user@example.com', role: 'PATIENT' }),
    );
  });

  it('regisztrációkor mindig PATIENT szerepkörrel hozza létre a felhasználót, még ha mást kérnek is', async () => {
    usersService.create.mockResolvedValue({ id: 10 });
    await service.register({ role: 'admin' } as any);
    expect(usersService.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'patient' }));
  });
});
