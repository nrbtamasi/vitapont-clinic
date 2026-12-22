import { MigrationInterface, QueryRunner } from 'typeorm';

// Adatbázis-szintű védelem a dupla foglalás ellen.
//
// A szolgáltatásréteg (AppointmentsService.assertNoOverlap) minden foglalás/módosítás/jóváhagyás előtt
// ellenőrzi az ütközést, de két, szinte egyszerre beérkező kérés esetén mindkettő "szabadnak" láthatja
// ugyanazt a sávot (versenyhelyzet). Ez ellen az EXCLUDE megkötés véd: a PostgreSQL maga utasítja el azt
// a sort, amelynek orvosa megegyezik egy másik (nem lemondott) időpontéval, és időtartománya átfed vele.
//
// - btree_gist: ahhoz kell, hogy az egyszerű egyenlőség (doctor_id WITH =) és a tartomány-átfedés
//   (tsrange WITH &&) egyetlen GiST indexben szerepelhessen;
// - tsrange(start, end, '[)'): balról zárt, jobbról nyitott intervallum, így az egymás után következő
//   (pl. 10:00-10:30 és 10:30-11:00) időpontok nem számítanak ütközésnek;
// - WHERE status <> 'CANCELLED': a lemondott időpont sávja újra foglalható.
// A CHECK megkötés pedig kizárja, hogy egy időpont vége a kezdése elé (vagy arra) essen.
export class AppointmentOverlapExclusion1789400000000 implements MigrationInterface {
  name = 'AppointmentOverlapExclusion1789400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
    await queryRunner.query(`
      ALTER TABLE "appointments"
      ADD CONSTRAINT "appointments_end_after_start" CHECK ("end_time" > "start_time")
    `);
    await queryRunner.query(`
      ALTER TABLE "appointments"
      ADD CONSTRAINT "appointments_no_doctor_overlap"
      EXCLUDE USING gist (
        "doctor_id" WITH =,
        tsrange("start_time", "end_time", '[)') WITH &&
      ) WHERE ("status" <> 'CANCELLED')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "appointments" DROP CONSTRAINT "appointments_no_doctor_overlap"`);
    await queryRunner.query(`ALTER TABLE "appointments" DROP CONSTRAINT "appointments_end_after_start"`);
    // A btree_gist kiterjesztést szándékosan nem töröljük, más objektum is használhatja.
  }
}
