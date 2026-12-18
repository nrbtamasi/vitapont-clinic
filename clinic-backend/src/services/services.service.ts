import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { Service } from './entities/service.entity';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private servicesRepository: Repository<Service>,
  ) {}

  create(createServiceDto: CreateServiceDto) {
    const newService = this.servicesRepository.create(createServiceDto);
    return this.servicesRepository.save(newService);
  }

  findAll() {
    return this.servicesRepository.find();
  }

  findOne(id: number) {
    return this.servicesRepository.findOneBy({ id });
  }

  async update(id: number, updateServiceDto: UpdateServiceDto) {
    await this.servicesRepository.update(id, updateServiceDto);
    return this.findOne(id); // Visszaadja a frissített adatot
  }

  async remove(id: number) {
    await this.servicesRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú szolgáltatás sikeresen törölve lett.` };
  }
}