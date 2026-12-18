import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DoctorLeaveDay } from './entities/doctor-leave-day.entity';
import { CreateDoctorLeaveDayDto } from './dto/create-doctor-leave-day.dto';
import { PUBLIC_USER_FIELDS } from '../users/users.service';

@Injectable()
export class DoctorLeaveService {
  constructor(
    @InjectRepository(DoctorLeaveDay)
    private leaveRepository: Repository<DoctorLeaveDay>,
  ) {}

  async create(createDto: CreateDoctorLeaveDayDto) {
    const existing = await this.leaveRepository.findOneBy({
      doctorId: createDto.doctorId,
      date: createDto.date,
    });
    if (existing) {
      throw new ConflictException('Ez a nap már meg van jelölve szabadnapként ennél az orvosnál!');
    }

    const newLeaveDay = this.leaveRepository.create(createDto);
    return this.leaveRepository.save(newLeaveDay);
  }

  findAll() {
    return this.leaveRepository.find({
      relations: { doctor: true },
      select: { id: true, doctorId: true, date: true, createdAt: true, doctor: PUBLIC_USER_FIELDS },
      order: { date: 'ASC' },
    });
  }

  findOne(id: number) {
    return this.leaveRepository.findOneBy({ id });
  }

  async remove(id: number) {
    await this.leaveRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú szabadnap sikeresen törölve lett.` };
  }

  // Az appointments modul ezt hívja meg foglaláskor: valóban szabadságon van-e az orvos aznap.
  async isDoctorOnLeave(doctorId: number, dateStr: string): Promise<boolean> {
    const found = await this.leaveRepository.findOneBy({ doctorId, date: dateStr });
    return !!found;
  }
}
