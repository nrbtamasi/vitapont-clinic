import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Appointment } from '../appointments/entities/appointment.entity';

export interface StatsViewer {
  id: number;
  role: string;
  assignedDoctorIds?: number[];
}

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(Appointment)
    private appointmentsRepository: Repository<Appointment>,
  ) {}

  // admin: mindenre lát; doctor: csak a saját időpontjaira; assistant: a hozzá rendelt ÖSSZES
  // orvos időpontjaira (egy assistant több orvosnak is segíthet, ezért ez egy lista, nem egyetlen id).
  async getOverview(viewer: StatsViewer) {
    const role = viewer.role?.toLowerCase();
    let doctorIds: number[] | undefined;
    if (role === 'doctor') {
      doctorIds = [viewer.id];
    } else if (role === 'assistant') {
      doctorIds = viewer.assignedDoctorIds?.length ? viewer.assignedDoctorIds : undefined;
    }

    const baseQb = () => {
      // A lemondott időpontok nem számítanak bele sem a darabszámokba, sem a becsült bevételbe
      const qb = this.appointmentsRepository.createQueryBuilder('a').where("a.status <> 'CANCELLED'");
      if (doctorIds?.length) {
        qb.andWhere('a.doctorId IN (:...doctorIds)', { doctorIds });
      }
      return qb;
    };

    const totalAppointments = await baseQb().getCount();
    const cancelledQb = this.appointmentsRepository.createQueryBuilder('a').where("a.status = 'CANCELLED'");
    if (doctorIds?.length) {
      cancelledQb.andWhere('a.doctorId IN (:...doctorIds)', { doctorIds });
    }
    const cancelledCount = await cancelledQb.getCount();
    const upcomingCount = await baseQb().andWhere('a.startTime >= :now', { now: new Date() }).getCount();

    // "Az utóbbi napokban" - a trailing 14 napos ablakot nézzük, a mai nap végéig bezárólag.
    // FONTOS: felső korlát (< tomorrowStart) nélkül ez a jövőbeli (még be sem következett) foglalásokat
    // is belevenné, ami a diagramot értelmetlenül sok, a "napi bontás" címkéhez nem illő oszloppal
    // torlasztaná tele (élesben ez történt, amikor sok hetekre előre nyúló teszt-időpontot vittünk fel).
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const tomorrowStart = new Date();
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);

    const dailyRaw = await baseQb()
      .select("TO_CHAR(a.startTime, 'YYYY-MM-DD')", 'date')
      .addSelect('COUNT(*)', 'count')
      .andWhere('a.startTime >= :from', { from: fourteenDaysAgo })
      .andWhere('a.startTime < :to', { to: tomorrowStart })
      .groupBy("TO_CHAR(a.startTime, 'YYYY-MM-DD')")
      .orderBy('date', 'ASC')
      .getRawMany();

    const byServiceRaw = await baseQb()
      .leftJoin('a.service', 's')
      .select('s.name', 'name')
      .addSelect('COUNT(*)', 'count')
      .groupBy('s.name')
      .orderBy('count', 'DESC')
      .limit(5)
      .getRawMany();

    // Orvosonkénti bontás csak akkor van értelme, ha a nézet nincs már eleve pontosan egyetlen
    // orvosra leszűkítve (admin: mindig; több orvoshoz rendelt assistant: szintén hasznos neki).
    const byDoctorRaw = doctorIds?.length === 1
      ? []
      : await baseQb()
          .leftJoin('a.doctor', 'd')
          .select('d.lastName', 'lastName')
          .addSelect('d.firstName', 'firstName')
          .addSelect('COUNT(*)', 'count')
          .groupBy('d.lastName')
          .addGroupBy('d.firstName')
          .orderBy('count', 'DESC')
          .getRawMany();

    const revenueRaw = await baseQb()
      .leftJoin('a.service', 's')
      .select('SUM(s.price)', 'total')
      .getRawOne();

    return {
      scope: doctorIds?.length ? 'own' : 'all',
      totalAppointments,
      upcomingCount,
      cancelledCount,
      estimatedRevenue: Number(revenueRaw?.total || 0),
      dailyCounts: dailyRaw.map((r: any) => ({ date: r.date, count: Number(r.count) })),
      byService: byServiceRaw.map((r: any) => ({ name: r.name || 'Ismeretlen', count: Number(r.count) })),
      byDoctor: byDoctorRaw.map((r: any) => ({ name: `Dr. ${r.lastName} ${r.firstName}`, count: Number(r.count) })),
    };
  }
}
