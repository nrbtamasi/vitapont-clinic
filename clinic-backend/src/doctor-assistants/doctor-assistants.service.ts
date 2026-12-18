import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DoctorAssistant } from './entities/doctor-assistant.entity';
import { CreateDoctorAssistantDto } from './dto/create-doctor-assistant.dto';
import { PUBLIC_USER_FIELDS } from '../users/users.service';

@Injectable()
export class DoctorAssistantsService {
  constructor(
    @InjectRepository(DoctorAssistant)
    private doctorAssistantsRepository: Repository<DoctorAssistant>,
  ) {}

  async create(createDto: CreateDoctorAssistantDto) {
    const existing = await this.doctorAssistantsRepository.findOneBy({
      doctorId: createDto.doctorId,
      assistantId: createDto.assistantId,
    });
    if (existing) {
      throw new ConflictException('Ez az asszisztens már hozzá van rendelve ehhez az orvoshoz!');
    }

    const newMapping = this.doctorAssistantsRepository.create(createDto);
    return this.doctorAssistantsRepository.save(newMapping);
  }

  findAll() {
    return this.doctorAssistantsRepository.find({
      relations: { doctor: true, assistant: true },
      select: { id: true, doctorId: true, assistantId: true, doctor: PUBLIC_USER_FIELDS, assistant: PUBLIC_USER_FIELDS },
      order: { doctorId: 'ASC' },
    });
  }

  findOne(id: number) {
    return this.doctorAssistantsRepository.findOneBy({ id });
  }

  async remove(id: number) {
    await this.doctorAssistantsRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú hozzárendelés sikeresen törölve lett.` };
  }

  // Az összes orvos azonosítója, akihez az adott asszisztens hozzá van rendelve - a JWT payload-hoz
  // (bejelentkezéskor), illetve a jogosultság-ellenőrzésekhez (minden kérésnél frissen lekérdezve).
  async getDoctorIdsForAssistant(assistantId: number): Promise<number[]> {
    const rows = await this.doctorAssistantsRepository.find({ where: { assistantId } });
    return rows.map((r) => r.doctorId);
  }

  // Az adott orvoshoz rendelt összes asszisztens azonosítója - pl. értesítés küldéséhez.
  async getAssistantIdsForDoctor(doctorId: number): Promise<number[]> {
    const rows = await this.doctorAssistantsRepository.find({ where: { doctorId } });
    return rows.map((r) => r.assistantId);
  }
}
