# Clinic Frontend

A klinikai időpontfoglaló rendszer frontendje — **Angular 21** (standalone komponensek) + **FullCalendar**. Szakdolgozat projekt. A backend (NestJS) a testvér `clinic-backend` mappában található, a teljes rendszer áttekintéséhez lásd a repó gyökerében lévő [README.md](../README.md)-t.

## Előfeltételek

- Node.js 24+
- A `clinic-backend` szerver fusson a `http://localhost:3000` címen (a frontend erre a fix URL-re hívja az API-kat)

## Telepítés és futtatás

```bash
npm install
npm start          # ng serve - http://localhost:4200
```

A build automatikusan újratölt fájlváltozásra.

## Production build

```bash
npm run build       # a dist/ mappába épít
```

## Tesztek

```bash
npm test
```

## Főbb funkciók / oldalak

| Oldal | Leírás |
|---|---|
| `/about` (Bemutatkozás) | Publikus, bejelentkezés nélkül is elérhető kezdőlap |
| `/login`, `/register` | Belépés / regisztráció (session-alapú, `sessionStorage`-ban tárolt JWT) |
| `/appointments` (Időpontok) | FullCalendar naptár: foglalás, módosítás, jóváhagyási munkafolyamat, havi nézeti "van szabad időpont" jelzés |
| `/dashboard` (Vezérlőpult) | Statisztika, felhasználó-/szolgáltatáskezelés, orvosi szabadnapok, orvos-szolgáltatás és orvos-asszisztens hozzárendelés (mind kereséssel, mind görgethető listával) |
| `/profile` (Profilom) | Saját adatok (telefon, TAJ szám - foglaláshoz szükséges) |

## Megjegyzések az architektúráról

- Az app **zone.js nélkül** fut - emiatt a legtöbb komponens explicit `ChangeDetectorRef.detectChanges()` hívással frissíti a nézetet HTTP-válasz vagy időzített (pl. `setInterval`) esemény után; natív Angular `(click)` eseménykötéseknél erre nincs szükség.
- Globális, nem blokkoló `alert()`/`confirm()` helyettesítők: `ToastService` (`src/app/services/toast.service.ts`) és `ConfirmService` (`src/app/services/confirm.service.ts`), a gyökér `App` komponensben megjelenítve.
- `authInterceptor` minden kéréshez csatolja a JWT-t, és 401 válasznál automatikusan kijelentkeztet. `loadingInterceptor` egy apró globális betöltésjelzőt vezérel a futó kérések alapján.
