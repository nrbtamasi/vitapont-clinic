import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';

jest.mock('bcrypt');

describe('UsersService', () => {
  let repository: any;
  let service: UsersService;
  let queryBuilder: any;

  beforeEach(() => {
    queryBuilder = { where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null) };
    repository = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve({ id: 7, ...data })),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      findOne: jest.fn().mockResolvedValue({ id: 7 }),
      findOneBy: jest.fn(),
      createQueryBuilder: jest.fn(() => queryBuilder),
    };
    (bcrypt.hash as jest.Mock).mockResolvedValue('bcrypt-hash');
    service = new UsersService(repository);
  });

  describe('create', () => {
    const dto = { username: 'teszt', email: ' Teszt@Example.COM ', password: 'Jelszo123', firstName: 'T', lastName: 'E' };

    it('a jelszót bcrypt hash-ként tárolja, és a válaszban nem adja vissza', async () => {
      const result: any = await service.create(dto);
      expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ passwordHash: 'bcrypt-hash' }));
      expect(repository.save.mock.calls[0][0]).not.toHaveProperty('password');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('az e-mail címet kisbetűsre normalizálja, a szerepkör alapértelmezetten PATIENT', async () => {
      await service.create(dto);
      expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ email: 'teszt@example.com', role: 'PATIENT' }));
    });

    it('elutasítja a 8 karakternél rövidebb jelszót (mélységi védelem a DTO mögött)', async () => {
      await expect(service.create({ ...dto, password: 'rovid' })).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('foglalt e-mail címmel (kis-nagybetűtől függetlenül) nem regisztrálhat', async () => {
      queryBuilder.getOne.mockResolvedValue({ id: 3, email: 'teszt@example.com' });
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('update', () => {
    it('az undefined (engedélylistán kívüli) mezőket nem írja az adatbázisba', async () => {
      await service.update(7, { firstName: 'Új', role: undefined, isBlocked: undefined });
      expect(repository.update).toHaveBeenCalledWith(7, { firstName: 'Új' });
    });

    it('ha nincs módosítandó adat, 400-at ad (nem 500-at)', async () => {
      await expect(service.update(7, { role: undefined })).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('más felhasználó e-mail címére nem módosíthat', async () => {
      queryBuilder.getOne.mockResolvedValue({ id: 3 });
      await expect(service.update(7, { email: 'mas@example.com' })).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('remove', () => {
    it('időponttal rendelkező felhasználó törlésekor érthető 409-es hibát ad', async () => {
      repository.delete.mockRejectedValue({ code: '23503' });
      await expect(service.remove(5)).rejects.toThrow('tiltsd le');
    });

    it('nem létező felhasználóra 404-et ad', async () => {
      repository.delete.mockResolvedValue({ affected: 0 });
      await expect(service.remove(999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('changeOwnPassword', () => {
    it('hibás jelenlegi jelszónál 400-at ad (nem 401-et, ami kijelentkeztetne)', async () => {
      repository.findOneBy.mockResolvedValue({ id: 7, passwordHash: 'regi-hash' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(service.changeOwnPassword(7, 'rossz', 'UjJelszo123')).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('helyes jelszónál az új jelszó hash-ét menti', async () => {
      repository.findOneBy.mockResolvedValue({ id: 7, passwordHash: 'regi-hash' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await service.changeOwnPassword(7, 'jo', 'UjJelszo123');
      expect(repository.update).toHaveBeenCalledWith(7, { passwordHash: 'bcrypt-hash' });
    });
  });
});
