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
npm test           # unit tesztek (86 db, adatbázis nélkül, mock függőségekkel)
npm run test:e2e   # HTTP-szintű integrációs teszt (14 db): valódi Nest alkalmazás, JWT, ValidationPipe
npm run test:cov   # unit tesztek lefedettségi jelentéssel
```

Mit fednek le a tesztek:

| Fájl | Terület |
|---|---|
| `users/users.controller.spec.ts` | Felhasználókezelés jogosultságai (csak admin töröl, személyzet csak pácienst módosít, engedélylista, önvédelem) |
| `appointments/appointments.controller.spec.ts` | Ki kinek foglalhat, ki melyik időpontot kezelheti/bírálhatja el, aznapi tilalom magyar idő szerint |
| `appointments/appointments.service.spec.ts` | Foglalási szabályok: múlt, 1 éves ablak, szabadnap, rendelési idő (kezdés és vége), szolgáltatás, ütközés, jóváhagyás |
| `users/users.service.spec.ts` | Jelszó-hash, e-mail normalizálás, minimális jelszóhossz, törlés idegen kulcs esetén |
| `common/validation.spec.ts` | Szerveroldali bemenet-validáció (ismeretlen mezők, jelszóhossz, formátumok) |
| `common/time.util.spec.ts` | Magyar időzóna (téli/nyári idő, éjfél körüli napváltás) |
| `auth/*.spec.ts` | Bejelentkezés, regisztráció, a szerepkör és a tiltás az adatbázisból jön |
| `test/api.e2e-spec.ts` | A fentiek HTTP kéréseken keresztül, együtt (401/403/400 válaszok) |

**Megjegyzés a futtatáshoz:** a NestJS 12 csomagjai (`@nestjs/common`, `@nestjs/testing`) csak ES modulként érhetők el, a tesztek viszont CommonJS-re fordulnak. A Jest 30 Node 24.9+ alatt ezeket natívan be tudja tölteni (`require(esm)`), de csak akkor, ha a Node a `--experimental-vm-modules` kapcsolóval indul. Ezt az `npm test` / `npm run test:e2e` scriptek elvégzik; a sima `npx jest` parancs ezért hibát ad.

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
