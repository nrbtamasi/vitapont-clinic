import { Controller, Get, Post, Body, Patch, Param, Delete, Request, UseGuards, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { clinicDateTimeParts } from '../common/time.util';
import { AuditLogService } from '../audit-log/audit-log.service';

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt')) // Minden időpont-végpont csak bejelentkezve érhető el
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly auditLog: AuditLogService,
  ) {}

  @Post()
  async create(@Request() req: any, @Body() createAppointmentDto: CreateAppointmentDto) {
    const created = await this.createForRole(req, createAppointmentDto);
    await this.auditLog.record(req.user.userId, 'APPOINTMENT_CREATED', 'appointment', created.id, {
      patientId: created.patientId,
      doctorId: created.doctorId,
      startTime: created.startTime,
    });
    return created;
  }

  private createForRole(req: any, createAppointmentDto: CreateAppointmentDto) {
    // A frontend (HTML <select>) mindig stringként küldi a doctorId/serviceId-t;
    // számmá alakítjuk, különben az adatbázis-egyezések (pl. orvos-szolgáltatás ellenőrzés) hibásan sosem találnak.
    this.normalizeNumericFields(createAppointmentDto);

    const role = req.user.role?.toLowerCase();

    // Patient csak saját magának foglalhat; a patientId mezőt kényszerítjük,
    // hogy más nevében (más patientId-vel) ne tudjon foglalást létrehozni.
    if (role === 'patient') {
      createAppointmentDto.patientId = req.user.userId;
      return this.appointmentsService.create(createAppointmentDto);
    }

    // A személyzet a páciens nevében foglal (pl. telefonos bejelentkezés): kötelező pácienst választani,
    // és csak olyan orvoshoz foglalhat, akinek az időpontjait kezelheti.
    if (!createAppointmentDto.patientId) {
      throw new BadRequestException('Válaszd ki a pácienst, akinek az időpontot foglalod!');
    }
    this.assertCanManageDoctor(req, createAppointmentDto.doctorId, 'Ehhez az orvoshoz nincs jogosultságod időpontot foglalni!');
    return this.appointmentsService.create(createAppointmentDto, { bookedByStaff: true });
  }

  // Orvosonkénti jogosultság (foglalás, módosítás, törlés, jóváhagyás egyaránt erre épül):
  // admin bármelyik orvos időpontjait kezelheti, orvos csak a sajátjait,
  // assistant csak a hozzá rendelt orvos(ok)ét.
  private canManageDoctor(req: any, doctorId: number): boolean {
    const role = req.user.role?.toLowerCase();
    if (role === 'admin') {
      return true;
    }
    if (role === 'doctor') {
      return Number(req.user.userId) === Number(doctorId);
    }
    if (role === 'assistant') {
      return (req.user.assignedDoctorIds || []).includes(Number(doctorId));
    }
    return false;
  }

  private assertCanManageDoctor(req: any, doctorId: number, message: string) {
    if (!this.canManageDoctor(req, doctorId)) {
      throw new ForbiddenException(message);
    }
  }

  // Meglévő időpont kezelése: a patient a sajátját, a személyzet csak a kezelt orvos(ok) időpontjait.
  // Lemondott időpont már nem módosítható / nem mondható le újra.
  private assertCanAccessAppointment(req: any, appointment: { patientId: number; doctorId: number; status?: string } | null) {
    this.assertOwnershipOrStaff(req, appointment);
    if (appointment!.status === 'CANCELLED') {
      throw new BadRequestException('Ez az időpont le van mondva, már nem módosítható.');
    }
    if (req.user.role?.toLowerCase() !== 'patient') {
      this.assertCanManageDoctor(req, appointment!.doctorId, 'Csak a saját (hozzád rendelt) orvos időpontjait kezelheted!');
    }
  }

  @Get()
  findAll(@Request() req: any) {
    return this.appointmentsService.findAll({ id: req.user.userId, role: req.user.role });
  }

  @Get(':id')
  async findOne(@Request() req: any, @Param('id') id: string) {
    const appointment = await this.appointmentsService.findOne(+id);
    this.assertOwnershipOrStaff(req, appointment);
    return appointment;
  }

  @Patch(':id')
  async update(@Request() req: any, @Param('id') id: string, @Body() updateAppointmentDto: UpdateAppointmentDto) {
    this.normalizeNumericFields(updateAppointmentDto);
    // Egy meglévő időpont páciense módosítással nem cserélhető le (más nevére írás ellen)
    delete updateAppointmentDto.patientId;
    const appointment = await this.appointmentsService.findOne(+id);
    this.assertCanAccessAppointment(req, appointment);
    this.assertNotToday(appointment);
    // A személyzet csak olyan orvoshoz helyezheti át az időpontot, akit szintén kezelhet
    if (req.user.role?.toLowerCase() !== 'patient' && updateAppointmentDto.doctorId !== undefined) {
      this.assertCanManageDoctor(req, updateAppointmentDto.doctorId, 'Ehhez az orvoshoz nincs jogosultságod áthelyezni az időpontot!');
    }
    // Patient módosítási kérése staff jóváhagyásáig "pending" marad; staff módosítása azonnal érvénybe lép.
    const isPatient = req.user.role?.toLowerCase() === 'patient';
    const result = await this.appointmentsService.update(+id, updateAppointmentDto, req.user.role);
    await this.auditLog.record(req.user.userId, isPatient ? 'APPOINTMENT_CHANGE_REQUESTED' : 'APPOINTMENT_UPDATED', 'appointment', +id, {
      changedFields: Object.keys(updateAppointmentDto).filter((key) => (updateAppointmentDto as any)[key] !== undefined),
      startTime: updateAppointmentDto.startTime,
      doctorId: updateAppointmentDto.doctorId,
    });
    return result;
  }

  // Lemondás: fizikai törlés helyett CANCELLED státusz (lásd AppointmentsService.cancel)
  @Delete(':id')
  async remove(@Request() req: any, @Param('id') id: string) {
    const appointment = await this.appointmentsService.findOne(+id);
    this.assertCanAccessAppointment(req, appointment);
    this.assertNotToday(appointment);
    const result = await this.appointmentsService.cancel(+id, { id: req.user.userId, role: req.user.role });
    await this.auditLog.record(req.user.userId, 'APPOINTMENT_CANCELLED', 'appointment', +id, {
      patientId: appointment!.patientId,
      doctorId: appointment!.doctorId,
      startTime: appointment!.startTime,
    });
    return result;
  }

  // Staff (admin/doctor/assistant) jóváhagyja a patient által kért módosítást: a javasolt adatok lépnek életbe.
  // Csak a kezelt orvos(ok) időpontjait lehet elbírálni (orvos: saját, assistant: hozzá rendelt).
  @Post(':id/approve')
  async approve(@Request() req: any, @Param('id') id: string) {
    await this.assertCanReview(req, +id);
    const result = await this.appointmentsService.approvePendingChange(+id);
    await this.auditLog.record(req.user.userId, 'APPOINTMENT_CHANGE_APPROVED', 'appointment', +id, { startTime: result?.startTime });
    return result;
  }

  // Staff elutasítja a kért módosítást: az eredeti időpont marad érvényben.
  @Post(':id/reject')
  async reject(@Request() req: any, @Param('id') id: string) {
    await this.assertCanReview(req, +id);
    const result = await this.appointmentsService.rejectPendingChange(+id);
    await this.auditLog.record(req.user.userId, 'APPOINTMENT_CHANGE_REJECTED', 'appointment', +id);
    return result;
  }

  // Jóváhagyás/elutasítás jogosultsága: patient soha; a személyzet csak a kezelt orvos(ok) időpontjaihoz.
  private async assertCanReview(req: any, appointmentId: number) {
    assertStaff(req);
    const appointment = await this.appointmentsService.findOne(appointmentId);
    if (!appointment) {
      throw new NotFoundException('Az időpont nem található.');
    }
    this.assertCanManageDoctor(req, appointment.doctorId, 'Csak a saját (hozzád rendelt) orvos időpontjainak módosítását bírálhatod el!');
  }

  // Patient csak a saját időpontját nézheti/módosíthatja/törölheti (megtekintésnél a személyzet bármelyiket).
  private assertOwnershipOrStaff(req: any, appointment: { patientId: number } | null) {
    if (!appointment) {
      throw new NotFoundException('Az időpont nem található.');
    }
    if (req.user.role?.toLowerCase() === 'patient' && String(appointment.patientId) !== String(req.user.userId)) {
      throw new ForbiddenException('Nincs jogosultságod más időpontjához hozzáférni!');
    }
  }

  // A HTML <select>/<input> mezők mindig stringet küldenek; a doctorId/serviceId/patientId
  // FK-oszlopoknak számnak kell lenniük, különben a TypeORM where-egyezések hibásan nem találnak semmit.
  private normalizeNumericFields(dto: Partial<CreateAppointmentDto>) {
    if (dto.doctorId !== undefined) dto.doctorId = Number(dto.doctorId);
    if (dto.serviceId !== undefined) dto.serviceId = Number(dto.serviceId);
    if (dto.patientId !== undefined) dto.patientId = Number(dto.patientId);
  }

  // Az aznapra eső időpontot már senki sem módosíthatja/törölheti (túl kevés az előzetes értesítési idő).
  // A "mai nap" magyar idő szerint értendő (korábban UTC-ben számolt, ami éjfél után 1-2 óráig eltért).
  private assertNotToday(appointment: { startTime: Date | string } | null) {
    if (!appointment) {
      return;
    }
    const apptDate = clinicDateTimeParts(appointment.startTime).date;
    const todayDate = clinicDateTimeParts(new Date()).date;
    if (apptDate === todayDate) {
      throw new BadRequestException('A mai napra eső időpontot már nem lehet módosítani!');
    }
  }
}
