import { Controller, Get, Post, Body, Param, Delete, Request, UseGuards, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { DoctorAssistantsService } from './doctor-assistants.service';
import { CreateDoctorAssistantDto } from './dto/create-doctor-assistant.dto';

@ApiTags('doctor-assistants')
@ApiBearerAuth()
@Controller('doctor-assistants')
export class DoctorAssistantsController {
  constructor(private readonly doctorAssistantsService: DoctorAssistantsService) {}

  // A vezérlőpult "Orvos asszisztense" paneljéhez - csak a személyzetnek van rá szüksége.
  @UseGuards(AuthGuard('jwt'))
  @Get()
  findAll(@Request() req: any) {
    assertStaff(req, 'Nincs jogosultságod a hozzárendelések megtekintéséhez!');
    return this.doctorAssistantsService.findAll();
  }

  // Hozzárendelés: csak ADMIN vagy DOCTOR teheti meg (asszisztens nem kezelheti saját magát).
  // Egy doctor csak saját magához rendelhet asszisztenst; admin bárkit bárkihez.
  @UseGuards(AuthGuard('jwt'))
  @Post()
  create(@Request() req: any, @Body() createDto: CreateDoctorAssistantDto) {
    assertStaff(req, 'Nincs jogosultságod ezt módosítani!');
    const role = req.user.role?.toLowerCase();
    if (role === 'assistant') {
      throw new ForbiddenException('Asszisztens nem kezelheti az orvos-asszisztens hozzárendeléseket.');
    }
    if (role === 'doctor') {
      createDto.doctorId = req.user.userId;
    }
    return this.doctorAssistantsService.create(createDto);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  async remove(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod ezt módosítani!');
    const role = req.user.role?.toLowerCase();
    if (role === 'assistant') {
      throw new ForbiddenException('Asszisztens nem kezelheti az orvos-asszisztens hozzárendeléseket.');
    }
    if (role === 'doctor') {
      const entry = await this.doctorAssistantsService.findOne(+id);
      if (entry && entry.doctorId !== req.user.userId) {
        throw new ForbiddenException('Csak a saját hozzárendeléseidet törölheted!');
      }
    }
    return this.doctorAssistantsService.remove(+id);
  }
}
