import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('services')
export class Service {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ name: 'duration_minutes' })
  durationMinutes: number;

  @Column()
  price: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;
}