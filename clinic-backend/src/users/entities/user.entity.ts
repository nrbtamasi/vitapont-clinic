import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('users') // Pontosan egyeznie kell a PostgreSQL tábla nevével
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  username: string;

  @Column()
  email: string;

  @Column({ name: 'first_name' }) // Az adatbázisban first_name, a TypeScriptben firstName (camelCase)
  firstName: string;

  @Column({ name: 'last_name' })
  lastName: string;

  @Column()
  role: string;

  @Column({ name: 'password_hash' })
  passwordHash: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ name: 'taj_number', type: 'varchar', length: 20, nullable: true })
  tajNumber: string | null;

  @Column({ name: 'is_blocked', type: 'boolean', default: false })
  isBlocked: boolean;

  // Csak DOCTOR szerepkörnél értelmezett: az orvos saját rendelési ideje ("HH:mm" formátumban).
  // Ha nincs megadva (null), az alapértelmezett 08:00-18:00 rendelési idő érvényes rá.
  @Column({ name: 'work_start_time', type: 'varchar', length: 5, nullable: true })
  workStartTime: string | null;

  @Column({ name: 'work_end_time', type: 'varchar', length: 5, nullable: true })
  workEndTime: string | null;
}