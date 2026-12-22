import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';

export type AuditAction =
  | 'APPOINTMENT_CREATED'
  | 'APPOINTMENT_UPDATED'
  | 'APPOINTMENT_CHANGE_REQUESTED'
  | 'APPOINTMENT_CHANGE_APPROVED'
  | 'APPOINTMENT_CHANGE_REJECTED'
  | 'APPOINTMENT_CANCELLED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'USER_PASSWORD_RESET';

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @InjectRepository(AuditLog)
    private auditLogRepository: Repository<AuditLog>,
  ) {}

  // A naplózás hibája nem akaszthatja meg az eredeti (már sikeresen lefutott) műveletet: ilyenkor
  // csak a szervernaplóba írunk figyelmeztetést.
  async record(
    actorId: number | null,
    action: AuditAction,
    entityType: 'appointment' | 'user',
    entityId: number | null,
    details?: Record<string, unknown>,
  ) {
    try {
      await this.auditLogRepository.insert({ actorId, action, entityType, entityId, details: (details ?? null) as any });
    } catch (err) {
      this.logger.warn(`Nem sikerült naplózni a(z) ${action} műveletet: ${(err as Error).message}`);
    }
  }

  // A legutóbbi bejegyzések (admin felülethez), a végrehajtó nevével együtt
  findRecent(limit = 100, filter: { entityType?: string; entityId?: number } = {}) {
    const query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoin('log.actor', 'actor')
      .select(['log', 'actor.id', 'actor.firstName', 'actor.lastName', 'actor.role'])
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .limit(Math.min(Math.max(limit, 1), 500));
    if (filter.entityType) {
      query.andWhere('log.entityType = :entityType', { entityType: filter.entityType });
    }
    if (filter.entityId) {
      query.andWhere('log.entityId = :entityId', { entityId: filter.entityId });
    }
    return query.getMany();
  }
}
