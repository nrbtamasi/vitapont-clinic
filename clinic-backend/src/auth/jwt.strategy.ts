import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { DoctorAssistantsService } from '../doctor-assistants/doctor-assistants.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private usersService: UsersService,
    private doctorAssistantsService: DoctorAssistantsService,
    config: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), // A fejlécből várja a tokent
      ignoreExpiration: false, // Lejárt tokent elutasít
      // Ugyanaz a kulcs, amivel kiállítottuk (.env); beégetett tartalék nélkül, hiánya esetén indítási hiba
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  // Ha a token érvényes, ez a függvény fut le, és a visszatérési értéke bekerül a "Request" objektumba.
  // Minden kérésnél frissen leellenőrizzük az adatbázisban a blokkolt állapotot is: ha valakit menet
  // közben blokkolnak, a már kiadott (de még le nem járt) tokenje is azonnal érvénytelenné váljon,
  // ne kelljen megvárni a token lejáratát.
  async validate(payload: any) {
    const user = await this.usersService.findOne(Number(payload.sub));
    if (!user || user.isBlocked) {
      throw new UnauthorizedException('A fiókod le van tiltva.');
    }

    // Az orvos-asszisztens hozzárendeléseket minden kérésnél frissen lekérdezzük (nem a JWT
    // payload-ból vesszük át), hogy egy menet közbeni hozzárendelés-változás (pl. leválasztás)
    // azonnal érvénybe lépjen, ne csak a token lejárta/új bejelentkezés után.
    const assignedDoctorIds = user.role?.toLowerCase() === 'assistant'
      ? await this.doctorAssistantsService.getDoctorIdsForAssistant(payload.sub)
      : [];

    // A szerepkört és az e-mailt is az adatbázisból vesszük, nem a tokenből: így egy szerepkör-változás
    // (pl. admin jog elvétele) azonnal érvényes, nem csak a token lejárta (1 óra) után.
    return { userId: user.id, email: user.email, role: user.role, assignedDoctorIds };
  }
}
