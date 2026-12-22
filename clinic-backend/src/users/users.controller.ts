import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Query, ForbiddenException, NotFoundException, ParseIntPipe } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateProfileDto, UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto, ResetPasswordDto } from './dto/password.dto';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';
import { AuditLogService } from '../audit-log/audit-log.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly auditLog: AuditLogService,
  ) {}

  // A naplóba csak a ténylegesen megváltozott mezők NEVE kerül, az értékük nem (adattakarékosság:
  // pl. TAJ szám). A vezérlőpult a teljes űrlapot visszaküldi, ezért a korábbi értékkel hasonlítunk.
  private changedFieldNames(dto: object, before: Record<string, any>): string[] {
    const normalize = (value: unknown) => (value === '' || value === undefined ? null : value);
    return Object.entries(dto)
      .filter(([key, value]) => value !== undefined && normalize(value) !== normalize(before[key]))
      .map(([key]) => key);
  }

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet hozhat létre új felhasználót (pl. a vezérlőpultból)
  @Post()
  async create(@Request() req: any, @Body() createUserDto: CreateUserDto) {
    assertStaff(req, 'Nincs jogosultságod felhasználót létrehozni!');
    // A user_role mezőt csak ADMIN adhatja meg; más személyzetnél mindig PATIENT lesz belőle.
    // Az orvos-asszisztens hozzárendelés a /doctor-assistants végponton keresztül történik.
    if (req.user.role?.toLowerCase() !== 'admin') {
      delete (createUserDto as any).role;
    }
    const created = await this.usersService.create(createUserDto);
    await this.auditLog.record(req.user.userId, 'USER_CREATED', 'user', created.id, { role: created.role });
    return created;
  }

  @UseGuards(AuthGuard('jwt'))
  @Get()
  findAll(@Request() req: any, @Query('role') role?: string) {
    // A teljes/szűretlen felhasználólista (dashboard) csak a személyzetnek szól.
    // A patient csak az orvosok listáját kérheti le (időpontfoglaláshoz kell neki).
    const isStaff = req.user.role?.toLowerCase() !== 'patient';
    if (!isStaff) {
      if (role?.toLowerCase() !== 'doctor') {
        throw new ForbiddenException('Nincs jogosultságod a felhasználók listázásához!');
      }
      return this.usersService.findAll('doctor');
    }
    return this.usersService.findAll(role);
  }

  // Saját profil lekérdezése/módosítása. Fontos: a :id route-ok ELŐTT kell szerepelnie,
  // különben a "me" szót próbálná számként ID-ként értelmezni a lenti @Get(':id').
  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  getProfile(@Request() req: any) {
    return this.usersService.findOne(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('me')
  updateProfile(@Request() req: any, @Body() updateProfileDto: UpdateProfileDto) {
    // Saját profilját bárki módosíthatja, de csak a személyes adatait: az UpdateProfileDto-ban
    // nincs role, isBlocked, jelszó vagy rendelési idő, a ValidationPipe minden más mezőt elutasít.
    return this.usersService.update(req.user.userId, updateProfileDto);
  }

  // Saját jelszó módosítása (profil oldal): a jelenlegi jelszó ismeretében.
  @UseGuards(AuthGuard('jwt'))
  @Patch('me/password')
  changeOwnPassword(@Request() req: any, @Body() body: ChangePasswordDto) {
    return this.usersService.changeOwnPassword(req.user.userId, body.currentPassword, body.newPassword);
  }

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet kérdezhet le felhasználót ID alapján
  @Get(':id')
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    assertStaff(req, 'Nincs jogosultságod felhasználó adatainak lekérdezéséhez!');
    return this.usersService.findOne(id);
  }

  // Felhasználó módosítása a vezérlőpultról. Szabályok:
  // - ADMIN: bármely felhasználó bármely (UpdateUserDto-ban szereplő) adatát módosíthatja, de a saját
  //   szerepkörét és tiltását nem (nehogy kizárja magát, és ne maradjon admin a rendszerben);
  // - DOCTOR/ASSISTANT: csak PÁCIENS adatait módosíthatja (pl. telefonos bejelentkezésnél a TAJ szám
  //   felvétele), és ott is csak a személyes adatokat és a tiltást - szerepkört, rendelési időt nem;
  //   más munkatárs vagy az admin fiókjához nem nyúlhat;
  // - PATIENT: semmit (a saját profilját a PATCH /users/me végponton módosíthatja).
  // Az orvos-asszisztens hozzárendelés a /doctor-assistants végponton keresztül történik.
  @UseGuards(AuthGuard('jwt'))
  @Patch(':id')
  async update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() updateUserDto: UpdateUserDto) {
    assertStaff(req, 'Nincs jogosultságod felhasználót módosítani!');
    const target = await this.usersService.findOne(id);
    if (!target) {
      throw new NotFoundException('A felhasználó nem található.');
    }

    if (req.user.role?.toLowerCase() === 'admin') {
      if (id === Number(req.user.userId)) {
        if (updateUserDto.role !== undefined && updateUserDto.role !== target.role?.toUpperCase()) {
          throw new ForbiddenException('A saját szerepkörödet nem módosíthatod!');
        }
        if (updateUserDto.isBlocked) {
          throw new ForbiddenException('Saját magadat nem tilthatod le!');
        }
      }
      const updated = await this.usersService.update(id, updateUserDto);
      await this.auditLog.record(req.user.userId, 'USER_UPDATED', 'user', id, { changedFields: this.changedFieldNames(updateUserDto, target) });
      return updated;
    }

    if (target.role?.toUpperCase() !== 'PATIENT') {
      throw new ForbiddenException('Csak páciensek adatait módosíthatod! Munkatárs adatait csak adminisztrátor módosíthatja.');
    }
    // Engedélylista: a nem admin személyzet ennyit írhat át egy páciensnél (a többi mezőt - pl. a
    // frontend által a teljes űrlappal együtt visszaküldött role-t - figyelmen kívül hagyjuk)
    const { username, email, firstName, lastName, phone, tajNumber, isBlocked } = updateUserDto;
    const allowed = { username, email, firstName, lastName, phone, tajNumber, isBlocked };
    const updated = await this.usersService.update(id, allowed);
    await this.auditLog.record(req.user.userId, 'USER_UPDATED', 'user', id, { changedFields: this.changedFieldNames(allowed, target) });
    return updated;
  }

  // Jelszó-visszaállítás a vezérlőpultról: kizárólag ADMIN teheti meg, mivel ez a felhasználó
  // korábbi jelszavának ismerete nélkül, bárki fiókjához hozzáférést biztosít.
  @UseGuards(AuthGuard('jwt'))
  @Patch(':id/password')
  async resetPassword(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: ResetPasswordDto) {
    if (req.user.role?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Csak adminisztrátor állíthatja vissza más felhasználó jelszavát.');
    }
    const result = await this.usersService.resetPassword(id, body.newPassword);
    await this.auditLog.record(req.user.userId, 'USER_PASSWORD_RESET', 'user', id);
    return result;
  }

  // Felhasználó törlése: kizárólag ADMIN, és saját magát nem törölheti. Ha a felhasználóhoz időpontok
  // tartoznak, a törlés nem lehetséges (az egészségügyi előzmények megőrzendők) - ilyenkor tiltani kell.
  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  async remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    if (req.user.role?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Felhasználót csak adminisztrátor törölhet!');
    }
    if (id === Number(req.user.userId)) {
      throw new ForbiddenException('Saját magadat nem törölheted!');
    }
    const result = await this.usersService.remove(id);
    await this.auditLog.record(req.user.userId, 'USER_DELETED', 'user', id);
    return result;
  }
}