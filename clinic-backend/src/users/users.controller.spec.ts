import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsersController } from './users.controller';

// Felhasználókezelés jogosultsági szabályai (a konzulensi átnézésben talált jogosultsági rés javítása):
// törölni csak admin tud, orvos/asszisztens csak páciens személyes adatait módosíthatja.
const req = (userId: number, role: string) => ({ user: { userId, role, assignedDoctorIds: [] } });
const ADMIN = req(1, 'ADMIN');
const DOCTOR = req(2, 'DOCTOR');
const ASSISTANT = req(4, 'ASSISTANT');
const PATIENT = req(5, 'PATIENT');

describe('UsersController jogosultságok', () => {
  let usersService: any;
  let auditLog: any;
  let controller: UsersController;
  const users: Record<number, any> = {
    1: { id: 1, role: 'ADMIN' },
    2: { id: 2, role: 'DOCTOR' },
    12: { id: 12, role: 'DOCTOR' },
    5: { id: 5, role: 'PATIENT' },
  };

  beforeEach(() => {
    usersService = {
      findOne: jest.fn((id: number) => Promise.resolve(users[id] ?? null)),
      update: jest.fn().mockResolvedValue({}),
      remove: jest.fn().mockResolvedValue({}),
      resetPassword: jest.fn().mockResolvedValue({}),
    };
    auditLog = { record: jest.fn() };
    controller = new UsersController(usersService, auditLog);
  });

  describe('PATCH /users/:id', () => {
    it('asszisztens nem tilthatja le az admint', async () => {
      await expect(controller.update(ASSISTANT, 1, { isBlocked: true })).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('orvos nem módosíthatja egy másik orvos adatait', async () => {
      await expect(controller.update(DOCTOR, 12, { phone: '+36301234567' })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('páciens semmilyen felhasználót nem módosíthat ezen a végponton', async () => {
      await expect(controller.update(PATIENT, 5, { firstName: 'X' })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('orvos módosíthatja a páciens személyes adatait, de a szerepkört és rendelési időt nem (engedélylista)', async () => {
      await controller.update(DOCTOR, 5, { phone: '+36301234567', tajNumber: '123456789', role: 'ADMIN', workStartTime: '06:00' });
      const passed = usersService.update.mock.calls[0][1];
      expect(passed).toMatchObject({ phone: '+36301234567', tajNumber: '123456789' });
      expect(passed.role).toBeUndefined();
      expect(passed).not.toHaveProperty('workStartTime');
    });

    it('admin módosíthatja egy orvos szerepkörét és rendelési idejét', async () => {
      await controller.update(ADMIN, 2, { workStartTime: '09:00', role: 'DOCTOR' });
      expect(usersService.update).toHaveBeenCalledWith(2, { workStartTime: '09:00', role: 'DOCTOR' });
    });

    it('admin nem tilthatja le saját magát és nem veheti el a saját admin jogát', async () => {
      await expect(controller.update(ADMIN, 1, { isBlocked: true })).rejects.toThrow('Saját magadat nem tilthatod le');
      await expect(controller.update(ADMIN, 1, { role: 'PATIENT' })).rejects.toThrow('saját szerepkörödet');
      // a változatlan szerepkör visszaküldése (teljes űrlap mentése) nem hiba
      await expect(controller.update(ADMIN, 1, { role: 'ADMIN', firstName: 'Admin' })).resolves.toBeDefined();
    });

    it('nem létező felhasználóra 404-et ad', async () => {
      await expect(controller.update(ADMIN, 999, { firstName: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('DELETE /users/:id', () => {
    it('orvos és asszisztens nem törölhet felhasználót', async () => {
      await expect(controller.remove(DOCTOR, 5)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(controller.remove(ASSISTANT, 1)).rejects.toBeInstanceOf(ForbiddenException);
      expect(usersService.remove).not.toHaveBeenCalled();
    });

    it('admin nem törölheti saját magát', async () => {
      await expect(controller.remove(ADMIN, 1)).rejects.toThrow('Saját magadat nem törölheted');
    });

    it('admin törölhet más felhasználót, és ez a műveleti naplóba kerül', async () => {
      await controller.remove(ADMIN, 5);
      expect(usersService.remove).toHaveBeenCalledWith(5);
      expect(auditLog.record).toHaveBeenCalledWith(1, 'USER_DELETED', 'user', 5);
    });
  });

  it('jelszót visszaállítani csak admin tud', async () => {
    await expect(controller.resetPassword(DOCTOR, 5, { newPassword: 'UjJelszo123' })).rejects.toBeInstanceOf(ForbiddenException);
    await controller.resetPassword(ADMIN, 5, { newPassword: 'UjJelszo123' });
    expect(usersService.resetPassword).toHaveBeenCalledWith(5, 'UjJelszo123');
  });

  it('nem admin személyzet által létrehozott felhasználó mindig páciens lesz', async () => {
    usersService.create = jest.fn().mockResolvedValue({ id: 9, role: 'PATIENT' });
    await controller.create(DOCTOR, { username: 'x', email: 'x@example.com', password: 'Jelszo123', firstName: 'X', lastName: 'Y', role: 'ADMIN' });
    expect(usersService.create.mock.calls[0][0].role).toBeUndefined();
  });

  it('a naplóba csak a ténylegesen megváltozott mezők neve kerül, az értékük (pl. TAJ szám) nem', async () => {
    users[5].phone = '+36301234567';
    await controller.update(DOCTOR, 5, { tajNumber: '123456789', phone: '+36301234567', firstName: undefined });
    expect(auditLog.record).toHaveBeenCalledWith(2, 'USER_UPDATED', 'user', 5, { changedFields: ['tajNumber'] });
    expect(JSON.stringify(auditLog.record.mock.calls)).not.toContain('123456789');
  });
});
