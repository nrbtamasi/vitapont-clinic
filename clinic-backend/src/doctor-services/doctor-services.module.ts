import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DoctorServicesService } from './doctor-services.service';
import { DoctorServicesController } from './doctor-services.controller';
import { DoctorService } from './entities/doctor-service.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DoctorService])],
  controllers: [DoctorServicesController],
  providers: [DoctorServicesService],
  exports: [DoctorServicesService],
})
export class DoctorServicesModule {}
