import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';

@Entity('appointments')
export class Appointment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'patient_id' })
  patientId: number;

  @Column({ name: 'doctor_id' })
  doctorId: number;

  @Column({ name: 'service_id' })
  serviceId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'patient_id' })
  patient: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'doctor_id' })
  doctor: User;

  @ManyToOne(() => Service)
  @JoinColumn({ name: 'service_id' })
  service: Service;

  @Column({ name: 'start_time', type: 'timestamp' })
  startTime: Date;

  @Column({ name: 'end_time', type: 'timestamp' })
  endTime: Date;

  // BOOKED: érvényes foglalás; CANCELLED: lemondva (a sor megmarad, lásd cancelledAt/cancelledById);
  // COMPLETED: az enumban szerepel, a jelenlegi munkafolyamat még nem használja
  @Column({ default: 'BOOKED' })
  status: string;

  // Lemondás (soft delete): mikor és ki mondta le az időpontot. Fizikai törlés helyett ezt rögzítjük,
  // hogy az egészségügyi előzmények visszakereshetők maradjanak.
  @Column({ name: 'cancelled_at', type: 'timestamp', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'int', nullable: true })
  cancelledById: number | null;

  @Column({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;

  // Egy patient által kért módosítás (dátum/idő/orvos/szolgáltatás) staff (asszisztens/admin) jóváhagyásáig
  // ide kerül, az eredeti (fenti) mezők addig változatlanul, "foglaltként" maradnak érvényben.
  @Column({ name: 'pending_doctor_id', nullable: true })
  pendingDoctorId: number | null;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'pending_doctor_id' })
  pendingDoctor: User;

  @Column({ name: 'pending_service_id', nullable: true })
  pendingServiceId: number | null;

  @ManyToOne(() => Service)
  @JoinColumn({ name: 'pending_service_id' })
  pendingService: Service;

  @Column({ name: 'pending_start_time', type: 'timestamp', nullable: true })
  pendingStartTime: Date | null;

  @Column({ name: 'pending_end_time', type: 'timestamp', nullable: true })
  pendingEndTime: Date | null;
}