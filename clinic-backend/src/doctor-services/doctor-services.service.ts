import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DoctorService } from './entities/doctor-service.entity';
import { CreateDoctorServiceDto } from './dto/create-doctor-service.dto';
import { PUBLIC_USER_FIELDS } from '../users/users.service';

@Injectable()
export class DoctorServicesService {
  constructor(
    @InjectRepository(DoctorService)
    private doctorServicesRepository: Repository<DoctorService>,
  ) {}

  async create(createDto: CreateDoctorServiceDto) {
    const existing = await this.doctorServicesRepository.findOneBy({
      doctorId: createDto.doctorId,
      serviceId: createDto.serviceId,
    });
    if (existing) {
      throw new ConflictException('Ez a szolgáltatás már hozzá van rendelve ehhez az orvoshoz!');
    }

    const newMapping = this.doctorServicesRepository.create(createDto);
    return this.doctorServicesRepository.save(newMapping);
  }

  findAll() {
    return this.doctorServicesRepository.find({
      relations: { doctor: true, service: true },
      select: { id: true, doctorId: true, serviceId: true, doctor: PUBLIC_USER_FIELDS, service: true },
      order: { doctorId: 'ASC' },
    });
  }

  findOne(id: number) {
    return this.doctorServicesRepository.findOneBy({ id });
  }

  async remove(id: number) {
    await this.doctorServicesRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú hozzárendelés sikeresen törölve lett.` };
  }

  // Ha egy orvoshoz nincs egyetlen hozzárendelt szolgáltatás sem, akkor (egyelőre) nincs
  // korlátozás rá - minden szolgáltatás foglalható. Amint van legalább egy hozzárendelése,
  // onnantól csak azok a szolgáltatások foglalhatók hozzá.
  async isServiceAllowedForDoctor(doctorId: number, serviceId: number): Promise<boolean> {
    const doctorMappings = await this.doctorServicesRepository.find({ where: { doctorId } });
    if (doctorMappings.length === 0) {
      return true;
    }
    return doctorMappings.some((m) => m.serviceId === serviceId);
  }
}
