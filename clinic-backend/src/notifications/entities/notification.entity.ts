import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

// Egyszerű, "harang ikon" alatti értesítés egy usernek (pl. jóváhagyva/elutasítva egy módosítási kérés).
@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id' })
  userId: number;

  @Column()
  message: string;

  @Column({ name: 'is_read', default: false })
  isRead: boolean;

  @Column({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
