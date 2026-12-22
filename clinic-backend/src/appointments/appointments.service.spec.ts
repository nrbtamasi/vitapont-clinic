import { BadRequestException } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';

// FONTOS: szándékosan NEM a @nestjs/testing Test.createTestingModule()-t használjuk itt (mint a többi
// spec fájlban), hanem közvetlenül példányosítjuk a service-t kézzel írt mock függőségekkel. A telepített
// @nestjs/testing csomag csak ESM-ként érhető el, ami a jelenlegi (CommonJS-alapú) ts-jest beállítással
// nem futtatható - ez egy, ettől a feladattól független, mélyebb build-konfigurációs kérdés, aminek a
// megoldása kívül esik ennek a feladatnak a keretein. A service maga egy sima TypeScript osztály, ezért
// enélkül is tökéletesen tesztelhető.
function tomorrowAt(hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function inTwoYearsAt(hour: number, minute: number): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function yesterdayAt(hour: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(hour, minute, 0, 0);
  return d;
}

describe('AppointmentsService', () => {
  let service: AppointmentsService;
  let appointmentsRepository: any;
  let servicesRepository: any;
  let doctorLeaveService: any;
  let doctorServicesService: any;
  let doctorAssistantsService: any;
  let usersService: any;
  let notificationsService: any;

  beforeEach(() => {
    appointmentsRepository = {
      create: jest.fn((dto) => dto),
      save: jest.fn((entity) => Promise.resolve({ id: 1, ...entity })),
      findOneBy: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    servicesRepository = { findOneBy: jest.fn().mockResolvedValue({ id: 1, durationMinutes: 30 }) };
    doctorLeaveService = { isDoctorOnLeave: jest.fn().mockResolvedValue(false) };
    doctorServicesService = { isServiceAllowedForDoctor: jest.fn().mockResolvedValue(true) };
    doctorAssistantsService = { getAssistantIdsForDoctor: jest.fn().mockResolvedValue([]) };
    usersService = {
      findOne: jest.fn().mockResolvedValue({ id: 2, workStartTime: null, workEndTime: null, phone: '123', tajNumber: '456' }),
      findAll: jest.fn().mockResolvedValue([]),
    };
    notificationsService = { notify: jest.fn(), notifyMany: jest.fn() };

    service = new AppointmentsService(
      appointmentsRepository,
      servicesRepository,
      doctorLeaveService,
      doctorServicesService,
      doctorAssistantsService,
      usersService,
      notificationsService,
    );
  });

  it('elutasítja a múltbeli időpontra való foglalást', async () => {
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: yesterdayAt(10, 0) };
    await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    expect(appointmentsRepository.save).not.toHaveBeenCalled();
  });

  it('elutasítja az 1 évnél messzebbre eső foglalást', async () => {
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: inTwoYearsAt(10, 0) };
    await expect(service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
    expect(appointmentsRepository.save).not.toHaveBeenCalled();
  });

  it('elutasítja a foglalást, ha az orvos aznap szabadságon van', async () => {
    doctorLeaveService.isDoctorOnLeave.mockResolvedValue(true);
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
    await expect(service.create(dto)).rejects.toThrow('nem rendel');
    expect(appointmentsRepository.save).not.toHaveBeenCalled();
  });

  it('elutasítja a foglalást az orvos egyedi rendelési idején kívül', async () => {
    usersService.findOne.mockResolvedValue({ id: 2, workStartTime: '09:00', workEndTime: '12:00', phone: '123', tajNumber: '456' });
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(14, 0) };
    await expect(service.create(dto)).rejects.toThrow('rendelési ideje 09:00-12:00');
    expect(appointmentsRepository.save).not.toHaveBeenCalled();
  });

  it('engedélyezi a foglalást az orvos egyedi rendelési idején belül', async () => {
    usersService.findOne.mockResolvedValue({ id: 2, workStartTime: '09:00', workEndTime: '12:00', phone: '123', tajNumber: '456' });
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
    await expect(service.create(dto)).resolves.toBeDefined();
    expect(appointmentsRepository.save).toHaveBeenCalled();
  });

  it('elutasítja a foglalást, ha az orvos nem kínálja a kiválasztott szolgáltatást', async () => {
    doctorServicesService.isServiceAllowedForDoctor.mockResolvedValue(false);
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
    await expect(service.create(dto)).rejects.toThrow('nem kínálja ezt a szolgáltatást');
    expect(appointmentsRepository.save).not.toHaveBeenCalled();
  });

  it('elutasítja a foglalást, ha a páciens profilja hiányos (nincs telefon/TAJ)', async () => {
    usersService.findOne.mockResolvedValue({ id: 2, workStartTime: null, workEndTime: null, phone: null, tajNumber: null });
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
    await expect(service.create(dto)).rejects.toThrow('telefonszámodat és TAJ számodat');
  });

  it('sikeres foglalás esetén elmenti az időpontot', async () => {
    const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
    const result = await service.create(dto);
    expect(appointmentsRepository.create).toHaveBeenCalledWith(dto);
    expect(appointmentsRepository.save).toHaveBeenCalled();
    expect(result).toMatchObject({ doctorId: 2, serviceId: 1 });
  });

  describe('approvePendingChange', () => {
    it('hibát dob, ha nincs jóváhagyásra váró módosítás', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 5, pendingStartTime: null });
      await expect(service.approvePendingChange(5)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('jóváhagyáskor értesíti a pácienst', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({
        id: 5,
        patientId: 3,
        pendingDoctorId: 2,
        pendingServiceId: 1,
        pendingStartTime: tomorrowAt(10, 0),
        pendingEndTime: tomorrowAt(10, 30),
      });
      await service.approvePendingChange(5);
      expect(notificationsService.notify).toHaveBeenCalledWith(3, expect.stringContaining('jóváhagyták'));
    });
  });
});
