import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AppointmentsController } from './appointments.controller';

// Időpontok jogosultsági szabályai: ki kinek foglalhat, ki melyik időpontot kezelheti/bírálhatja el,
// és az aznapi időpont módosításának tilalma (magyar idő szerint).
const req = (userId: number, role: string, assignedDoctorIds: number[] = []) => ({ user: { userId, role, assignedDoctorIds } });
const ADMIN = req(1, 'ADMIN');
const DOCTOR_2 = req(2, 'DOCTOR');
const DOCTOR_12 = req(12, 'DOCTOR');
const ASSISTANT_OF_2 = req(4, 'ASSISTANT', [2]);
const PATIENT_5 = req(5, 'PATIENT');
const PATIENT_3 = req(3, 'PATIENT');

const FUTURE = '2030-03-12T09:00:00.000Z';
const appointmentOfDoctor2 = { id: 10, patientId: 5, doctorId: 2, startTime: new Date(FUTURE) };

describe('AppointmentsController jogosultságok', () => {
  let service: any;
  let auditLog: any;
  let controller: AppointmentsController;

  beforeEach(() => {
    service = {
      create: jest.fn().mockResolvedValue({ id: 1 }),
      update: jest.fn().mockResolvedValue({ id: 10 }),
      remove: jest.fn().mockResolvedValue({}),
      cancel: jest.fn().mockResolvedValue({}),
      findOne: jest.fn().mockResolvedValue(appointmentOfDoctor2),
      approvePendingChange: jest.fn().mockResolvedValue({}),
      rejectPendingChange: jest.fn().mockResolvedValue({}),
    };
    auditLog = { record: jest.fn() };
    controller = new AppointmentsController(service, auditLog);
  });

  afterEach(() => jest.useRealTimers());

  describe('foglalás', () => {
    it('páciens csak saját magának foglalhat (a patientId-t felülírjuk)', async () => {
      await controller.create(PATIENT_5, { patientId: 3, doctorId: 2, serviceId: 1, startTime: FUTURE });
      expect(service.create.mock.calls[0][0].patientId).toBe(5);
    });

    it('a személyzetnek kötelező pácienst választania', async () => {
      await expect(controller.create(DOCTOR_2, { doctorId: 2, serviceId: 1, startTime: FUTURE })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('orvos nem foglalhat másik orvoshoz', async () => {
      await expect(controller.create(DOCTOR_2, { patientId: 5, doctorId: 12, serviceId: 1, startTime: FUTURE })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('asszisztens a hozzá rendelt orvoshoz foglalhat, a páciens nevében', async () => {
      await controller.create(ASSISTANT_OF_2, { patientId: 5, doctorId: 2, serviceId: 1, startTime: FUTURE });
      expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ patientId: 5, doctorId: 2 }), { bookedByStaff: true });
    });

    it('asszisztens nem foglalhat olyan orvoshoz, akihez nincs hozzárendelve', async () => {
      await expect(controller.create(ASSISTANT_OF_2, { patientId: 5, doctorId: 12, serviceId: 1, startTime: FUTURE })).rejects.toBeInstanceOf(ForbiddenException);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('a sikeres foglalás a műveleti naplóba kerül, a foglaló személyével', async () => {
      service.create.mockResolvedValue({ id: 77, patientId: 5, doctorId: 2, startTime: FUTURE });
      await controller.create(ASSISTANT_OF_2, { patientId: 5, doctorId: 2, serviceId: 1, startTime: FUTURE });
      expect(auditLog.record).toHaveBeenCalledWith(4, 'APPOINTMENT_CREATED', 'appointment', 77, expect.objectContaining({ patientId: 5 }));
    });
  });

  describe('lemondás (törlés helyett)', () => {
    it('a DELETE lemondja az időpontot (nem törli), és naplózza', async () => {
      await controller.remove(PATIENT_5, '10');
      expect(service.cancel).toHaveBeenCalledWith(10, { id: 5, role: 'PATIENT' });
      expect(auditLog.record).toHaveBeenCalledWith(5, 'APPOINTMENT_CANCELLED', 'appointment', 10, expect.any(Object));
    });

    it('lemondott időpont nem módosítható és nem mondható le újra', async () => {
      service.findOne.mockResolvedValue({ ...appointmentOfDoctor2, status: 'CANCELLED' });
      await expect(controller.update(ADMIN, '10', { startTime: FUTURE })).rejects.toThrow('le van mondva');
      await expect(controller.remove(ADMIN, '10')).rejects.toThrow('le van mondva');
      expect(service.cancel).not.toHaveBeenCalled();
    });

    it('más orvos időpontját orvos nem mondhatja le', async () => {
      await expect(controller.remove(DOCTOR_12, '10')).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('módosítás', () => {
    it('páciens más páciens időpontját nem módosíthatja', async () => {
      await expect(controller.update(PATIENT_3, '10', { startTime: FUTURE })).rejects.toBeInstanceOf(ForbiddenException);
      expect(service.update).not.toHaveBeenCalled();
    });

    it('orvos másik orvos időpontját nem módosíthatja', async () => {
      await expect(controller.update(DOCTOR_12, '10', { startTime: FUTURE })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('a személyzet nem helyezheti át az időpontot olyan orvoshoz, akit nem kezel', async () => {
      await expect(controller.update(ASSISTANT_OF_2, '10', { doctorId: 12 })).rejects.toThrow('nincs jogosultságod áthelyezni');
    });

    it('az időpont páciense módosítással nem cserélhető le', async () => {
      await controller.update(ADMIN, '10', { patientId: 3, startTime: FUTURE });
      expect(service.update.mock.calls[0][1]).not.toHaveProperty('patientId');
    });

    it('nem létező időpontra 404-et ad', async () => {
      service.findOne.mockResolvedValue(null);
      await expect(controller.update(ADMIN, '999', { startTime: FUTURE })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('aznapi időpont tilalma (magyar idő szerint)', () => {
    it('éjfél után (UTC szerint még előző nap) a reggeli időpont már "mai"', async () => {
      // Budapest: 2026-12-23 00:30 (UTC szerint még 22-e 23:30) - a régi, UTC-s számítás ezt átengedte
      jest.useFakeTimers({ now: new Date('2026-12-22T23:30:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
      service.findOne.mockResolvedValue({ ...appointmentOfDoctor2, startTime: new Date('2026-12-23T08:00:00Z') });
      await expect(controller.update(ADMIN, '10', { startTime: FUTURE })).rejects.toThrow('mai napra eső');
    });

    it('az előző este (magyar idő szerint tegnapi) időpont nem "mai"', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-22T23:30:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
      // Budapest: 2026-12-22 23:15 - magyar idő szerint már tegnap volt
      service.findOne.mockResolvedValue({ ...appointmentOfDoctor2, startTime: new Date('2026-12-22T22:15:00Z') });
      await expect(controller.update(ADMIN, '10', { startTime: FUTURE })).resolves.toBeDefined();
    });
  });

  describe('módosítási kérés elbírálása', () => {
    it('páciens nem bírálhat el kérést', async () => {
      await expect(controller.approve(PATIENT_5, '10')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('asszisztens csak a hozzá rendelt orvos időpontjainál bírálhat', async () => {
      service.findOne.mockResolvedValue({ ...appointmentOfDoctor2, doctorId: 12 });
      await expect(controller.approve(ASSISTANT_OF_2, '10')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(controller.reject(ASSISTANT_OF_2, '10')).rejects.toBeInstanceOf(ForbiddenException);
      expect(service.approvePendingChange).not.toHaveBeenCalled();
    });

    it('a kezelő orvos jóváhagyhatja a kérést', async () => {
      await controller.approve(DOCTOR_2, '10');
      expect(service.approvePendingChange).toHaveBeenCalledWith(10);
    });
  });
});
