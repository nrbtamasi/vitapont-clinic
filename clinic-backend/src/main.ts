import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { createValidationPipe } from './common/validation';
import { pinProcessTimeZone } from './common/time.util';

// Minden időpont-számítás és -tárolás a rendelő időzónájában (Europe/Budapest), lásd time.util.ts
pinProcessTimeZone();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  // Globális szerveroldali bemenet-validáció (DTO-k + class-validator), lásd common/validation.ts
  app.useGlobalPipes(createValidationPipe());

  // API dokumentáció: http://localhost:3000/api-docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Clinic API')
    .setDescription(
      'A klinikai időpontfoglaló rendszer backend API-ja (szakdolgozat). ' +
        'A legtöbb végpont JWT bearer tokent vár - jelentkezz be a POST /auth/login végponton, ' +
        'majd a kapott access_token-t add meg a jobb felső "Authorize" gombbal.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api-docs', app, swaggerDocument);

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
