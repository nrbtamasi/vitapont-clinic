import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DoctorLeaveService } from './doctor-leave.service';
import { DoctorLeaveController } from './doctor-leave.controller';
import { DoctorLeaveDay } from './entities/doctor-leave-day.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DoctorLeaveDay])],
  controllers: [DoctorLeaveController],
  providers: [DoctorLeaveService],
  exports: [DoctorLeaveService],
})
export class DoctorLeaveModule {}
