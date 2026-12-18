import { MigrationInterface, QueryRunner } from "typeorm";

// FONTOS: ez a migráció szándékosan csak a ténylegesen kért új funkciókat tartalmazza
// (notifications tábla + orvosi rendelési idő oszlopok). A `migration:generate` parancs ennél
// jóval több, nem ide tartozó változtatást is javasolt (unique constraint-ek törlése a
// username/email oszlopokról, enum -> varchar konverziók, cascade viselkedés módosítása) -
// ezek évek óta felhalmozódott eltérések az entitások és a kézzel karbantartott DB séma között,
// amikhez ez a feladat nem tartozik, ezért ide szándékosan NEM kerültek bele.
export class InitialFeatures1789318199156 implements MigrationInterface {
    name = 'InitialFeatures1789318199156'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "notifications" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "message" character varying NOT NULL, "is_read" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "users" ADD "work_start_time" character varying(5)`);
        await queryRunner.query(`ALTER TABLE "users" ADD "work_end_time" character varying(5)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "work_end_time"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "work_start_time"`);
        await queryRunner.query(`DROP TABLE "notifications"`);
    }

}
