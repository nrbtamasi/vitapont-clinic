import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DoctorAssistantsService } from './doctor-assistants.service';
import { DoctorAssistantsController } from './doctor-assistants.controller';
import { DoctorAssistant } from './entities/doctor-assistant.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DoctorAssistant])],
  controllers: [DoctorAssistantsController],
  providers: [DoctorAssistantsService],
  exports: [DoctorAssistantsService],
})
export class DoctorAssistantsModule {}
