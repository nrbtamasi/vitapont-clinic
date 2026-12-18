import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { DoctorAssistantsService } from '../doctor-assistants/doctor-assistants.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private doctorAssistantsService: DoctorAssistantsService,
  ) {}

  // Publikus regisztráció: bárki létrehozhatja a saját fiókját, de kizárólag PATIENT szerepkörrel.
  // A role mezőt szándékosan felülírjuk, hogy senki ne tudjon magának admin/doctor jogot igényelni.
  async register(createUserDto: CreateUserDto) {
    return this.usersService.create({ ...createUserDto, role: 'patient' });
  }

  async login(email: string, pass: string) {
    // 1. Felhasználó megkeresése az adatbázisban
    const user = await this.usersService.findByEmail(email);
    
    if (!user) {
      // Szándékosan nem áruljuk el, hogy az email vagy a jelszó a rossz (biztonsági okok)
      throw new UnauthorizedException('Hibás email cím vagy jelszó!'); 
    }

    // 2. Jelszó ellenőrzése (mindig bcrypt.compare - a sima szöveges összehasonlítást biztonsági
    // okból eltávolítottuk, minden felhasználó jelszava megfelelő bcrypt hash-ként van tárolva)
    const isMatch = await bcrypt.compare(pass, user.passwordHash);

    if (!isMatch) {
      throw new UnauthorizedException('Hibás email cím vagy jelszó!');
    }

    // 2b. Blokkolt felhasználó helyes jelszóval sem kaphat tokent
    if (user.isBlocked) {
      throw new UnauthorizedException('Ez a fiók le van tiltva. Fordulj az adminisztrátorhoz!');
    }

    // 3. Ha sikeres a belépés, összeállítjuk a belépőkártya (Token) tartalmát (Payload).
    // Asszisztensnél az összes hozzá rendelt orvos azonosítója (assignedDoctorIds) is bekerül -
    // egy asszisztens több orvosnak is segíthet, ezért ez egy tömb, nem egyetlen érték. A
    // jogosultság-ellenőrzéseknél ezt minden kérésnél frissen újra lekérdezzük (lásd jwt.strategy.ts),
    // hogy egy menet közbeni hozzárendelés-változás azonnal érvénybe lépjen, ne csak új bejelentkezéskor.
    const assignedDoctorIds = user.role?.toLowerCase() === 'assistant'
      ? await this.doctorAssistantsService.getDoctorIdsForAssistant(user.id)
      : [];
    const payload = { sub: user.id, email: user.email, role: user.role, assignedDoctorIds };
    
    // 4. Visszaadjuk a kiállított, digitálisan aláírt JWT tokent
    return {
      access_token: this.jwtService.sign(payload),
    };
  }
}