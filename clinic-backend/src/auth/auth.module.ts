import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { DoctorAssistantsModule } from '../doctor-assistants/doctor-assistants.module';
import { JwtStrategy } from './jwt.strategy'; // EZT ADD HOZZÁ FELÜLRE

@Module({
  imports: [
    UsersModule,
    DoctorAssistantsModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Nincs beégetett tartalék kulcs: ha a .env-ből hiányzik, a szerver el sem indul
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: (config.get<string>('JWT_EXPIRES_IN') || '1h') as any },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy], // ITT BŐVÜLT A PROVIDERS TÖMB
})
export class AuthModule {}