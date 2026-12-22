import { Injectable, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { Appointment } from './entities/appointment.entity';
import { Service } from '../services/entities/service.entity';
import { PUBLIC_USER_FIELDS, UsersService } from '../users/users.service';
import { DoctorLeaveService } from '../doctor-leave/doctor-leave.service';
import { DoctorServicesService } from '../doctor-services/doctor-services.service';
import { DoctorAssistantsService } from '../doctor-assistants/doctor-assistants.service';
import { NotificationsService } from '../notifications/notifications.service';

// Postgres hibakód az EXCLUDE megkötés megsértésére (lásd AppointmentOverlapExclusion migráció)
const EXCLUSION_VIOLATION = '23P01';
const OVERLAP_MESSAGE = 'A választott orvos ebben az időpontban már foglalt (vagy a vizsgálat belelógna egy másik foglalásba)!';

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment)
    private appointmentsRepository: Repository<Appointment>,
    @InjectRepository(Service)
    private servicesRepository: Repository<Service>,
    private doctorLeaveService: DoctorLeaveService,
    private doctorServicesService: DoctorServicesService,
    private doctorAssistantsService: DoctorAssistantsService,
    private usersService: UsersService,
    private notificationsService: NotificationsService,
  ) {}

  // options.bookedByStaff: a személyzet foglal a páciens nevében - ilyenkor ellenőrizzük, hogy valóban
  // aktív páciensről van-e szó, és a foglalásról értesítjük a pácienst.
  async create(createAppointmentDto: CreateAppointmentDto, options: { bookedByStaff?: boolean } = {}) {
    this.assertNotInPast(createAppointmentDto.startTime);
    this.assertWithinBookingWindow(createAppointmentDto.startTime);
    // A befejezést mindig a szerver számolja a szolgáltatás időtartamából (a kliens értékét felülírjuk)
    const endTime = await this.computeEndTime(createAppointmentDto.serviceId, createAppointmentDto.startTime);
    createAppointmentDto.endTime = endTime.toISOString();
    await this.assertDoctorAvailable(createAppointmentDto.doctorId, createAppointmentDto.startTime, endTime);
    await this.assertServiceAllowed(createAppointmentDto.doctorId, createAppointmentDto.serviceId);
    await this.assertNoOverlap(createAppointmentDto.doctorId, createAppointmentDto.startTime, endTime);
    if (options.bookedByStaff) {
      await this.assertBookablePatient(createAppointmentDto.patientId!);
    } else if (createAppointmentDto.patientId) {
      await this.assertPatientProfileComplete(createAppointmentDto.patientId);
    }
    const newAppointment = this.appointmentsRepository.create(createAppointmentDto);
    const saved = await this.withOverlapGuard(this.appointmentsRepository.save(newAppointment));

    if (options.bookedByStaff) {
      await this.notificationsService.notify(
        createAppointmentDto.patientId!,
        `Új időpontot rögzítettek számodra: ${this.formatDateTime(createAppointmentDto.startTime)}.`,
      );
    }
    return saved;
  }

  // Személyzeti foglalásnál: a kiválasztott felhasználó létező, nem tiltott páciens legyen, kitöltött profillal.
  private async assertBookablePatient(patientId: number) {
    const patient = await this.usersService.findOne(patientId);
    if (!patient || patient.role?.toLowerCase() !== 'patient') {
      throw new BadRequestException('A kiválasztott felhasználó nem páciens!');
    }
    if (patient.isBlocked) {
      throw new BadRequestException('A kiválasztott páciens le van tiltva, nem foglalható számára időpont!');
    }
    if (!patient.phone || !patient.tajNumber) {
      throw new BadRequestException('A páciens profiljából hiányzik a telefonszám vagy a TAJ szám, előbb ezeket kell kitölteni!');
    }
  }

  // Értesítésekhez: "2026. 12. 21. 09:30" formátum, magyar időzónában
  private formatDateTime(value: string | Date): string {
    return new Date(value).toLocaleString('hu-HU', {
      timeZone: 'Europe/Budapest',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
  }

  // Ütközésvizsgálat (dupla foglalás ellen): az orvosnak a [start, end) sávban nem lehet másik, nem lemondott
  // időpontja - sem érvényes, sem jóváhagyásra váró (pending) módosításként kért. Ugyanaz a szabály, mint
  // a frontend checkOverlap-jében, de itt a szerver kényszeríti ki, így közvetlen API-hívással sem kerülhető meg.
  // excludeAppointmentId: módosításnál/jóváhagyásnál a módosított időpont önmagával nem ütközik.
  private async assertNoOverlap(doctorId: number, startTime: string | Date, endTime: string | Date, excludeAppointmentId?: number) {
    // Date objektumként adjuk át, hogy a "timestamp" (időzóna nélküli) oszlophoz ugyanúgy, helyi időként
    // hasonlítson, ahogy a TypeORM mentéskor tárolja
    const params = { doctorId, start: new Date(startTime), end: new Date(endTime), cancelled: 'CANCELLED' };
    const query = this.appointmentsRepository
      .createQueryBuilder('a')
      .where('a.status <> :cancelled', params)
      .andWhere(
        new Brackets((qb) => {
          qb.where('a.doctor_id = :doctorId AND a.start_time < :end AND a.end_time > :start', params).orWhere(
            'a.pending_doctor_id = :doctorId AND a.pending_start_time < :end AND a.pending_end_time > :start',
            params,
          );
        }),
      );
    if (excludeAppointmentId) {
      query.andWhere('a.id <> :excludeAppointmentId', { excludeAppointmentId });
    }
    if ((await query.getCount()) > 0) {
      throw new ConflictException(OVERLAP_MESSAGE);
    }
  }

  // Versenyhelyzet esetén (két egyidejű foglalás ugyanarra a sávra) a fenti ellenőrzés mindkét kérésnél
  // átmehet - ilyenkor az adatbázis EXCLUDE megkötése utasítja el a másodikat, amit itt 409-re fordítunk.
  private async withOverlapGuard<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (err: any) {
      if (err?.code === EXCLUSION_VIOLATION || err?.driverError?.code === EXCLUSION_VIOLATION) {
        throw new ConflictException(OVERLAP_MESSAGE);
      }
      throw err;
    }
  }

  // Az időpont vége = kezdés + a szolgáltatás időtartama. Így a vége nem kerülhet a kezdés elé, és a
  // vizsgálat hossza sem függ attól, mit küld a kliens.
  private async computeEndTime(serviceId: number, startTime: string | Date): Promise<Date> {
    const service = await this.servicesRepository.findOneBy({ id: serviceId });
    if (!service) {
      throw new BadRequestException('A választott szolgáltatás nem létezik!');
    }
    return new Date(new Date(startTime).getTime() + service.durationMinutes * 60_000);
  }

  // Múltbeli időpontra nem lehet foglalni
  private assertNotInPast(startTime: string | Date) {
    if (new Date(startTime) < new Date()) {
      throw new BadRequestException('Múltbeli időpontra nem lehet foglalni!');
    }
  }

  // Legfeljebb 1 évvel előre lehet időpontot foglalni
  private assertWithinBookingWindow(startTime: string | Date) {
    const maxDate = new Date();
    maxDate.setFullYear(maxDate.getFullYear() + 1);
    if (new Date(startTime) > maxDate) {
      throw new BadRequestException('Legfeljebb 1 évvel előre lehet időpontot foglalni!');
    }
  }

  // Foglalás előtt a páciensnek ki kell töltenie a telefonszámát és TAJ számát a profiljában
  // (regisztrációkor ezek még nincsenek megadva).
  private async assertPatientProfileComplete(patientId: number) {
    const patient = await this.usersService.findOne(patientId);
    if (!patient?.phone || !patient?.tajNumber) {
      throw new BadRequestException('A foglaláshoz előbb töltsd ki a telefonszámodat és TAJ számodat a profilodban!');
    }
  }

  findOne(id: number) {
    return this.appointmentsRepository.findOneBy({ id });
  }

  // requesterRole: patient esetén a módosítás nem lép azonnal érvénybe, hanem "pending" (jóváhagyásra váró)
  // állapotba kerül - staff (admin/doctor/assistant) módosítása viszont, mint eddig, azonnal alkalmazódik.
  async update(id: number, updateAppointmentDto: UpdateAppointmentDto, requesterRole?: string) {
    const isPatientRequest = requesterRole?.toLowerCase() === 'patient';
    // A befejezést nem a klienstől vesszük át, hanem lent, a szolgáltatás időtartamából számoljuk újra
    delete updateAppointmentDto.endTime;

    // Nincs módosítandó mező (pl. üres kérés): a TypeORM üres update-re hibát dobna, ezért nem csinálunk semmit
    if (Object.values(updateAppointmentDto).every((value) => value === undefined)) {
      throw new BadRequestException('Nincs módosítandó adat!');
    }

    if (isPatientRequest) {
      return this.requestPendingChange(id, updateAppointmentDto);
    }

    // Csak akkor kell újra ellenőrizni, ha az orvos, az időpont vagy a szolgáltatás változik
    if (
      updateAppointmentDto.doctorId !== undefined ||
      updateAppointmentDto.startTime !== undefined ||
      updateAppointmentDto.serviceId !== undefined
    ) {
      const current = await this.findOne(id);
      const effectiveDoctorId = updateAppointmentDto.doctorId ?? current?.doctorId;
      const effectiveStart = updateAppointmentDto.startTime ?? current?.startTime;
      const effectiveServiceId = updateAppointmentDto.serviceId ?? current?.serviceId;

      if (effectiveStart) {
        this.assertNotInPast(effectiveStart);
        this.assertWithinBookingWindow(effectiveStart);
      }
      if (!current || !effectiveDoctorId || !effectiveStart || !effectiveServiceId) {
        throw new BadRequestException('Az időpont nem található.');
      }
      const effectiveEnd = await this.computeEndTime(effectiveServiceId, effectiveStart);
      updateAppointmentDto.endTime = effectiveEnd.toISOString();
      await this.assertDoctorAvailable(effectiveDoctorId, effectiveStart, effectiveEnd);
      await this.assertServiceAllowed(effectiveDoctorId, effectiveServiceId);
      await this.assertNoOverlap(effectiveDoctorId, effectiveStart, effectiveEnd, id);
    }
    await this.withOverlapGuard(this.appointmentsRepository.update(id, updateAppointmentDto));
    return this.findOne(id);
  }

  // A patient kérése: a javasolt új adatokat a "pending" mezőkbe mentjük, az eredeti időpont
  // (fent) változatlanul, "foglaltként" marad staff jóváhagyásáig.
  private async requestPendingChange(id: number, updateAppointmentDto: UpdateAppointmentDto) {
    const current = await this.findOne(id);
    if (!current) {
      return null;
    }
    if (current.pendingStartTime) {
      throw new BadRequestException('Már van egy jóváhagyásra váró módosítási kérésed erre az időpontra!');
    }

    const effectiveDoctorId = updateAppointmentDto.doctorId ?? current.doctorId;
    const effectiveServiceId = updateAppointmentDto.serviceId ?? current.serviceId;
    const effectiveStart = updateAppointmentDto.startTime ?? current.startTime;

    this.assertNotInPast(effectiveStart);
    this.assertWithinBookingWindow(effectiveStart);
    const effectiveEnd = await this.computeEndTime(effectiveServiceId, effectiveStart);
    await this.assertDoctorAvailable(effectiveDoctorId, effectiveStart, effectiveEnd);
    await this.assertServiceAllowed(effectiveDoctorId, effectiveServiceId);
    await this.assertNoOverlap(effectiveDoctorId, effectiveStart, effectiveEnd, id);

    await this.appointmentsRepository.update(id, {
      pendingDoctorId: effectiveDoctorId,
      pendingServiceId: effectiveServiceId,
      pendingStartTime: effectiveStart as any,
      pendingEndTime: effectiveEnd as any,
    });

    // Értesítjük az (eredeti) orvost és a hozzá rendelt asszisztens(eke)t, hogy jóváhagyásra vár egy módosítás
    await this.notifyDoctorAndAssistants(
      current.doctorId,
      'Új módosítási kérés érkezett, jóváhagyásra vár egy időpont.',
    );

    return this.findOne(id);
  }

  // A megadott orvosnak és a hozzá rendelt összes asszisztensnek elküldi ugyanazt az értesítést
  private async notifyDoctorAndAssistants(doctorId: number, message: string) {
    const assistantIds = await this.doctorAssistantsService.getAssistantIdsForDoctor(doctorId);
    const recipientIds = [doctorId, ...assistantIds];
    await this.notificationsService.notifyMany(recipientIds, message);
  }

  // Staff (admin/assistant) jóváhagyja a függőben lévő módosítást: a javasolt adatok lépnek életbe.
  async approvePendingChange(id: number) {
    const current = await this.findOne(id);
    if (!current?.pendingStartTime) {
      throw new BadRequestException('Nincs jóváhagyásra váró módosítás ehhez az időponthoz.');
    }

    // Jóváhagyáskor is újra ellenőrizzük, hátha időközben megváltozott a helyzet (pl. az orvos szabadnapos lett)
    await this.assertDoctorAvailable(current.pendingDoctorId!, current.pendingStartTime, current.pendingEndTime!);
    if (current.pendingServiceId) {
      await this.assertServiceAllowed(current.pendingDoctorId!, current.pendingServiceId);
    }
    // Időközben (pl. a személyzet által) foglalt sáv esetén a kérés nem hagyható jóvá
    await this.assertNoOverlap(current.pendingDoctorId!, current.pendingStartTime, current.pendingEndTime!, id);

    await this.withOverlapGuard(this.appointmentsRepository.update(id, {
      doctorId: current.pendingDoctorId!,
      serviceId: current.pendingServiceId!,
      startTime: current.pendingStartTime,
      endTime: current.pendingEndTime!,
      pendingDoctorId: null,
      pendingServiceId: null,
      pendingStartTime: null,
      pendingEndTime: null,
    }));

    await this.notificationsService.notify(current.patientId, 'Az időpont-módosítási kérésedet jóváhagyták.');

    return this.findOne(id);
  }

  // Staff elutasítja a függőben lévő módosítást: az eredeti időpont marad érvényben, a kérés törlődik.
  async rejectPendingChange(id: number) {
    const current = await this.findOne(id);
    if (!current?.pendingStartTime) {
      throw new BadRequestException('Nincs jóváhagyásra váró módosítás ehhez az időponthoz.');
    }
    await this.appointmentsRepository.update(id, {
      pendingDoctorId: null,
      pendingServiceId: null,
      pendingStartTime: null,
      pendingEndTime: null,
    });

    await this.notificationsService.notify(
      current.patientId,
      'Az időpont-módosítási kérésedet elutasították, az eredeti időpontod maradt érvényben.',
    );

    return this.findOne(id);
  }

  // Az adott orvos az adott napon nincs-e szabadságra jelentve, és a kért időpont (kezdete ÉS vége)
  // beleesik-e az orvos saját rendelési idejébe (ha nincs egyedileg beállítva, 08:00-18:00 érvényes).
  private async assertDoctorAvailable(doctorId: number, startTime: string | Date, endTime: string | Date) {
    // Helyi (nem UTC) dátum/idő mezőkből számolunk, hogy elkerüljük az időzóna-eltolódásból adódó
    // hibás napra/órára illesztést (lásd a hónap-nézeti "van szabad időpont" jelzésnél talált hasonló hibát).
    const start = new Date(startTime);
    const year = start.getFullYear();
    const month = (start.getMonth() + 1).toString().padStart(2, '0');
    const day = start.getDate().toString().padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    const onLeave = await this.doctorLeaveService.isDoctorOnLeave(doctorId, dateStr);
    if (onLeave) {
      throw new BadRequestException('A választott orvos ezen a napon nem rendel, nem foglalható rá időpont!');
    }

    const doctor = await this.usersService.findOne(doctorId);
    const workStart = doctor?.workStartTime || '08:00';
    const workEnd = doctor?.workEndTime || '18:00';
    const hh = start.getHours().toString().padStart(2, '0');
    const mm = start.getMinutes().toString().padStart(2, '0');
    const timeStr = `${hh}:${mm}`;
    if (timeStr < workStart || timeStr >= workEnd) {
      throw new BadRequestException(
        `A választott orvos rendelési ideje ${workStart}-${workEnd}, ezen kívül nem foglalható rá időpont!`,
      );
    }
    // A vizsgálat végének is a rendelési időn belül kell lennie (pl. 17:45-ös kezdés 45 perces
    // vizsgálattal már túlnyúlna a 18:00-s záráson), és ugyanarra a napra kell esnie.
    const end = new Date(endTime);
    const endTimeStr = `${end.getHours().toString().padStart(2, '0')}:${end.getMinutes().toString().padStart(2, '0')}`;
    if (end.toDateString() !== start.toDateString() || endTimeStr > workEnd) {
      throw new BadRequestException(
        `A vizsgálat ${endTimeStr}-kor érne véget, de a választott orvos rendelési ideje ${workEnd}-ig tart!`,
      );
    }
  }

  // Az adott orvos kínálja-e egyáltalán a kiválasztott szolgáltatást
  private async assertServiceAllowed(doctorId: number, serviceId: number) {
    const allowed = await this.doctorServicesService.isServiceAllowedForDoctor(doctorId, serviceId);
    if (!allowed) {
      throw new BadRequestException('A választott orvos nem kínálja ezt a szolgáltatást!');
    }
  }

  async remove(id: number) {
    await this.appointmentsRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú időpont sikeresen törölve lett.` };
  }

  async findAll(viewer?: { id: number; role: string }) {
    const appointments = await this.appointmentsRepository.find({
      // Új TypeORM szintaxis: objektumként adjuk meg, true értékekkel
      relations: {
        patient: true,
        doctor: true,
        service: true,
        pendingDoctor: true,
      },
      // A beágyazott patient/doctor objektumból a passwordHash sosem töltődik be, ezért ki sem kerülhet a válaszban
      select: {
        id: true,
        patientId: true,
        doctorId: true,
        serviceId: true,
        startTime: true,
        endTime: true,
        status: true,
        createdAt: true,
        patient: PUBLIC_USER_FIELDS,
        doctor: PUBLIC_USER_FIELDS,
        pendingDoctorId: true,
        pendingServiceId: true,
        pendingStartTime: true,
        pendingEndTime: true,
        pendingDoctor: PUBLIC_USER_FIELDS,
      },
      order: {
        startTime: 'ASC'
      }
    });

    // A személyzet mindent lát. A patient a naptárhoz (foglalt sávok, ütközésellenőrzés)
    // mindenki időpontját megkapja, de más páciensek személyes adatait (nevét) nem.
    // A pending mezőket (a foglalt sáv kiszámításához) mindenki megkapja, senkitől nem rejtjük el.
    if (!viewer || viewer.role?.toLowerCase() !== 'patient') {
      return appointments;
    }

    return appointments.map((apt) => {
      if (apt.patientId === viewer.id) {
        return apt;
      }
      const { patient, ...rest } = apt;
      return rest;
    });
  }
}
