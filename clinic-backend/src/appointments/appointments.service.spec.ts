import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';

// A service-t közvetlenül, kézzel írt mock függőségekkel példányosítjuk (adatbázis nélkül): így az
// üzleti szabályok (múlt, foglalási ablak, szabadnap, rendelési idő, szolgáltatás, ütközés) izoláltan
// tesztelhetők. A tesztek a rendelő időzónájában futnak (test/setup-timezone.ts), így pl. a
// "holnap 10:00" budapesti időt jelent.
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
  let overlapQuery: any;

  beforeEach(() => {
    overlapQuery = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
    };
    appointmentsRepository = {
      create: jest.fn((dto) => dto),
      save: jest.fn((entity) => Promise.resolve({ id: 1, ...entity })),
      findOneBy: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(() => overlapQuery),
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
    expect(appointmentsRepository.create).toHaveBeenCalledWith(expect.objectContaining({ doctorId: 2, serviceId: 1, patientId: 3 }));
    expect(appointmentsRepository.save).toHaveBeenCalled();
    expect(result).toMatchObject({ doctorId: 2, serviceId: 1 });
  });

  describe('befejezési idő (szerveroldali számítás)', () => {
    it('a vége = kezdés + a szolgáltatás időtartama, a kliens által küldött értéket felülírja', async () => {
      servicesRepository.findOneBy.mockResolvedValue({ id: 2, durationMinutes: 45 });
      const start = tomorrowAt(10, 0);
      const dto: any = { doctorId: 2, serviceId: 2, patientId: 3, startTime: start.toISOString(), endTime: tomorrowAt(9, 0).toISOString() };
      await service.create(dto);
      const saved = appointmentsRepository.create.mock.calls[0][0];
      expect(new Date(saved.endTime).getTime() - start.getTime()).toBe(45 * 60_000);
    });

    it('elutasítja, ha a vizsgálat vége túlnyúlna a rendelési időn (17:45 + 45 perc)', async () => {
      servicesRepository.findOneBy.mockResolvedValue({ id: 2, durationMinutes: 45 });
      const dto: any = { doctorId: 2, serviceId: 2, patientId: 3, startTime: tomorrowAt(17, 45) };
      await expect(service.create(dto)).rejects.toThrow('18:30-kor érne véget');
      expect(appointmentsRepository.save).not.toHaveBeenCalled();
    });

    it('elutasítja a nem létező szolgáltatást', async () => {
      servicesRepository.findOneBy.mockResolvedValue(null);
      const dto: any = { doctorId: 2, serviceId: 999, patientId: 3, startTime: tomorrowAt(10, 0) };
      await expect(service.create(dto)).rejects.toThrow('nem létezik');
    });
  });

  describe('ütközésvizsgálat (dupla foglalás ellen)', () => {
    it('elutasítja a foglalást, ha az orvos sávja már foglalt', async () => {
      overlapQuery.getCount.mockResolvedValue(1);
      const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
      expect(appointmentsRepository.save).not.toHaveBeenCalled();
    });

    it('a lemondott időpontokat kihagyja, és a jóváhagyásra váró sávokat is vizsgálja', async () => {
      const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
      await service.create(dto);
      expect(overlapQuery.where).toHaveBeenCalledWith('a.status <> :cancelled', expect.objectContaining({ cancelled: 'CANCELLED' }));
    });

    it('egyidejű foglalásnál az adatbázis EXCLUDE megkötésének hibáját 409-re fordítja', async () => {
      appointmentsRepository.save.mockRejectedValue({ code: '23P01' });
      const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('módosításnál a módosított időpont önmagával nem ütközik', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 8, doctorId: 2, serviceId: 1, startTime: tomorrowAt(9, 0) });
      await service.update(8, { startTime: tomorrowAt(11, 0).toISOString() } as any, 'ADMIN');
      expect(overlapQuery.andWhere).toHaveBeenCalledWith('a.id <> :excludeAppointmentId', { excludeAppointmentId: 8 });
    });

    it('a páciens módosítási kérése sem kérhet foglalt sávot', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 8, doctorId: 2, serviceId: 1, startTime: tomorrowAt(9, 0), pendingStartTime: null });
      overlapQuery.getCount.mockResolvedValue(1);
      await expect(service.update(8, { startTime: tomorrowAt(11, 0).toISOString() } as any, 'PATIENT')).rejects.toBeInstanceOf(ConflictException);
      expect(appointmentsRepository.update).not.toHaveBeenCalled();
    });

    it('nem hagyható jóvá a kérés, ha a kért sávot időközben elfoglalták', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({
        id: 5, patientId: 3, pendingDoctorId: 2, pendingServiceId: 1,
        pendingStartTime: tomorrowAt(10, 0), pendingEndTime: tomorrowAt(10, 30),
      });
      overlapQuery.getCount.mockResolvedValue(1);
      await expect(service.approvePendingChange(5)).rejects.toBeInstanceOf(ConflictException);
      expect(appointmentsRepository.update).not.toHaveBeenCalled();
      expect(notificationsService.notify).not.toHaveBeenCalled();
    });
  });

  describe('foglalás a személyzet által, a páciens nevében', () => {
    it('letiltott páciensnek nem foglalható időpont', async () => {
      usersService.findOne.mockImplementation((id: number) =>
        Promise.resolve(id === 3 ? { id: 3, role: 'PATIENT', isBlocked: true, phone: '1', tajNumber: '2' } : { id: 2, workStartTime: null, workEndTime: null }),
      );
      const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
      await expect(service.create(dto, { bookedByStaff: true })).rejects.toThrow('le van tiltva');
    });

    it('a sikeres foglalásról értesíti a pácienst', async () => {
      usersService.findOne.mockImplementation((id: number) =>
        Promise.resolve(id === 3 ? { id: 3, role: 'PATIENT', isBlocked: false, phone: '1', tajNumber: '2' } : { id: 2, workStartTime: null, workEndTime: null }),
      );
      const dto: any = { doctorId: 2, serviceId: 1, patientId: 3, startTime: tomorrowAt(10, 0) };
      await service.create(dto, { bookedByStaff: true });
      expect(notificationsService.notify).toHaveBeenCalledWith(3, expect.stringContaining('Új időpontot rögzítettek'));
    });
  });

  describe('lemondás (soft delete)', () => {
    it('nem törli a sort, hanem CANCELLED státuszra állítja, rögzítve ki és mikor mondta le', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 9, patientId: 3, doctorId: 2, status: 'BOOKED', startTime: tomorrowAt(10, 0) });
      await service.cancel(9, { id: 4, role: 'ASSISTANT' });
      expect(appointmentsRepository.delete).not.toHaveBeenCalled();
      expect(appointmentsRepository.update).toHaveBeenCalledWith(9, expect.objectContaining({
        status: 'CANCELLED', cancelledById: 4, cancelledAt: expect.any(Date), pendingStartTime: null,
      }));
    });

    it('a személyzet lemondásáról a pácienst, a páciensééről az orvost értesíti', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 9, patientId: 3, doctorId: 2, status: 'BOOKED', startTime: tomorrowAt(10, 0) });
      await service.cancel(9, { id: 4, role: 'ASSISTANT' });
      expect(notificationsService.notify).toHaveBeenCalledWith(3, expect.stringContaining('lemondták'));
      await service.cancel(9, { id: 3, role: 'PATIENT' });
      expect(notificationsService.notifyMany).toHaveBeenCalledWith([2], expect.stringContaining('lemondta'));
    });

    it('már lemondott időpont nem mondható le újra', async () => {
      appointmentsRepository.findOneBy.mockResolvedValue({ id: 9, status: 'CANCELLED' });
      await expect(service.cancel(9, { id: 1, role: 'ADMIN' })).rejects.toThrow('már le van mondva');
    });

    it('a naptár listájából kimaradnak a lemondott időpontok', async () => {
      appointmentsRepository.find.mockResolvedValue([]);
      await service.findAll({ id: 1, role: 'ADMIN' });
      expect(appointmentsRepository.find.mock.calls[0][0].where.status).toBeDefined();
    });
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
