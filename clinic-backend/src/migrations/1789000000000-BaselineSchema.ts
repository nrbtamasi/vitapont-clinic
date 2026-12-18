import { MigrationInterface, QueryRunner } from "typeorm";

// ALAP SÉMA: azokat a táblákat hozza létre, amelyek a migrációk bevezetése előtt, kézzel készültek
// (users, services, appointments, doctor_services, doctor_leave_days, valamint a két enum típus).
// Enélkül egy teljesen üres adatbázison (pl. friss Docker-konténerben) a későbbi migrációk és maga
// az alkalmazás sem tudna elindulni.
//
// Az időbélyege szándékosan korábbi a többi migrációnál, hogy üres adatbázison elsőként fusson le.
// A meglévő (fejlesztői) adatbázisokban ezek a táblák már léteznek: ott a migráció nem csinál semmit,
// csak bekerül a lefutottak közé.
//
// A séma a migrációk előtti állapotot tükrözi: a users táblán még rajta van az assigned_doctor_id
// oszlop (azt a DoctorAssistantsManyToMany migráció váltja ki és törli), a rendelési idő oszlopokat
// és a notifications táblát pedig az InitialFeatures migráció adja hozzá.
export class BaselineSchema1789000000000 implements MigrationInterface {
    name = 'BaselineSchema1789000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasTable('users')) {
            return;
        }

        await queryRunner.query(`CREATE TYPE "user_role" AS ENUM ('PATIENT', 'DOCTOR', 'ADMIN', 'ASSISTANT')`);
        await queryRunner.query(`CREATE TYPE "appointment_status" AS ENUM ('BOOKED', 'CANCELLED', 'COMPLETED')`);

        await queryRunner.query(`
            CREATE TABLE "users" (
                "id" SERIAL NOT NULL,
                "role" "user_role" NOT NULL,
                "email" character varying(255),
                "username" character varying(50),
                "password_hash" character varying(255) NOT NULL,
                "first_name" character varying(100) NOT NULL,
                "last_name" character varying(100) NOT NULL,
                "phone" character varying(20),
                "taj_number" character varying(20),
                "is_blocked" boolean DEFAULT false,
                "assigned_doctor_id" integer,
                CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "users_email_key" UNIQUE ("email"),
                CONSTRAINT "users_username_key" UNIQUE ("username")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "users_assigned_doctor_id_fkey" FOREIGN KEY ("assigned_doctor_id") REFERENCES "users"("id") ON DELETE SET NULL
        `);

        await queryRunner.query(`
            CREATE TABLE "services" (
                "id" SERIAL NOT NULL,
                "name" character varying(255) NOT NULL,
                "duration_minutes" integer NOT NULL,
                "price" integer NOT NULL,
                "is_active" boolean DEFAULT true,
                CONSTRAINT "services_pkey" PRIMARY KEY ("id")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE "appointments" (
                "id" SERIAL NOT NULL,
                "patient_id" integer,
                "doctor_id" integer,
                "service_id" integer,
                "start_time" timestamp without time zone NOT NULL,
                "end_time" timestamp without time zone NOT NULL,
                "status" "appointment_status" DEFAULT 'BOOKED',
                "created_at" timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
                "pending_doctor_id" integer,
                "pending_service_id" integer,
                "pending_start_time" timestamp without time zone,
                "pending_end_time" timestamp without time zone,
                CONSTRAINT "appointments_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id"),
                CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id"),
                CONSTRAINT "appointments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id"),
                CONSTRAINT "appointments_pending_doctor_id_fkey" FOREIGN KEY ("pending_doctor_id") REFERENCES "users"("id"),
                CONSTRAINT "appointments_pending_service_id_fkey" FOREIGN KEY ("pending_service_id") REFERENCES "services"("id")
            )
        `);

        await queryRunner.query(`
            CREATE TABLE "doctor_services" (
                "id" SERIAL NOT NULL,
                "doctor_id" integer,
                "service_id" integer,
                CONSTRAINT "doctor_services_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "doctor_services_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE,
                CONSTRAINT "doctor_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE
            )
        `);

        await queryRunner.query(`
            CREATE TABLE "doctor_leave_days" (
                "id" SERIAL NOT NULL,
                "doctor_id" integer NOT NULL,
                "date" date NOT NULL,
                "created_at" timestamp without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "doctor_leave_days_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "doctor_leave_days_doctor_id_date_key" UNIQUE ("doctor_id", "date"),
                CONSTRAINT "doctor_leave_days_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);
    }

    // Szándékosan nem töröl semmit: az alap séma visszavonása az ÖSSZES adat elvesztését jelentené.
    // Ráadásul egy meglévő adatbázisban ez a migráció fut le utoljára (a többi már korábban lefutott),
    // így egy figyelmetlen `migration:revert` épp ezt vonná vissza - ezt kell megakadályozni.
    // Egy üres adatbázis újraépítéséhez egyszerűen törölni kell az adatbázist (Dockerben: docker compose down -v).
    public async down(): Promise<void> {
        throw new Error('Az alap séma (BaselineSchema) visszavonása nem támogatott, mert minden adatot törölne.');
    }
}
