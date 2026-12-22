import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';
import { Appointment } from './entities/appointment.entity';
import { Service } from '../services/entities/service.entity';
import { DoctorLeaveModule } from '../doctor-leave/doctor-leave.module';
import { DoctorServicesModule } from '../doctor-services/doctor-services.module';
import { DoctorAssistantsModule } from '../doctor-assistants/doctor-assistants.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditLogModule } from '../audit-log/audit-log.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Appointment, Service]),
    DoctorLeaveModule,
    DoctorServicesModule,
    DoctorAssistantsModule,
    UsersModule,
    NotificationsModule,
    AuditLogModule,
  ],
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
})
export class AppointmentsModule {}