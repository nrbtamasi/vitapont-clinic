# VitaPont – klinikai időpontfoglaló rendszer

*Az egészség – pontosan.*

Szakdolgozati projekt: egy magánorvosi rendelő teljes körű időpontfoglaló és -kezelő rendszere. Időpontfoglalás jóváhagyási munkafolyamattal, orvos-, asszisztens- és páciens-kezelés, szabadnapok és rendelési idő, értesítések és statisztika.

| Rész | Technológia |
|---|---|
| [`clinic-frontend`](clinic-frontend/) | Angular 21 (standalone komponensek, zoneless), FullCalendar |
| [`clinic-backend`](clinic-backend/) | NestJS 12, TypeORM, PostgreSQL, JWT, bcrypt, Swagger |

---

## Gyors indítás Dockerrel (javasolt)

Csak [Docker Desktop](https://www.docker.com/products/docker-desktop/) kell hozzá, Node.js és PostgreSQL telepítése nem szükséges.

```bash
git clone https://github.com/nrbtamasi/vitapont-clinic.git
cd vitapont-clinic
docker compose up --build
```

Az első indítás néhány percig tart (a képek felépítése miatt). Ezután:

| Mi | Cím |
|---|---|
| Alkalmazás | http://localhost:4200 |
| API | http://localhost:3000 |
| API dokumentáció (Swagger) | http://localhost:3000/api-docs |

Első indításkor a backend automatikusan létrehozza az adatbázis-sémát (migrációk) és betölti a demó adatokat.

- Leállítás: `Ctrl+C`, vagy `docker compose down`
- Teljes alaphelyzet (az adatbázis törlése, a demó adatok újratöltése a következő indításkor): `docker compose down -v`

> A 3000-es, 4200-as portoknak szabadnak kell lenniük (ha a projekt fejlesztői szerverei is futnak, előbb azokat kell leállítani).

---

## Demó fiókok

Minden demó fiók jelszava: **`Demo1234!`**

| Szerepkör | E-mail | Megjegyzés |
|---|---|---|
| Admin | `admin@vitapont.hu` | Mindent lát és kezel |
| Orvos | `kovacs.anna@vitapont.hu` | Dr. Kovács Anna – belgyógyászat, kardiológia, labor · rendel: 08:00–16:00 |
| Orvos | `szabo.gabor@vitapont.hu` | Dr. Szabó Gábor – bőrgyógyászat, labor · rendel: 10:00–18:00 · két hét múlva szabadnapos |
| Asszisztens | `nagy.eszter@vitapont.hu` | Mindkét orvoshoz hozzá van rendelve |
| Páciens | `toth.peter@example.com` | Két lefoglalt időpontja van |
| Páciens | `kiss.julia@example.com` | Egy időpontjának módosítása jóváhagyásra vár |

Új páciens fiók a *Regisztráció* oldalon is létrehozható.

### Javasolt bemutató (kb. 10 perc)

1. **Páciensként** (`toth.peter@example.com`): az *Időpontok* oldalon foglalj egy szabad sávot. A naptár csak a saját foglalásaidat mutatja névvel, a többit „Foglalt”-ként. Módosítsd az egyik időpontodat: a kérés jóváhagyásra vár, addig az eredeti időpont marad érvényben.
2. **Asszisztensként** (`nagy.eszter@vitapont.hu`): a harang ikonnál értesítés jelzi a módosítási kérést. Az *Időpontok* oldalon hagyd jóvá vagy utasítsd el. Foglalj időpontot egy páciens nevében (a foglalási ablakban páciens is választható), majd a *Vezérlőpulton* nézd meg a statisztikát.
3. **Orvosként** (`szabo.gabor@vitapont.hu`): a *Vezérlőpulton* állíts be szabadnapot. Egy másik orvos időpontjára kattintva az csak megtekinthető, nem szerkeszthető.
4. **Adminként** (`admin@vitapont.hu`): felhasználók, szolgáltatások, orvos-szolgáltatás és orvos-asszisztens hozzárendelések kezelése, felhasználó tiltása, jelszó-visszaállítás. A vezérlőpult alján a *Műveleti napló* mutatja, ki mit módosított.

---

## Szerepkörök és jogosultságok

A jogosultságokat a backend minden végponton ellenőrzi, nem csak a felület rejti el őket.

| Szerepkör | Mit tehet |
|---|---|
| **Páciens** | Regisztrál, időpontot foglal magának; módosítást kérhet (ez a személyzet jóváhagyásáig függőben marad), saját profilját és jelszavát kezeli |
| **Orvos** | Saját időpontjait kezeli (foglalás páciens nevében, módosítás, lemondás, kérések elbírálása); páciensek személyes adatait (pl. TAJ szám) módosíthatja, munkatársakét nem; saját szabadnapjait, szolgáltatásait és asszisztenseit állítja be |
| **Asszisztens** | Ugyanezt teheti a hozzá rendelt orvos(ok) nevében – egy asszisztens több orvoshoz, egy orvoshoz több asszisztens is tartozhat |
| **Admin** | Mindent kezel: felhasználók (törlés csak neki engedett), szerepkörök, rendelési idők, szolgáltatások, hozzárendelések, tiltás, jelszó-visszaállítás, műveleti napló |

## Főbb funkciók

- **Foglalási szabályok:** múltbeli és 1 évnél távolabbi időpont tiltása, ütközésvizsgálat a szerveren és adatbázis-szinten (PostgreSQL `EXCLUDE` megkötés, egyidejű foglalásoknál is), a vizsgálat vége sem nyúlhat túl a rendelési időn, orvosi szabadnap és egyedi rendelési idő, orvos–szolgáltatás hozzárendelés, kitöltött páciensprofil (telefon, TAJ szám)
- **Jóváhagyási munkafolyamat:** a páciens módosítási kérését az orvos vagy az asszisztense bírálja el
- **Foglalás a páciens nevében:** az orvos és az asszisztens (pl. telefonos bejelentkezésnél) páciensválasztóval foglalhat, a páciens értesítést kap
- **Naptár** (FullCalendar) heti, napi és havi nézettel; a rendelési időn kívüli sávok és a szabadnapok jelölve, havi nézetben „van-e még szabad időpont” jelzés
- **Lemondás törlés helyett:** a lemondott időpont lemondott státusszal megmarad (ki és mikor mondta le), a sávja újra foglalható
- **Műveleti napló:** ki, mikor, mit módosított – adattakarékosan, csak azonosítókkal és mezőnevekkel (TAJ szám, telefonszám nem kerül bele)
- **Értesítések** (harang ikon) minden fontos változásról
- **Statisztika** a vezérlőpulton: foglalások száma, becsült bevétel, top szolgáltatások és orvosok
- **Biztonság:** szerveroldali bemenet-validáció (ismeretlen mezőt tartalmazó kérés elutasítva), bcrypt jelszó-hash, JWT a `.env`-ből olvasott kulccsal, tiltott fiók azonnali kizárása és szerepkör-változás azonnali érvényesülése már kiadott tokennel is, rate limiting a bejelentkezésen és a regisztráción, kis- és nagybetű-független, egyedi e-mail címek
- **Reszponzív felület**, mobilon lenyíló menüvel
- **Verziózott adatbázis-séma** TypeORM migrációkkal

---

## Telepítés Docker nélkül (fejlesztéshez)

Előfeltételek: **Node.js 24+** és egy futó **PostgreSQL** szerver egy üres `clinic_db` adatbázissal.

**Backend:**

```bash
cd clinic-backend
npm install
cp .env.example .env      # töltsd ki a saját adatbázis-jelszavaddal és egy egyedi JWT_SECRET-tel
npm run migration:run     # adatbázis-séma létrehozása
npm run seed              # demó adatok (csak üres adatbázisba)
npm run start:dev
```

**Frontend** (új terminálban):

```bash
cd clinic-frontend
npm install
npm start
```

Windows alatt a gyökérben lévő `start.bat` egyszerre elindítja a két fejlesztői szervert, és megnyitja az alkalmazást a böngészőben.

## Projektstruktúra

```
vitapont-clinic/
├── docker-compose.yml        # db + backend + frontend egy paranccsal
├── start.bat                 # fejlesztői szerverek indítása (Windows)
├── clinic-backend/           # NestJS API
│   └── src/
│       ├── auth/             # bejelentkezés, JWT stratégia
│       ├── users/            # felhasználók, profil, jelszóváltás
│       ├── appointments/     # foglalás, módosítás, jóváhagyás
│       ├── doctor-leave/     # orvosi szabadnapok
│       ├── doctor-services/  # orvos–szolgáltatás hozzárendelés
│       ├── doctor-assistants/# orvos–asszisztens (sok-a-sokhoz) hozzárendelés
│       ├── notifications/    # értesítések
│       ├── stats/            # statisztika
│       ├── migrations/       # TypeORM migrációk
│       └── seed.ts           # demó adatok
└── clinic-frontend/          # Angular kliens
    └── src/app/
        ├── pages/            # about, login, register, appointments, dashboard, profile
        ├── components/       # navbar, toast, megerősítő ablak
        └── services/
```

## Tesztek

```bash
cd clinic-backend
npm test           # 86 unit teszt (jogosultságok, foglalási szabályok, validáció, időzóna)
npm run test:e2e   # 14 HTTP-szintű integrációs teszt
```

A tesztek adatbázis nélkül futnak. Részletek: [`clinic-backend/README.md`](clinic-backend/README.md#tesztek).

