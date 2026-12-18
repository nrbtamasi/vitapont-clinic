import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private notificationsRepository: Repository<Notification>,
  ) {}

  notify(userId: number, message: string) {
    const notification = this.notificationsRepository.create({ userId, message });
    return this.notificationsRepository.save(notification);
  }

  // Ugyanazt az üzenetet több usernek is elküldi (pl. az orvosnak és a hozzá rendelt asszisztenseknek egyszerre)
  notifyMany(userIds: number[], message: string) {
    const uniqueIds = [...new Set(userIds)];
    return Promise.all(uniqueIds.map((id) => this.notify(id, message)));
  }

  findForUser(userId: number) {
    return this.notificationsRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  countUnread(userId: number) {
    return this.notificationsRepository.count({ where: { userId, isRead: false } });
  }

  async markRead(id: number, userId: number) {
    // A where feltételben a userId is szerepel, hogy valaki csak a saját értesítését jelölhesse olvasottnak
    await this.notificationsRepository.update({ id, userId }, { isRead: true });
    return { success: true };
  }

  async markAllRead(userId: number) {
    await this.notificationsRepository.update({ userId, isRead: false }, { isRead: true });
    return { success: true };
  }
}
