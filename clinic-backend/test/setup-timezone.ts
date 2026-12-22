import { pinProcessTimeZone } from '../src/common/time.util';

// A tesztek is a rendelő időzónájában futnak (mint az alkalmazás, lásd main.ts), így a helyi idővel
// megadott tesztidőpontok (pl. "holnap 10:00") a gép beállításától függetlenül budapesti időt jelentenek.
pinProcessTimeZone();
