import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Query, ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { assertStaff } from '../common/assert-staff.util';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet hozhat létre új felhasználót (pl. a vezérlőpultból)
  @Post()
  create(@Request() req: any, @Body() createUserDto: CreateUserDto) {
    assertStaff(req, 'Nincs jogosultságod felhasználót létrehozni!');
    // A user_role mezőt csak ADMIN adhatja meg; más személyzetnél mindig PATIENT lesz belőle.
    // Az orvos-asszisztens hozzárendelés a /doctor-assistants végponton keresztül történik.
    if (req.user.role?.toLowerCase() !== 'admin') {
      delete (createUserDto as any).role;
    }
    return this.usersService.create(createUserDto);
  }

  @UseGuards(AuthGuard('jwt')) // EZ A LAKAT!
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
  updateProfile(@Request() req: any, @Body() updateUserDto: UpdateUserDto) {
    // Saját profilját bárki módosíthatja, de a role-t és a blokkolt állapotot senki sem
    // állíthatja át saját magának ezen a végponton (arra a staff-only /users/:id szolgál).
    const { role, isBlocked, ...allowedFields } = updateUserDto as any;
    return this.usersService.update(req.user.userId, allowedFields);
  }

  // Saját jelszó módosítása (profil oldal): a jelenlegi jelszó ismeretében.
  @UseGuards(AuthGuard('jwt'))
  @Patch('me/password')
  changeOwnPassword(@Request() req: any, @Body() body: { currentPassword: string; newPassword: string }) {
    return this.usersService.changeOwnPassword(req.user.userId, body.currentPassword, body.newPassword);
  }

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet kérdezhet le felhasználót ID alapján
  @Get(':id')
  findOne(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod felhasználó adatainak lekérdezéséhez!');
    return this.usersService.findOne(+id);
  }

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet módosíthat felhasználót (pl. a vezérlőpultból)
  @Patch(':id')
  update(@Request() req: any, @Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    assertStaff(req, 'Nincs jogosultságod felhasználót módosítani!');
    const role = req.user.role?.toLowerCase();

    // A user_role mezőt csak ADMIN módosíthatja szabadon. Az orvos-asszisztens hozzárendelés
    // a /doctor-assistants végponton keresztül történik, nem ezen a végponton.
    if (role !== 'admin') {
      delete (updateUserDto as any).role;
    }

    return this.usersService.update(+id, updateUserDto);
  }

  // Jelszó-visszaállítás a vezérlőpultról: kizárólag ADMIN teheti meg, mivel ez a felhasználó
  // korábbi jelszavának ismerete nélkül, bárki fiókjához hozzáférést biztosít.
  @UseGuards(AuthGuard('jwt'))
  @Patch(':id/password')
  resetPassword(@Request() req: any, @Param('id') id: string, @Body() body: { newPassword: string }) {
    if (req.user.role?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Csak adminisztrátor állíthatja vissza más felhasználó jelszavát.');
    }
    return this.usersService.resetPassword(+id, body.newPassword);
  }

  @UseGuards(AuthGuard('jwt')) // Csak a személyzet törölhet felhasználót (pl. a vezérlőpultból)
  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    assertStaff(req, 'Nincs jogosultságod felhasználót törölni!');
    return this.usersService.remove(+id);
  }
}