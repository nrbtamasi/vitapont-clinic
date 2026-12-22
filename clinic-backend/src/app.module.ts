import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { UsersModule } from './users/users.module';
import { ServicesModule } from './services/services.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { AuthModule } from './auth/auth.module';
import { DoctorLeaveModule } from './doctor-leave/doctor-leave.module';
import { DoctorServicesModule } from './doctor-services/doctor-services.module';
import { DoctorAssistantsModule } from './doctor-assistants/doctor-assistants.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StatsModule } from './stats/stats.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { DB_SESSION_TIMEZONE_OPTIONS } from './common/time.util';

@Module({
  imports: [
    // A DB kapcsolat és a JWT titkos kulcs mostantól a .env fájlból jön (lásd .env.example),
    // nem a forráskódba égetve.
    ConfigModule.forRoot({ isGlobal: true }),

    // Alap kérés-limitálás minden végponton (brute-force / túlterhelés elleni alapvédelem);
    // a login végponton ennél szigorúbb, saját limit van (lásd auth.controller.ts @Throttle).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: config.get<number>('DB_PORT'),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_DATABASE'),
        autoLoadEntities: true,
        extra: DB_SESSION_TIMEZONE_OPTIONS, // a DB session is magyar időben (lásd time.util.ts)
        synchronize: false, // NAGYON FONTOS: false legyen, a séma migrációkkal van kezelve (lásd src/migrations)
      }),
    }),
    UsersModule,
    ServicesModule,
    AppointmentsModule,
    AuthModule, // Ezt a modult a CLI automatikusan generálta és tette ide
    DoctorLeaveModule,
    DoctorServicesModule,
    DoctorAssistantsModule,
    NotificationsModule,
    StatsModule,
    AuditLogModule,
  ],
  controllers: [],
  providers: [
    // Globálisan bekapcsolja a kérés-limitálást minden végponton
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}