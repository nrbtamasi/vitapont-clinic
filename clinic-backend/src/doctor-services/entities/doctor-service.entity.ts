import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';

// Melyik orvos milyen szolgáltatást kínál - ha egy orvosnak nincs egyetlen sora sem itt,
// az azt jelenti, hogy (egyelőre) nincs korlátozás rá, minden szolgáltatás foglalható hozzá.
@Entity('doctor_services')
export class DoctorService {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'doctor_id' })
  doctorId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'doctor_id' })
  doctor: User;

  @Column({ name: 'service_id' })
  serviceId: number;

  @ManyToOne(() => Service)
  @JoinColumn({ name: 'service_id' })
  service: Service;
}
