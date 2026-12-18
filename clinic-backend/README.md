# Clinic Backend

A klinikai időpontfoglaló rendszer backend API-ja — **NestJS 12** + **TypeORM** + **PostgreSQL**. Szakdolgozat projekt. A frontend (Angular) a testvér `clinic-frontend` mappában található, a teljes rendszer áttekintéséhez lásd a repó gyökerében lévő [README.md](../README.md)-t.

## Előfeltételek

- Node.js 24+
- PostgreSQL (helyileg futó szerver, egy `clinic_db` nevű adatbázissal)

## Telepítés

```bash
npm install
```

Hozd létre a `.env` fájlt a `.env.example` alapján (adatbázis-kapcsolat + JWT titkos kulcs):

```bash
cp .env.example .env
```

majd töltsd ki a saját PostgreSQL jelszavaddal.

## Adatbázis-séma (migrációk)

A séma TypeORM migrációkkal van kezelve (`synchronize: false`), a `src/migrations` mappában. Első indításkor futtasd le:

```bash
npm run migration:run
```

Üres adatbázis esetén a demó adatok (szerepkörönként egy-egy kipróbálható fiók, szolgáltatások, időpontok) betölthetők ezzel:

```bash
npm run seed
```

A seed csak akkor fut le, ha a `users` tábla üres, meglévő adatokat sosem módosít. A demó fiókok listája a gyökér [README.md](../README.md)-ben található.

További hasznos parancsok:

```bash
npm run migration:generate -- src/migrations/NevATested   # új migráció generálása az entitások alapján
npm run migration:revert                                   # utolsó migráció visszavonása
```

## Futtatás

```bash
npm run start:dev     # fejlesztői mód, fájlváltozásra újraindul
npm run start:prod     # production build futtatása (előbb: npm run build)
```

A szerver alapból a `http://localhost:3000` címen indul.

## API dokumentáció (Swagger)

Futó szerver mellett elérhető a `http://localhost:3000/api-docs` címen. A legtöbb végpont JWT bearer tokent vár: jelentkezz be a `POST /auth/login` végponton, majd a kapott `access_token`-t add meg a Swagger UI jobb felső "Authorize" gombjával.

## Tesztek

```bash
npm test
```

**Ismert korlátozás:** a projektben telepített `@nestjs/common`/`@nestjs/testing@12` csomagok kizárólag ESM modulként érhetők el, a jelenlegi Jest/ts-jest beállítás viszont CommonJS-alapú — emiatt a `*.spec.ts` fájlok jelenleg nem futtathatók a szokásos `npm test` paranccsal (ez a projekt függőségeinek pre-release jellegéből fakad, nem a saját kódtól). A megírt tesztek (pl. `appointments.service.spec.ts`, `auth.service.spec.ts`) emiatt szándékosan nem a `@nestjs/testing` `Test.createTestingModule()`-jét használják, hanem a service-eket közvetlenül, kézzel írt mock függőségekkel példányosítják — ez a réteg futtatható lenne, ha a teljes projekt ESM-re állna át (ez egy nagyobb, külön migrációt igénylő lépés).

## Architektúra röviden

| Modul | Felelősség |
|---|---|
| `auth` | Bejelentkezés/regisztráció, JWT kiállítás, brute-force elleni rate limiting |
| `users` | Felhasználók (admin/doctor/assistant/patient), blokkolás, orvos-asszisztens hozzárendelés, orvosi rendelési idő |
| `services` | Klinikai szolgáltatások (ár, időtartam) |
| `doctor-services` | Melyik orvos milyen szolgáltatást kínál |
| `doctor-leave` | Orvosi szabadnapok |
| `appointments` | Foglalás, módosítás jóváhagyási munkafolyamattal, ütközés-/szabadnap-/rendelésiidő-ellenőrzés |
| `notifications` | Egyszerű, adatbázis-alapú értesítések (harang ikon a frontend navbar-ban) |
| `stats` | Vezérlőpult-statisztika (foglalás-szám, bevétel, top szolgáltatások/orvosok) |

## Szerepkörök

- **patient** — saját maga foglalhat/módosíthat (módosítás staff jóváhagyásáig függőben marad)
- **doctor** — saját szabadnapjait/szolgáltatásait/rendelési idejét kezeli, jóváhagyhat módosítási kérést
- **assistant** — a hozzá rendelt orvos nevében jár el (szabadnap, szolgáltatás, jóváhagyás)
- **admin** — mindent lát/kezel, ő oszthatja ki a szerepköröket és az orvos-asszisztens párosítást
