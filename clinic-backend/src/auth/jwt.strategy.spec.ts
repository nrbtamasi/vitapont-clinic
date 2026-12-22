import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

// A JWT ellenőrzése után minden kérésnél az adatbázisból töltjük be a felhasználót: a szerepkör,
// a tiltás és az asszisztens-hozzárendelés így azonnal érvényes, nem csak a token lejárta után.
describe('JwtStrategy.validate', () => {
  let usersService: any;
  let doctorAssistantsService: any;
  let strategy: JwtStrategy;

  beforeEach(() => {
    usersService = { findOne: jest.fn() };
    doctorAssistantsService = { getDoctorIdsForAssistant: jest.fn().mockResolvedValue([2, 3]) };
    strategy = new JwtStrategy(usersService, doctorAssistantsService, { getOrThrow: () => 'teszt-kulcs' } as any);
  });

  it('a szerepkört az adatbázisból veszi, nem a tokenből', async () => {
    usersService.findOne.mockResolvedValue({ id: 2, email: 'orvos@example.com', role: 'DOCTOR', isBlocked: false });
    const user = await strategy.validate({ sub: 2, email: 'orvos@example.com', role: 'ADMIN' });
    expect(user.role).toBe('DOCTOR');
  });

  it('a letiltott felhasználó érvényes tokennel sem jut be', async () => {
    usersService.findOne.mockResolvedValue({ id: 5, role: 'PATIENT', isBlocked: true });
    await expect(strategy.validate({ sub: 5, role: 'PATIENT' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('a törölt felhasználó tokenje érvénytelen', async () => {
    usersService.findOne.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 99, role: 'ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('asszisztensnél frissen lekérdezi a hozzá rendelt orvosokat', async () => {
    usersService.findOne.mockResolvedValue({ id: 4, role: 'ASSISTANT', isBlocked: false });
    const user = await strategy.validate({ sub: 4, role: 'ASSISTANT', assignedDoctorIds: [] });
    expect(user.assignedDoctorIds).toEqual([2, 3]);
  });
});
