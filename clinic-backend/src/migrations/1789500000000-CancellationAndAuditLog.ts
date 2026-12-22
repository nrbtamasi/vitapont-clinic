import { MigrationInterface, QueryRunner } from 'typeorm';

// Adatkezelési fejlesztések:
// 1. Lemondás fizikai törlés helyett (soft delete): az időpont sora megmarad CANCELLED státusszal,
//    rögzítve, hogy ki és mikor mondta le - az egészségügyi előzmények így visszakereshetők maradnak.
// 2. Műveleti napló (audit log): ki, mikor, melyik rekordon milyen műveletet végzett. Adattakarékos:
//    csak azonosítókat és a módosított mezők NEVÉT tárolja, érzékeny értéket (TAJ, telefon) nem.
export class CancellationAndAuditLog1789500000000 implements MigrationInterface {
  name = 'CancellationAndAuditLog1789500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "appointments"
        ADD COLUMN "cancelled_at" TIMESTAMP NULL,
        ADD COLUMN "cancelled_by_id" INTEGER NULL,
        ADD CONSTRAINT "appointments_cancelled_by_id_fkey"
          FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" SERIAL PRIMARY KEY,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "actor_id" INTEGER NULL,
        "action" VARCHAR(50) NOT NULL,
        "entity_type" VARCHAR(30) NOT NULL,
        "entity_id" INTEGER NULL,
        "details" JSONB NULL,
        CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" ("entity_type", "entity_id")`);
    await queryRunner.query(`CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" ("created_at" DESC)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "audit_logs"`);
    await queryRunner.query(`
      ALTER TABLE "appointments"
        DROP CONSTRAINT "appointments_cancelled_by_id_fkey",
        DROP COLUMN "cancelled_by_id",
        DROP COLUMN "cancelled_at"
    `);
  }
}
