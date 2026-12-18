import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';

// Melyik asszisztens melyik orvoshoz van hozzárendelve - sok-a-sokhoz kapcsolat: egy orvoshoz
// több asszisztens is tartozhat, és egy asszisztens is segíthet több orvosnak egyszerre.
@Entity('doctor_assistants')
export class DoctorAssistant {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'doctor_id' })
  doctorId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'doctor_id' })
  doctor: User;

  @Column({ name: 'assistant_id' })
  assistantId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assistant_id' })
  assistant: User;
}
