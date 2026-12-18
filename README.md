# Klinikai Időpontfoglaló Rendszer (Szakdolgozat)

Teljes körű klinika-menedzsment rendszer: időpontfoglalás, orvos-/asszisztens-/páciens-kezelés, jóváhagyási munkafolyamat, statisztika és értesítések. Két önálló projektből áll:

- **[`clinic-backend`](clinic-backend/)** — NestJS 12 + TypeORM + PostgreSQL API
- **[`clinic-frontend`](clinic-frontend/)** — Angular 21 kliens (FullCalendar-alapú naptár)

Részletes telepítési/futtatási útmutató mindkét almappa saját README-jében található.

## Gyors indítás

1. **Adatbázis**: legyen egy futó PostgreSQL szerver egy `clinic_db` nevű üres adatbázissal.
2. **Backend**:
   ```bash
   cd clinic-backend
   npm install
   cp .env.example .env     # töltsd ki a saját DB jelszavaddal
   npm run migration:run
   npm run start:dev
   ```
   API: `http://localhost:3000` · Swagger dokumentáció: `http://localhost:3000/api-docs`
3. **Frontend**:
   ```bash
   cd clinic-frontend
   npm install
   npm start
   ```
   Kliens: `http://localhost:4200`

## Szerepkörök

| Szerepkör | Mit tehet |
|---|---|
| **patient** | Regisztrál, időpontot foglal/módosít (a módosítás staff jóváhagyásáig függőben marad), saját profilját szerkeszti |
| **doctor** | Saját szabadnapjait, kínált szolgáltatásait és rendelési idejét kezeli; jóváhagyhatja a hozzá tartozó módosítási kéréseket; beállíthatja, melyik asszisztens tartozik hozzá |
| **assistant** | A hozzá rendelt orvos nevében jár el (szabadnap, szolgáltatás, jóváhagyás) |
| **admin** | Mindent lát és kezel: felhasználók, szerepkörök, szolgáltatások, orvos-asszisztens párosítás, blokkolás |

## Főbb funkciók

- Szerepkör-alapú jogosultságkezelés végig a backend API-n (nem csak a felületen elrejtve)
- Foglalási szabályok: múltbeli/1 évnél messzebbi időpont tiltása, orvosi szabadnap és egyedi rendelési idő figyelembevétele, orvos-szolgáltatás hozzárendelés, ütközés-ellenőrzés, páciens-profil teljesség
- Páciens általi módosítás jóváhagyási munkafolyamattal (staff hagyja jóvá/utasítja el)
- FullCalendar naptár heti/napi/havi nézettel, havi nézetben "van-e még szabad időpont" jelzéssel
- Vezérlőpulti statisztika (foglalás-szám, becsült bevétel, top szolgáltatások/orvosok)
- Adatbázis-alapú értesítések (harang ikon a navbar-ban)
- Biztonság: bcrypt jelszó-hash, JWT (`.env`-ből olvasott titkos kulccsal), blokkolt fiók azonnali kitiltása már kiadott tokennel is, rate limiting a login/regisztráció végpontokon
- TypeORM migrációk a séma verziózott kezeléséhez

## Ismert korlátozás

A backend Jest teszt-futtatása jelenleg nem működik a megszokott `npm test` paranccsal: a telepített `@nestjs/common`/`@nestjs/testing@12` csomagok kizárólag ESM modulként érhetők el, míg a Jest/ts-jest beállítás CommonJS-alapú. Ez egy, a projekt (pre-release) függőségeiből fakadó, a saját kódtól független inkompatibilitás — részletek és a megírt (jelenleg emiatt nem futtatható) tesztek a [`clinic-backend/README.md`](clinic-backend/README.md)-ben.
