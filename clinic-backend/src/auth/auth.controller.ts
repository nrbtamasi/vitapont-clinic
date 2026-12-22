import { Controller, Post, Body } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from '../users/dto/create-user.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Brute-force elleni védelem: percenként legfeljebb 5 bejelentkezési kísérlet engedélyezett IP-nként
  // (az alap, globális limit ennél sokkal lazább - lásd app.module.ts).
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    // Továbbítjuk a kérés testében (body) érkező emailt és jelszót a szerviznek
    return this.authService.login(loginDto.email, loginDto.password);
  }

  // Publikus végpont, nincs AuthGuard - emiatt könnyen tömegesen visszaélhetnének vele
  // (spam/fake regisztrációk), ezért óránként legfeljebb 5 regisztráció engedélyezett IP-nként.
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    // Bárki regisztrálhat, mindig PATIENT szerepkörrel (a RegisterDto-ban nincs is role mező)
    return this.authService.register(registerDto);
  }
}