import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';
import { Appointment } from './entities/appointment.entity';
import { DoctorLeaveModule } from '../doctor-leave/doctor-leave.module';
import { DoctorServicesModule } from '../doctor-services/doctor-services.module';
import { DoctorAssistantsModule } from '../doctor-assistants/doctor-assistants.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Appointment]),
    DoctorLeaveModule,
    DoctorServicesModule,
    DoctorAssistantsModule,
    UsersModule,
    NotificationsModule,
  ],
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
})
export class AppointmentsModule {}