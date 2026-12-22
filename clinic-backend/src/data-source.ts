import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { DB_SESSION_TIMEZONE_OPTIONS, pinProcessTimeZone } from './common/time.util';

dotenv.config();
// Migrációk és seed is a rendelő időzónájában dolgozzanak (lásd time.util.ts)
pinProcessTimeZone();

// Ezt a DataSource-t a TypeORM CLI használja migrációk generálásához/futtatásához
// (lásd package.json "migration:*" scriptjeit). Az alkalmazás saját maga a TypeOrmModule.forRootAsync-en
// keresztül, a ConfigService-ből építi fel ugyanezt a kapcsolatot (app.module.ts).
export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_DATABASE || 'clinic_db',
  entities: [__dirname + '/**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  extra: DB_SESSION_TIMEZONE_OPTIONS,
  synchronize: false,
});
