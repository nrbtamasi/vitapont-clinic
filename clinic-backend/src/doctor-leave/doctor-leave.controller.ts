import { Controller, Get, Post, Body, Param, Delete, Request, UseGuards, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { DoctorLeaveService } from './doctor-leave.service';
import { CreateDoctorLeaveDayDto } from './dto/create-doctor-leave-day.dto';

@ApiTags('doctor-leave')
@Controller('doctor-leave')
export class DoctorLeaveController {
  constructor(private readonly doctorLeaveService: DoctorLeaveService) {}

  // Publikus: a foglaláshoz (naptár szürkítéséhez) mindenkinek látnia kell, mikor van szabadságon egy orvos
  @Get()
  findAll() {
    return this.doctorLeaveService.findAll();
  }

  // Szabadnap kijelölése: csak a személyzet (nem patient) teheti meg
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Post()
  create(@Request() req: any, @Body() createDto: CreateDoctorLeaveDayDto) {
    assertStaff(req, 'Nincs jogosultságod szabadnapot módosítani!');
    // Egy doctor csak saját magának jelölhet ki szabadnapot; egy assistant a hozzá rendelt orvosok
    // KÖZÜL a body-ban megadott egyiknek (egy assistant több orvosnak is segíthet, ezért itt már
    // nem lehet automatikusan "ráerőltetni" egyetlen orvost, expliciten meg kell adnia, melyiknek).
    this.assertCanManageDoctor(req, Number(createDto.doctorId));
    if (req.user.role?.toLowerCase() === 'doctor') {
      createDto.doctorId = req.user.userId;
    }
    return this.doctorLeaveService.create(createDto);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  async remove(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod szabadnapot módosítani!');
    const entry = await this.doctorLeaveService.findOne(+id);
    if (entry) {
      this.assertCanManageDoctor(req, entry.doctorId, 'Csak a saját orvosod szabadnapjait törölheted!');
    }
    return this.doctorLeaveService.remove(+id);
  }

  // Doctor -> csak saját maga; Assistant -> csak a hozzá rendelt orvosok valamelyike; Admin -> bármelyik.
  private assertCanManageDoctor(req: any, doctorId: number, message = 'Csak a hozzád rendelt orvosok esetében kezelhetsz szabadnapot.') {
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
        throw new ForbiddenException('Nincs hozzád rendelt orvos, ezért nem kezelhetsz szabadnapokat.');
      }
      if (!doctorIds.includes(doctorId)) {
        throw new ForbiddenException(message);
      }
    }
  }
}
