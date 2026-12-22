// A rendelő magyar időzónában működik: a "mai nap", a rendelési idő és a szabadnapok mind
// Europe/Budapest szerint értendők, függetlenül attól, hogy a szerver milyen időzónában fut.
//
// Korábban egyes ellenőrzések UTC-ben (toISOString), mások a szerver helyi idejében számoltak, így
// éjfél és hajnali 1 (nyáron 2) óra között a "mai nap" a kettőben eltért. Mostantól minden üzleti
// szabály ezt a segédfüggvényt használja.
export const CLINIC_TIME_ZONE = 'Europe/Budapest';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Egy időpont naptári napja ("ÉÉÉÉ-HH-NN") és időpontja ("ÓÓ:PP") magyar idő szerint
export function clinicDateTimeParts(value: string | Date): { date: string; time: string } {
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

// Az adatbázis-kapcsolat (session) időzónája: az adatbázis oldali now() / CURRENT_TIMESTAMP alapértékek
// (pl. created_at) is magyar idő szerint kerüljenek a "timestamp" oszlopokba, akkor is, ha maga a
// PostgreSQL szerver UTC-ben fut (pl. a Docker image alapértelmezése).
export const DB_SESSION_TIMEZONE_OPTIONS = { options: `-c timezone=${CLINIC_TIME_ZONE}` };

// A szerver folyamat időzónájának rögzítése. Az adatbázis "timestamp" (időzóna nélküli) oszlopaiba a
// TypeORM/pg a folyamat helyi idejében írja az időpontokat, ezért ennek mindig a rendelő időzónájának
// kell lennie - különben például egy UTC-ben futó felhőszerveren minden időpont 1-2 órával elcsúszna.
// A main.ts és a data-source.ts (migrációk, seed) legelején hívjuk meg.
export function pinProcessTimeZone() {
  process.env.TZ = CLINIC_TIME_ZONE;
}
