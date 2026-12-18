import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import dataSource from './data-source';

// DEMÓ ADATOK BETÖLTÉSE egy üres adatbázisba (pl. a Docker Compose első indításakor).
// Minden szerepkörhöz létrehoz egy-egy kipróbálható fiókot (lásd README), szolgáltatásokat,
// orvos-szolgáltatás és orvos-asszisztens hozzárendeléseket, valamint néhány jövőbeli időpontot -
// köztük egy jóváhagyásra váró módosítási kérést, hogy a jóváhagyási munkafolyamat is kipróbálható legyen.
//
// Biztonsági okból CSAK akkor fut le, ha a users tábla üres: meglévő adatbázist sosem módosít.
//
// Futtatás: npm run seed  (fejlesztés)  |  node dist/seed.js  (lefordítva, pl. Dockerben)

export const DEMO_PASSWORD = 'Demo1234!';

// A következő munkanap (hétfő-péntek) a mai naptól számítva `offset` munkanappal később
function nextWeekday(offset: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  let remaining = offset;
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      remaining--;
    }
  }
  return date;
}

function at(day: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const result = new Date(day);
  result.setHours(h, m, 0, 0);
  return result;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

function toDateString(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function seed() {
  await dataSource.initialize();
  try {
    const [{ count }] = await dataSource.query(`SELECT COUNT(*)::int AS count FROM "users"`);
    if (count > 0) {
      console.log(`Seed kihagyva: az adatbázisban már van ${count} felhasználó.`);
      return;
    }

    await dataSource.transaction(async (manager) => {
      const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

      const insertUser = async (user: {
        role: string; email: string; firstName: string; lastName: string;
        phone?: string; taj?: string; workStart?: string; workEnd?: string;
      }): Promise<number> => {
        const [row] = await manager.query(
          `INSERT INTO "users" ("role", "email", "username", "password_hash", "first_name", "last_name",
                                "phone", "taj_number", "work_start_time", "work_end_time")
           VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING "id"`,
          [user.role, user.email, passwordHash, user.firstName, user.lastName,
           user.phone ?? null, user.taj ?? null, user.workStart ?? null, user.workEnd ?? null],
        );
        return row.id;
      };

      // --- Felhasználók (minden fiók jelszava: DEMO_PASSWORD) ---
      await insertUser({ role: 'ADMIN', email: 'admin@vitapont.hu', firstName: 'Admin', lastName: 'Rendszergazda' });
      const kovacs = await insertUser({
        role: 'DOCTOR', email: 'kovacs.anna@vitapont.hu', firstName: 'Anna', lastName: 'Kovács',
        phone: '+36 30 111 2233', workStart: '08:00', workEnd: '16:00',
      });
      const szabo = await insertUser({
        role: 'DOCTOR', email: 'szabo.gabor@vitapont.hu', firstName: 'Gábor', lastName: 'Szabó',
        phone: '+36 30 444 5566', workStart: '10:00', workEnd: '18:00',
      });
      const assistant = await insertUser({
        role: 'ASSISTANT', email: 'nagy.eszter@vitapont.hu', firstName: 'Eszter', lastName: 'Nagy',
        phone: '+36 30 777 8899',
      });
      const toth = await insertUser({
        role: 'PATIENT', email: 'toth.peter@example.com', firstName: 'Péter', lastName: 'Tóth',
        phone: '+36 20 123 4567', taj: '123456788',
      });
      const kiss = await insertUser({
        role: 'PATIENT', email: 'kiss.julia@example.com', firstName: 'Júlia', lastName: 'Kiss',
        phone: '+36 70 987 6543', taj: '987654320',
      });

      // --- Szolgáltatások ---
      const insertService = async (name: string, durationMinutes: number, price: number): Promise<number> => {
        const [row] = await manager.query(
          `INSERT INTO "services" ("name", "duration_minutes", "price", "is_active") VALUES ($1, $2, $3, true) RETURNING "id"`,
          [name, durationMinutes, price],
        );
        return row.id;
      };
      const internal = await insertService('Belgyógyászati vizsgálat', 30, 18000);
      const cardio = await insertService('Kardiológiai konzultáció', 45, 25000);
      const derma = await insertService('Bőrgyógyászati vizsgálat', 30, 16000);
      const lab = await insertService('Laborvizsgálat', 15, 9000);

      // --- Orvos-szolgáltatás hozzárendelések ---
      for (const [doctorId, serviceId] of [[kovacs, internal], [kovacs, cardio], [kovacs, lab], [szabo, derma], [szabo, lab]]) {
        await manager.query(`INSERT INTO "doctor_services" ("doctor_id", "service_id") VALUES ($1, $2)`, [doctorId, serviceId]);
      }

      // --- Az asszisztens mindkét orvosnak segít (sok-a-sokhoz kapcsolat bemutatása) ---
      for (const doctorId of [kovacs, szabo]) {
        await manager.query(`INSERT INTO "doctor_assistants" ("doctor_id", "assistant_id") VALUES ($1, $2)`, [doctorId, assistant]);
      }

      // --- Szabadnap: dr. Szabó két hét múlva egy napot nem rendel ---
      await manager.query(`INSERT INTO "doctor_leave_days" ("doctor_id", "date") VALUES ($1, $2)`, [szabo, toDateString(nextWeekday(10))]);

      // --- Időpontok (a holnapnál későbbi munkanapokra, hogy módosíthatók legyenek) ---
      const day1 = nextWeekday(2);
      const day2 = nextWeekday(3);
      const insertAppointment = async (patientId: number, doctorId: number, serviceId: number, start: Date, minutes: number) => {
        const [row] = await manager.query(
          `INSERT INTO "appointments" ("patient_id", "doctor_id", "service_id", "start_time", "end_time")
           VALUES ($1, $2, $3, $4, $5) RETURNING "id"`,
          [patientId, doctorId, serviceId, start, addMinutes(start, minutes)],
        );
        return row.id as number;
      };
      await insertAppointment(toth, kovacs, internal, at(day1, '09:00'), 30);
      await insertAppointment(toth, kovacs, lab, at(day2, '08:30'), 15);
      const pendingId = await insertAppointment(kiss, szabo, derma, at(day1, '11:00'), 30);

      // Kiss Júlia módosítást kért: jóváhagyásra vár (dr. Szabó vagy az asszisztens bírálja el)
      const pendingStart = at(day2, '14:00');
      await manager.query(
        `UPDATE "appointments" SET "pending_doctor_id" = $1, "pending_service_id" = $2,
                "pending_start_time" = $3, "pending_end_time" = $4 WHERE "id" = $5`,
        [szabo, derma, pendingStart, addMinutes(pendingStart, 30), pendingId],
      );
      for (const userId of [szabo, assistant]) {
        await manager.query(
          `INSERT INTO "notifications" ("user_id", "message") VALUES ($1, $2)`,
          [userId, 'Új módosítási kérés érkezett, jóváhagyásra vár egy időpont.'],
        );
      }
    });

    console.log(`Demó adatok betöltve. Minden demó fiók jelszava: ${DEMO_PASSWORD}`);
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error) => {
  console.error('Hiba a demó adatok betöltésekor:', error);
  process.exit(1);
});
