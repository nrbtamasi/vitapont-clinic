import { MigrationInterface, QueryRunner } from "typeorm";

// Eddig egy asszisztens csak EGYETLEN orvoshoz lehetett hozzárendelve (users.assigned_doctor_id,
// egyetlen nullázható idegen kulcs oszlop). A kérés szerint mostantól egy asszisztens több
// orvosnak is segíthet, egy orvoshoz pedig több asszisztens is tartozhat - ez sok-a-sokhoz
// kapcsolat, amit egy külön kapcsolótáblával (doctor_assistants) modellezünk, a projektben már
// meglévő doctor_services táblához hasonlóan. A meglévő egy-az-egyhez adatokat átmentjük az új
// táblába, majd a régi oszlopot (és a rajta lévő idegen kulcsot) eltávolítjuk.
export class DoctorAssistantsManyToMany1789372489526 implements MigrationInterface {
    name = 'DoctorAssistantsManyToMany1789372489526'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "doctor_assistants" (
                "id" SERIAL NOT NULL,
                "doctor_id" integer NOT NULL,
                "assistant_id" integer NOT NULL,
                CONSTRAINT "UQ_doctor_assistants_pair" UNIQUE ("doctor_id", "assistant_id"),
                CONSTRAINT "PK_doctor_assistants" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "doctor_assistants"
            ADD CONSTRAINT "FK_doctor_assistants_doctor" FOREIGN KEY ("doctor_id") REFERENCES "users"("id")
        `);
        await queryRunner.query(`
            ALTER TABLE "doctor_assistants"
            ADD CONSTRAINT "FK_doctor_assistants_assistant" FOREIGN KEY ("assistant_id") REFERENCES "users"("id")
        `);

        // A meglévő (egy-az-egyhez) hozzárendelések átmentése az új kapcsolótáblába
        await queryRunner.query(`
            INSERT INTO "doctor_assistants" ("doctor_id", "assistant_id")
            SELECT "assigned_doctor_id", "id" FROM "users" WHERE "assigned_doctor_id" IS NOT NULL
        `);

        await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "users_assigned_doctor_id_fkey"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "assigned_doctor_id"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "assigned_doctor_id" integer`);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "users_assigned_doctor_id_fkey" FOREIGN KEY ("assigned_doctor_id") REFERENCES "users"("id")
        `);

        // Visszafelé csak egy orvos állítható vissza asszisztensenként (a legkisebb doctor_id-jú) -
        // ez elkerülhetetlenül veszteséges, ha időközben valódi sok-a-sokhoz adatok jöttek létre.
        await queryRunner.query(`
            UPDATE "users" u
            SET "assigned_doctor_id" = (
                SELECT MIN(da."doctor_id") FROM "doctor_assistants" da WHERE da."assistant_id" = u."id"
            )
        `);

        await queryRunner.query(`DROP TABLE "doctor_assistants"`);
    }

}
