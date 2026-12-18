import { Controller, Get, Post, Body, Patch, Param, Delete, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { ServicesService } from './services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  // A szolgáltatáslista (név, ár, időtartam) nem érzékeny adat, ezért az olvasás publikus marad
  // (ehhez kell hozzáférnie a nem bejelentkezett látogatóknak is az időpontfoglalás előtt).
  @Get()
  findAll() {
    return this.servicesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(+id);
  }

  // A szolgáltatások létrehozása/módosítása/törlése viszont csak a személyzet dolga
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Post()
  create(@Request() req: any, @Body() createServiceDto: CreateServiceDto) {
    assertStaff(req, 'Nincs jogosultságod szolgáltatást módosítani!');
    return this.servicesService.create(createServiceDto);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Patch(':id')
  update(@Request() req: any, @Param('id') id: string, @Body() updateServiceDto: UpdateServiceDto) {
    assertStaff(req, 'Nincs jogosultságod szolgáltatást módosítani!');
    return this.servicesService.update(+id, updateServiceDto);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod szolgáltatást módosítani!');
    return this.servicesService.remove(+id);
  }
}
