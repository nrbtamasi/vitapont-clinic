import { Controller, Get, Post, Body, Param, Delete, Request, UseGuards, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { DoctorServicesService } from './doctor-services.service';
import { CreateDoctorServiceDto } from './dto/create-doctor-service.dto';

@ApiTags('doctor-services')
@Controller('doctor-services')
export class DoctorServicesController {
  constructor(private readonly doctorServicesService: DoctorServicesService) {}

  // Publikus: a foglalási felületen (a szolgáltatás legördülő szűréséhez) mindenkinek látnia kell
  @Get()
  findAll() {
    return this.doctorServicesService.findAll();
  }

  // Hozzárendelés csak a személyzet (nem patient) dolga
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Post()
  create(@Request() req: any, @Body() createDto: CreateDoctorServiceDto) {
    assertStaff(req, 'Nincs jogosultságod ezt módosítani!');
    // Egy doctor csak saját magához rendelhet szolgáltatást; egy assistant a hozzá rendelt orvosok
    // KÖZÜL a body-ban megadott egyikhez (egy assistant több orvosnak is segíthet, ezért itt már
    // nem lehet automatikusan "ráerőltetni" egyetlen orvost, expliciten meg kell adnia, melyikhez).
    this.assertCanManageDoctor(req, Number(createDto.doctorId));
    if (req.user.role?.toLowerCase() === 'doctor') {
      createDto.doctorId = req.user.userId;
    }
    return this.doctorServicesService.create(createDto);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  async remove(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod ezt módosítani!');
    const entry = await this.doctorServicesService.findOne(+id);
    if (entry) {
      this.assertCanManageDoctor(req, entry.doctorId, 'Csak a saját orvosod hozzárendeléseit törölheted!');
    }
    return this.doctorServicesService.remove(+id);
  }

  // Doctor -> csak saját maga; Assistant -> csak a hozzá rendelt orvosok valamelyike; Admin -> bármelyik.
  private assertCanManageDoctor(req: any, doctorId: number, message = 'Csak a hozzád rendelt orvosok esetében kezelhetsz hozzárendelést.') {
    const role = req.user.role?.toLowerCase();
    if (role === 'admin') {
      return;
    }
    if (role === 'doctor') {
      if (doctorId !== req.user.userId) {
        throw new ForbiddenException(message);
      }
      return;
    }
    if (role === 'assistant') {
      const doctorIds: number[] = req.user.assignedDoctorIds || [];
      if (doctorIds.length === 0) {
        throw new ForbiddenException('Nincs hozzád rendelt orvos, ezért nem kezelhetsz hozzárendeléseket.');
      }
      if (!doctorIds.includes(doctorId)) {
        throw new ForbiddenException(message);
      }
    }
  }
}
