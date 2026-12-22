import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import huLocale from '@fullcalendar/core/locales/hu';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';

// Hétvégén (szombat/vasárnap) a naptár következő hétköznapját (jövő hétfőt) adja vissza,
// egyébként undefined-et (a FullCalendar ilyenkor a mai napot használja alapértelmezettként).
function getInitialCalendarDate(): Date | undefined {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = vasárnap, 6 = szombat
  if (dayOfWeek !== 0 && dayOfWeek !== 6) {
    return undefined;
  }
  const daysUntilMonday = dayOfWeek === 0 ? 1 : 2;
  const nextMonday = new Date(now);
  nextMonday.setDate(now.getDate() + daysUntilMonday);
  return nextMonday;
}

@Component({
  selector: 'app-appointments',
  standalone: true,
  imports: [CommonModule, FullCalendarModule, FormsModule],
  templateUrl: './appointments.html',
  styleUrl: './appointments.scss'
})
export class Appointments implements OnInit {
  errorMessage = '';

  isModalOpen = false;
  isEditMode = false;
  selectedAppointmentId: string | null = null;

  selectedDate = '';
  selectedTime = '';
  availableTimes: string[] = [];

  selectedDoctorId = '';
  selectedServiceId = '';

  appointments: any[] = [];
  doctors: any[] = [];

  // SZEMÉLYZETI FOGLALÁS A PÁCIENS NEVÉBEN: a választható (nem tiltott) páciensek és a kereső
  patients: any[] = [];
  selectedPatientId = '';
  patientSearch = '';
  services: any[] = [];

  // A naptár fölötti orvos-szűrő: ha ki van választva, csak az adott orvos időpontjai/szabadnapjai látszanak
  calendarDoctorFilter = '';

  // ORVOS SZABADNAPOK (a kezelésük a vezérlőpulton van, itt csak megjelenítjük/figyelembe vesszük)
  leaveDays: any[] = [];

  // ORVOS-SZOLGÁLTATÁS HOZZÁRENDELÉSEK (a kezelésük a vezérlőpulton van): ha egy orvosnak van
  // legalább egy hozzárendelése, csak azok a szolgáltatások foglalhatók hozzá; ha nincs egyáltalán,
  // minden foglalható (nincs korlátozás).
  doctorServiceMappings: any[] = [];

  currentUserRole = '';
  loggedInUserId: string | null = null;
  assignedDoctorIds: string[] = []; // Csak assistant-nál értelmezett: a hozzá rendelt orvosok ID-jai (egy assistant több orvosnak is segíthet)

  // A saját profil (telefon, TAJ szám) - foglalás előtt ki kell legyen töltve
  ownProfile: any = null;

  // A naptár épp aktív nézete (hét/nap/hónap) - havi nézetben a patient csak a sajátját lássa
  currentViewType = 'timeGridWeek';
  // A naptárban épp látszó időszak eleje/vége (a datesSet frissíti) - a havi nézet "van-e szabad időpont" jelzéshez kell
  currentViewStart: Date | null = null;
  currentViewEnd: Date | null = null;

  // Fél órás időrács 08:00-tól 18:00-ig (utolsó kezdés 17:30), ezzel ellenőrizzük havi nézetben, hogy van-e még szabad hely aznapra
  private readonly halfHourSlots: string[] = (() => {
    const slots: string[] = [];
    for (let h = 8; h < 18; h++) {
      slots.push(`${h.toString().padStart(2, '0')}:00`);
      slots.push(`${h.toString().padStart(2, '0')}:30`);
    }
    return slots;
  })();

  // PÁCIENS ADATAI POPUP (staff számára, az "ⓘ" ikonra kattintva)
  isPatientInfoModalOpen = false;
  selectedPatientInfo: any = null;

  get isStaffRole(): boolean {
    return ['admin', 'doctor', 'assistant'].includes(this.currentUserRole);
  }

  // Orvosonkénti jogosultság (a backend is ellenőrzi): admin minden orvos időpontjait kezelheti,
  // orvos csak a sajátjait, assistant a hozzá rendelt orvos(ok)ét. Foglalás, módosítás, törlés és
  // jóváhagyás egyaránt erre épül.
  canManageDoctor(doctorId: any): boolean {
    if (this.currentUserRole === 'admin') {
      return true;
    }
    if (this.currentUserRole === 'doctor') {
      return String(doctorId) === String(this.loggedInUserId);
    }
    if (this.currentUserRole === 'assistant') {
      return this.assignedDoctorIds.includes(String(doctorId));
    }
    return false;
  }

  // A személyzet által kezelhető orvosok (foglalásnál és áthelyezésnél csak ezek választhatók)
  get bookableDoctors(): any[] {
    return this.doctors.filter(d => this.canManageDoctor(d.id));
  }

  // A foglalási ablak orvoslistája: személyzetnél a kezelt orvosokra szűkítve, páciensnél minden orvos
  get modalDoctorOptions(): any[] {
    return this.isStaffRole ? this.bookableDoctors : this.doctors;
  }

  // Páciens-kereső: név, e-mail vagy TAJ szám alapján szűr (a kiválasztott páciens mindig a listában marad)
  get filteredPatients(): any[] {
    const term = this.patientSearch.trim().toLowerCase();
    if (!term) {
      return this.patients;
    }
    return this.patients.filter(p =>
      String(p.id) === String(this.selectedPatientId) ||
      `${p.lastName} ${p.firstName}`.toLowerCase().includes(term) ||
      (p.email || '').toLowerCase().includes(term) ||
      (p.tajNumber || '').includes(term)
    );
  }

  // Legfeljebb 1 évvel előre lehet időpontot foglalni
  get maxBookingDateStr(): string {
    const maxDate = new Date();
    maxDate.setFullYear(maxDate.getFullYear() + 1);
    return maxDate.toISOString().substring(0, 10);
  }

  // Múltbeli időpontra nem lehet foglalni
  get minBookingDateStr(): string {
    return new Date().toISOString().substring(0, 10);
  }

  calendarOptions: CalendarOptions = {
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    initialView: 'timeGridWeek',
    // Ha ma hétvége van (szombat/vasárnap), az aktuális hét hétköznapjai már elmúltak (nem
    // foglalhatók), ezért ilyenkor alapértelmezetten a KÖVETKEZŐ hetet nyitjuk meg, ne egy
    // olyan hetet, amin gyakorlatilag semmi sem foglalható már.
    initialDate: getInitialCalendarDate(),
    locales: [huLocale],
    locale: 'hu',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay'
    },

    // A rendelő csak hétköznap tart nyitva: hétvégén (0=vasárnap, 6=szombat) sem heti, sem havi nézetben nem jelenik meg nap
    hiddenDays: [0, 6],
    // A fejlécben a napra (dátumra) kattintva átvált napi nézetre arra a napra
    navLinks: true,

    slotMinTime: '08:00:00',
    slotMaxTime: '18:00:00',
    slotDuration: '00:30:00',
    allDaySlot: false,
    expandRows: false,
    height: '650px',

    // Nyomon követjük, melyik nézet (hét/nap/hónap) van épp aktívan, hogy havi nézetben
    // a patient csak a saját időpontjait lássa.
    datesSet: (arg) => {
      this.currentViewType = arg.view.type;
      this.currentViewStart = arg.view.currentStart;
      this.currentViewEnd = arg.view.currentEnd;
      this.refreshCalendarEvents();
    },

    // Az esemény tartalmát saját HTML-lel rendereljük, hogy staff számára megjelenjen
    // egy "ⓘ" ikon, amire kattintva a páciens adatai megnézhetők.
    eventContent: (arg) => {
      const apt = arg.event.extendedProps as any;

      // Havi nézetben a cellák nagyon kicsik: a teljes cím ("Vezetéknév Keresztnév - Szolgáltatás")
      // csúnyán levágva jelenne meg, ezért ott egy rövid, idővel ellátott címkét mutatunk ikon nélkül.
      // Részletek megtekintéséhez úgyis napi nézetre váltunk kattintáskor (lásd eventClick).
      if (this.currentViewType === 'dayGridMonth') {
        // Napi "van-e még szabad időpont" jelzőcsík - lásd buildAvailabilityBadges()
        if (apt.isAvailabilityBadge) {
          const icon = apt.isFree ? '✓' : '✗';
          const cssClass = apt.isFree ? 'is-free' : 'is-full';
          return { html: `<div class="fc-event-availability-badge ${cssClass}">${icon} ${arg.event.title}</div>` };
        }

        const timeStr = arg.event.start
          ? new Date(arg.event.start).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })
          : '';
        let shortLabel: string;
        if (apt.isLeaveDay) {
          shortLabel = 'Nem rendel';
        } else if (apt.isPendingBlock) {
          shortLabel = 'Módosítás';
        } else {
          const isOwn = (apt.patient?.id === this.loggedInUserId || apt.patientId === this.loggedInUserId);
          shortLabel = (this.isStaffRole || isOwn) ? (apt.patient?.lastName || 'Foglalás') : 'Foglalt';
        }
        return { html: `<div class="fc-event-month-compact"><span class="fc-event-time-compact">${timeStr}</span> ${shortLabel}</div>` };
      }

      const titleHtml = `<span class="fc-event-title">${arg.event.title}</span>`;
      const showInfoIcon = !apt.isLeaveDay && !apt.isPendingBlock && this.isStaffRole && apt.patient;
      const iconHtml = showInfoIcon ? `<span class="info-icon-btn" title="Páciens adatai">ⓘ</span>` : '';
      // FONTOS: NEM "fc-event-main-frame" a class neve, mert az egy FullCalendar saját belső
      // class-a (a timeGrid nézet ütközteti flex-direction: column-ra állítja), és emiatt rövid
      // (pl. 15-20 perces) időpontoknál a cím és az ikon egymás ALÁ került, kilógva a dobozból.
      return { html: `<div class="clinic-event-row">${titleHtml}${iconHtml}</div>` };
    },

    // ÚJ IDŐPONT
    dateClick: (info) => {
      if (info.view.type === 'dayGridMonth') {
        info.view.calendar.changeView('timeGridDay', info.dateStr);
      } else {
        this.isEditMode = false;
        this.selectedAppointmentId = null;
        this.errorMessage = '';

        this.selectedDate = info.dateStr.substring(0, 10);
        this.selectedTime = info.dateStr.substring(11, 16);
        // Ha a naptár fölött már ki van választva egy orvos, azt ajánljuk fel alapból is
        this.selectedDoctorId = this.calendarDoctorFilter || '';
        this.selectedServiceId = '';
        this.selectedPatientId = '';
        this.patientSearch = '';

        // Személyzetnél csak kezelt orvos lehet előre kiválasztva; ha egyetlen ilyen van, azt ajánljuk fel
        if (this.isStaffRole) {
          const bookable = this.bookableDoctors;
          if (!bookable.some(d => String(d.id) === String(this.selectedDoctorId))) {
            this.selectedDoctorId = bookable.length === 1 ? String(bookable[0].id) : '';
          }
        }

        this.isModalOpen = true;
        this.cdr.detectChanges();
      }
    },

    // MEGLÉVŐ IDŐPONTRA KATTINTÁS
    eventClick: (info) => {
      const apt = info.event.extendedProps as any;
      if (apt.isLeaveDay || apt.isPendingBlock) {
        return; // A háttér (szürke "nem rendel", illetve a függő módosítás miatt foglalt sáv) nem kattintható
      }

      // Havi nézetben a kis cellák miatt nem próbálunk részleteket mutatni: bármely eseményre kattintva
      // egyszerűen átváltunk napi nézetre az adott napra, ahol már minden jól látszik és kezelhető.
      if (this.currentViewType === 'dayGridMonth') {
        const dateStr = (info.event.startStr || '').substring(0, 10);
        info.view.calendar.changeView('timeGridDay', dateStr);
        return;
      }

      // Ha az "ⓘ" ikonra kattintottak, a páciens adatait mutatjuk meg (csak staffnak, csak ha nincs maszkolva)
      const target = info.jsEvent.target as HTMLElement;
      if (target.closest('.info-icon-btn')) {
        if (this.isStaffRole && apt.patient) {
          this.openPatientInfoModal(apt.patient);
        }
        return;
      }

      const isOwnAppointment = (apt.patient?.id === this.loggedInUserId || apt.patientId === this.loggedInUserId);
      const isStaff = this.isStaffRole;

      // Más orvos időpontját a személyzet csak megtekintheti (páciens adatai), nem szerkesztheti
      if (isStaff && !this.canManageDoctor(apt.doctor?.id || apt.doctorId)) {
        if (apt.patient) {
          this.openPatientInfoModal(apt.patient);
        }
        this.toast.info('Ez az időpont másik orvoshoz tartozik, csak megtekintheted.');
        return;
      }

      // Csak akkor nyitjuk meg a szerkesztőt, ha személyzet, vagy a saját foglalása
      if (isStaff || isOwnAppointment) {
        // Aznapi időpontot már senki sem módosíthat
        if (this.isAppointmentToday(apt.startTime)) {
          this.toast.error('A mai napra eső időpontot már nem lehet módosítani!');
          return;
        }

        // Patient-nek már van egy jóváhagyásra váró módosítási kérése erre az időpontra
        if (!isStaff && apt.pendingStartTime) {
          this.toast.error('Már van egy jóváhagyásra váró módosítási kérésed erre az időpontra. Meg kell várnod, amíg elbírálják.');
          return;
        }

        this.isEditMode = true;
        this.selectedAppointmentId = apt.id;
        this.errorMessage = '';

        const dateObj = new Date(apt.startTime);
        const offset = dateObj.getTimezoneOffset() * 60000;
        const localISOTime = new Date(dateObj.getTime() - offset).toISOString();

        this.selectedDate = localISOTime.substring(0, 10);
        this.selectedTime = localISOTime.substring(11, 16);

        this.selectedDoctorId = apt.doctor?.id || apt.doctorId || '';
        this.selectedServiceId = apt.service?.id || apt.serviceId || '';

        this.isModalOpen = true;
        this.cdr.detectChanges();
      } else {
        // Ha sima páciens próbál rákattintani egy idegen "Foglalt" mezőre
        this.toast.error('Ez az időpont már foglalt.');
      }
    },

    events: []
  };

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private toast: ToastService,
    private confirmService: ConfirmService,
  ) {}

  ngOnInit() {
    this.decodeUserFromToken();
    this.generateTimeSlots();
    this.fetchAppointments();
    this.fetchDoctors();
    this.fetchServices();
    this.fetchLeaveDays();
    this.fetchDoctorServiceMappings();
    this.fetchOwnProfile();
    if (this.isStaffRole) {
      this.fetchPatients();
    }
  }

  // Csak a személyzetnek: a páciensek listája a "foglalás a páciens nevében" funkcióhoz (tiltottak nélkül)
  fetchPatients() {
    this.http.get<any[]>('http://localhost:3000/users?role=patient').subscribe({
      next: (data) => {
        this.patients = data
          .filter(p => !p.isBlocked)
          .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'hu'));
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a páciensek betöltésekor:', err)
    });
  }

  fetchOwnProfile() {
    this.http.get<any>('http://localhost:3000/users/me').subscribe({
      next: (data) => {
        this.ownProfile = data;
      },
      error: (err) => console.error('Hiba a saját profil betöltésekor:', err)
    });
  }

  // Foglalás előtt a saját profilban ki kell legyen töltve a telefonszám és a TAJ szám
  get isOwnProfileComplete(): boolean {
    return !!(this.ownProfile?.phone && this.ownProfile?.tajNumber);
  }

  decodeUserFromToken() {
    const token = sessionStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        this.loggedInUserId = payload.sub || payload.id;
        this.currentUserRole = (payload.role || payload.user_role || '').toLowerCase();
        this.assignedDoctorIds = Array.isArray(payload.assignedDoctorIds)
          ? payload.assignedDoctorIds.map((id: number) => String(id))
          : [];
      } catch (e) {
        console.error('Token dekódolási hiba', e);
      }
    }
  }

  generateTimeSlots() {
    this.availableTimes = [];
    for (let h = 8; h <= 17; h++) {
      for (let m = 0; m < 60; m += 15) {
        if (h === 17 && m > 0) break;
        const hh = h.toString().padStart(2, '0');
        const mm = m.toString().padStart(2, '0');
        this.availableTimes.push(`${hh}:${mm}`);
      }
    }
  }

  fetchAppointments() {
    this.http.get<any[]>('http://localhost:3000/appointments').subscribe({
      next: (data) => {
        this.appointments = data;
        this.refreshCalendarEvents();
      },
      error: (err) => console.error('Hiba az időpontok betöltésekor:', err)
    });
  }

  fetchLeaveDays() {
    this.http.get<any[]>('http://localhost:3000/doctor-leave').subscribe({
      next: (data) => {
        this.leaveDays = data;
        this.refreshCalendarEvents();
      },
      error: (err) => console.error('Hiba a szabadnapok betöltésekor:', err)
    });
  }

  // Meghívjuk, amikor a naptár fölötti orvos-szűrő változik
  onDoctorFilterChange() {
    this.refreshCalendarEvents();
    this.updateBusinessHours();
  }

  // Egy orvos rendelési idejének megjelenítése ("08:00–18:00"), az alapértelmezett sáv, ha nincs egyedileg beállítva
  formatWorkingHours(doc: any): string {
    const start = doc?.workStartTime || '08:00';
    const end = doc?.workEndTime || '18:00';
    return `${start}–${end}`;
  }

  // Melyik orvos rendelési idejét vegyük figyelembe a naptár háttér-kiemeléséhez: ha van explicit
  // orvos-szűrő, azt; egyébként doctor/assistant esetén a saját/hozzárendelt orvosét. Ha több orvos is
  // érintett (pl. patient/admin szűrő nélkül), nincs egyértelmű sáv, ilyenkor nem emelünk ki semmit.
  private getEffectiveHoursDoctorId(): string | null {
    if (this.calendarDoctorFilter) {
      return String(this.calendarDoctorFilter);
    }
    if (this.currentUserRole === 'doctor' && this.loggedInUserId) {
      return String(this.loggedInUserId);
    }
    // Ha az assistant pontosan egy orvoshoz van rendelve, egyértelmű, kit mutassunk; ha többhöz,
    // szűrő hiányában nincs egyértelmű válasz (ugyanúgy, mint admin/patient esetén szűrő nélkül).
    if (this.currentUserRole === 'assistant' && this.assignedDoctorIds.length === 1) {
      return this.assignedDoctorIds[0];
    }
    return null;
  }

  // A naptár háttér-kiemelését (businessHours) mindig az érintett orvos ÉLŐ (aktuális) rendelési
  // idejéhez igazítja, tehát ha egy orvos módosítja a rendelési idejét, az itt azonnal, a naptár
  // hátterének elszürkülő/kiemelt sávjaként is látszik, nem csak a foglaláskori szerver oldali ellenőrzésnél.
  private updateBusinessHours() {
    const doctorId = this.getEffectiveHoursDoctorId();
    const doctor = doctorId ? this.doctors.find(d => String(d.id) === doctorId) : null;

    this.calendarOptions.businessHours = doctor
      ? [{
          daysOfWeek: [1, 2, 3, 4, 5],
          startTime: `${doctor.workStartTime || '08:00'}:00`,
          endTime: `${doctor.workEndTime || '18:00'}:00`,
        }]
      : false;

    this.cdr.detectChanges();
  }

  // Az időpontokból és a szabadnapokból együtt állítja össze a naptár eseményeit,
  // hogy egyik lekérdezés se írja felül a másik eredményét. Ha van orvos-szűrő beállítva,
  // csak az adott orvos időpontjai/szabadnapjai kerülnek be.
  private refreshCalendarEvents() {
    const isStaff = this.isStaffRole;
    const filterId = this.calendarDoctorFilter;

    let visibleAppointments = filterId
      ? this.appointments.filter(apt => String(apt.doctor?.id || apt.doctorId) === String(filterId))
      : this.appointments;

    // Havi nézetben a patient csak a saját időpontjait lássa, mások foglalásai (még "Foglalt" placeholderként se) ne zsúfolják tele a hónapot
    if (this.currentViewType === 'dayGridMonth' && !isStaff) {
      visibleAppointments = visibleAppointments.filter(apt =>
        apt.patient?.id === this.loggedInUserId || apt.patientId === this.loggedInUserId
      );
    }

    const visibleLeaveDays = filterId
      ? this.leaveDays.filter(l => String(l.doctorId) === String(filterId))
      : this.leaveDays;

    const appointmentEvents = visibleAppointments.map(apt => {
      const isOwn = (apt.patient?.id === this.loggedInUserId || apt.patientId === this.loggedInUserId);

      let eventTitle = '';
      let eventColor = '#3498db'; // Alap kék

      if (isStaff || isOwn) {
        const patientName = apt.patient ? `${apt.patient.lastName} ${apt.patient.firstName}` : 'Ismeretlen páciens';
        const serviceName = apt.service?.name || 'Vizsgálat';
        eventTitle = `${patientName} - ${serviceName}`;
        eventColor = apt.status === 'BOOKED' ? '#3498db' : '#95a5a6';
        // Jelezzük, ha van jóváhagyásra váró módosítási kérés ehhez az időponthoz
        if (apt.pendingStartTime) {
          eventTitle += ' ⏳';
        }
      } else {
        eventTitle = 'Foglalt';
        eventColor = '#e74c3c';
      }

      return {
        title: eventTitle,
        start: apt.startTime,
        end: apt.endTime,
        backgroundColor: eventColor,
        borderColor: 'transparent',
        extendedProps: { ...apt }
      };
    });

    // Amíg egy módosítási kérés jóváhagyásra vár, a kért új időpontot is "foglaltként" jelöljük mindenki
    // számára, hogy senki más ne tudjon ugyanarra az orvos-időpont kombinációra foglalni.
    const pendingBlockEvents = visibleAppointments
      .filter(apt => apt.pendingStartTime)
      .map(apt => {
        const isOwn = (apt.patient?.id === this.loggedInUserId || apt.patientId === this.loggedInUserId);
        let title = 'Foglalt (módosítás jóváhagyásra vár)';
        if (isStaff || isOwn) {
          const patientName = apt.patient ? `${apt.patient.lastName} ${apt.patient.firstName}` : 'Ismeretlen páciens';
          const doctorName = apt.pendingDoctor ? `Dr. ${apt.pendingDoctor.lastName} ${apt.pendingDoctor.firstName}` : 'Orvos';
          title = `${patientName} – jóváhagyásra vár (${doctorName})`;
        }
        return {
          title,
          start: apt.pendingStartTime,
          end: apt.pendingEndTime,
          backgroundColor: '#f39c12',
          borderColor: 'transparent',
          extendedProps: { isPendingBlock: true, sourceAppointmentId: apt.id, doctorId: apt.pendingDoctorId }
        };
      });

    // Az orvos szabadnapját szürke háttérrel jelöljük a teljes napi sávra. Ha ugyanarra a napra több
    // orvosnak is van szabadnapja, azok külön-külön a teljes napi sávot fednék le, és a szövegük
    // pontosan egymásra íródna - ezért dátum szerint csoportosítunk, és naponta egyetlen összevont
    // háttér-eseményt hozunk létre, ami minden aznap szabadságon lévő orvost felsorol.
    const leaveDaysByDate = new Map<string, any[]>();
    visibleLeaveDays.forEach(leave => {
      const list = leaveDaysByDate.get(leave.date) || [];
      list.push(leave);
      leaveDaysByDate.set(leave.date, list);
    });

    const leaveEvents = Array.from(leaveDaysByDate.entries()).map(([date, leavesOnDate]) => {
      const doctorNames = leavesOnDate.map(l => l.doctor ? `Dr. ${l.doctor.lastName} ${l.doctor.firstName}` : 'Orvos');
      const title = doctorNames.length > 1
        ? `${doctorNames.join(', ')} nem rendelnek`
        : `${doctorNames[0]} nem rendel`;
      return {
        title,
        start: `${date}T08:00:00`,
        end: `${date}T18:00:00`,
        display: 'background',
        backgroundColor: '#7f8c8d',
        extendedProps: { isLeaveDay: true, doctorIds: leavesOnDate.map(l => l.doctorId), date }
      };
    });

    // Havi nézetben minden (jövőbeli, hétköznapi) napra jelezzük egy apró csíkkal, hogy van-e még szabad időpont
    const availabilityEvents = this.currentViewType === 'dayGridMonth'
      ? this.buildAvailabilityBadges()
      : [];

    this.calendarOptions.events = [...appointmentEvents, ...pendingBlockEvents, ...leaveEvents, ...availabilityEvents];
    this.cdr.detectChanges();
  }

  // Melyik orvos(ok) alapján ellenőrizzük a szabad időpontokat havi nézetben:
  // ha van orvos-szűrő, csak az; doctor/assistant esetén a sajátja/hozzárendeltje; egyébként az összes orvos
  // (a nap akkor "szabad", ha legalább egyiküknél van még hely).
  private getAvailabilityDoctorIds(): string[] {
    if (this.calendarDoctorFilter) {
      return [String(this.calendarDoctorFilter)];
    }
    if (this.currentUserRole === 'doctor' && this.loggedInUserId) {
      return [String(this.loggedInUserId)];
    }
    if (this.currentUserRole === 'assistant' && this.assignedDoctorIds.length) {
      return this.assignedDoctorIds;
    }
    return this.doctors.map(d => String(d.id));
  }

  // Van-e még legalább egy szabad (nem ütköző, nem szabadnapra eső, jövőbeli) fél órás sáv az adott napon
  private dayHasFreeSlot(dateStr: string): boolean {
    const doctorIds = this.getAvailabilityDoctorIds();
    if (doctorIds.length === 0) return false;

    const now = new Date();

    for (const doctorId of doctorIds) {
      if (this.isDoctorOnLeave(doctorId, dateStr)) continue;

      for (const time of this.halfHourSlots) {
        const start = new Date(`${dateStr}T${time}:00`);
        if (start < now) continue;
        const end = new Date(start.getTime() + 30 * 60000);
        if (!this.checkOverlap(start, end, doctorId, null)) {
          return true;
        }
      }
    }
    return false;
  }

  // Helyi (nem UTC-re konvertált) dátum "ÉÉÉÉ-HH-NN" formátumban - a toISOString() a helyi időzóna
  // eltolása miatt (pl. UTC+2) egy nappal visszafelé csúsztatná a dátumot éjfélkor, ami a hónap-nézeti
  // jelzőcsíkoknál napokat "tolt át" a szomszédos cellába (péntekek eltűntek, hétvégeszűrő miatt).
  private formatLocalDate(d: Date): string {
    const y = d.getFullYear();
    const m = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // A naptárban épp látszó hónap minden jövőbeli hétköznapjára egy apró jelzőesemény ("Van szabad időpont" / "Nincs szabad hely")
  private buildAvailabilityBadges(): any[] {
    if (!this.currentViewStart || !this.currentViewEnd) return [];

    const events: any[] = [];
    const todayStr = this.formatLocalDate(new Date());
    const maxStr = this.maxBookingDateStr;

    const cursor = new Date(this.currentViewStart);
    const rangeEnd = new Date(this.currentViewEnd);

    while (cursor < rangeEnd) {
      const dow = cursor.getDay();
      const dateStr = this.formatLocalDate(cursor);

      if (dow !== 0 && dow !== 6 && dateStr >= todayStr && dateStr <= maxStr) {
        const isFree = this.dayHasFreeSlot(dateStr);
        events.push({
          title: isFree ? 'Van szabad időpont' : 'Nincs szabad hely',
          start: `${dateStr}T00:00:01`,
          backgroundColor: isFree ? '#2ecc71' : '#95a5a6',
          borderColor: 'transparent',
          extendedProps: { isAvailabilityBadge: true, isFree }
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return events;
  }

  fetchDoctors() {
    this.http.get<any[]>('http://localhost:3000/users?role=doctor').subscribe({
      next: (data) => {
        this.doctors = data;
        this.updateBusinessHours();
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a userek betöltésekor:', err)
    });
  }

  fetchServices() {
    this.http.get<any[]>('http://localhost:3000/services').subscribe({
      next: (data) => {
        this.services = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a szolgáltatások betöltésekor:', err)
    });
  }

  fetchDoctorServiceMappings() {
    this.http.get<any[]>('http://localhost:3000/doctor-services').subscribe({
      next: (data) => {
        this.doctorServiceMappings = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba az orvos-szolgáltatás hozzárendelések betöltésekor:', err)
    });
  }

  // A kiválasztott orvoshoz elérhető szolgáltatások: ha van legalább egy hozzárendelése, csak azok;
  // ha nincs egyetlen sem, minden szolgáltatás foglalható (nincs korlátozás rá).
  get servicesForSelectedDoctor(): any[] {
    if (!this.selectedDoctorId) {
      return this.services;
    }
    const allowedIds = this.doctorServiceMappings
      .filter(m => String(m.doctorId) === String(this.selectedDoctorId))
      .map(m => String(m.serviceId));

    if (allowedIds.length === 0) {
      return this.services;
    }
    return this.services.filter(s => allowedIds.includes(String(s.id)));
  }

  // Amikor a modálban az orvos mezőt módosítják, ha a korábban kiválasztott szolgáltatás
  // már nem érvényes az új orvoshoz, töröljük a kiválasztást.
  onModalDoctorChange() {
    const stillValid = this.servicesForSelectedDoctor.some(s => String(s.id) === String(this.selectedServiceId));
    if (!stillValid) {
      this.selectedServiceId = '';
    }
  }

  closeModal() {
    this.isModalOpen = false;
    this.cdr.detectChanges();
  }

  checkOverlap(newStart: Date, newEnd: Date, doctorId: string, currentAppointmentId: string | null): boolean {
    return this.appointments.some(apt => {
      if (currentAppointmentId && apt.id === currentAppointmentId) {
        return false;
      }

      const aptDoctorId = apt.doctor?.id || apt.doctorId;
      // Itt is mindkettőt String-gé alakítjuk a biztonság kedvéért!
      if (String(aptDoctorId) === String(doctorId)) {
        const existingStart = new Date(apt.startTime);
        const existingEnd = new Date(apt.endTime);
        if (newStart < existingEnd && newEnd > existingStart) {
          return true;
        }
      }

      // Amíg egy módosítási kérés jóváhagyásra vár, a kért új időpont is foglaltnak számít
      if (apt.pendingStartTime && String(apt.pendingDoctorId) === String(doctorId)) {
        const pendingStart = new Date(apt.pendingStartTime);
        const pendingEnd = new Date(apt.pendingEndTime);
        if (newStart < pendingEnd && newEnd > pendingStart) {
          return true;
        }
      }

      return false;
    });
  }

  // A kiválasztott orvos ezen a napon nem rendel-e (helyben, a szerver oldali ellenőrzés mellett)
  isDoctorOnLeave(doctorId: string, dateStr: string): boolean {
    return this.leaveDays.some(l => String(l.doctorId) === String(doctorId) && l.date === dateStr);
  }

  // Aznapra eső időpontot már senki sem módosíthat/törölhet
  isAppointmentToday(startTime: string | Date): boolean {
    const apptDate = new Date(startTime).toISOString().substring(0, 10);
    const todayDate = new Date().toISOString().substring(0, 10);
    return apptDate === todayDate;
  }

  // --- PÁCIENS ADATAI POPUP (staff, az "ⓘ" ikonra kattintva) ---

  openPatientInfoModal(patient: any) {
    this.selectedPatientInfo = patient;
    this.isPatientInfoModalOpen = true;
    this.cdr.detectChanges();
  }

  closePatientInfoModal() {
    this.isPatientInfoModalOpen = false;
    this.selectedPatientInfo = null;
    this.cdr.detectChanges();
  }

  async saveAppointment() {
   // 1. Üres mezők ellenőrzése
    if (!this.selectedDate || !this.selectedTime || !this.selectedDoctorId || !this.selectedServiceId) {
      this.toast.error('Kérjük, töltsön ki minden mezőt a foglaláshoz!');
      return;
    }

    // 1a. Személyzeti új foglalás: kötelező pácienst választani, és annak profilja legyen kitöltve
    const selectedPatient = this.patients.find(p => String(p.id) === String(this.selectedPatientId));
    if (this.isStaffRole && !this.isEditMode) {
      if (!selectedPatient) {
        this.toast.error('Válaszd ki a pácienst, akinek az időpontot foglalod!');
        return;
      }
      if (!selectedPatient.phone || !selectedPatient.tajNumber) {
        this.toast.error('A páciens profiljából hiányzik a telefonszám vagy a TAJ szám, előbb ezeket kell kitölteni (Vezérlőpult)!');
        return;
      }
    }

    // 1b. Páciens új foglalásánál a saját profilnak (telefon, TAJ szám) ki kell legyen töltve
    if (!this.isStaffRole && !this.isEditMode && !this.isOwnProfileComplete) {
      if (await this.confirmService.ask('A foglaláshoz előbb töltsd ki a telefonszámodat és TAJ számodat a profilodban! Szeretnéd módosítani?')) {
        this.closeModal();
        this.router.navigate(['/profile']);
      }
      return;
    }

    // 2. Nem rendel-e az orvos aznap
    if (this.isDoctorOnLeave(this.selectedDoctorId, this.selectedDate)) {
      this.toast.error('A kiválasztott orvos ezen a napon nem rendel, nem foglalható rá időpont!');
      return;
    }

    // 2b. Kínálja-e egyáltalán a kiválasztott orvos ezt a szolgáltatást
    if (!this.servicesForSelectedDoctor.some(s => String(s.id) === String(this.selectedServiceId))) {
      this.toast.error('A kiválasztott orvos nem kínálja ezt a szolgáltatást!');
      return;
    }

    // 2c. Legfeljebb 1 évvel előre lehet foglalni
    if (this.selectedDate > this.maxBookingDateStr) {
      this.toast.error('Legfeljebb 1 évvel előre lehet időpontot foglalni!');
      return;
    }

    this.errorMessage = '';
    const startDateTime = new Date(`${this.selectedDate}T${this.selectedTime}:00`);

    // 2d. Múltbeli időpontra nem lehet foglalni
    if (startDateTime < new Date()) {
      this.toast.error('Múltbeli időpontra nem lehet foglalni!');
      return;
    }

    const selectedService = this.services.find(s => String(s.id) === String(this.selectedServiceId));
    // A backend mindig camelCase-ben adja vissza (durationMinutes) - a snake_case sosem fordulhat elő
    const durationMinutes = selectedService?.durationMinutes || 30;

    const endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60000);

    const hasOverlap = this.checkOverlap(
      startDateTime,
      endDateTime,
      this.selectedDoctorId,
      this.isEditMode ? this.selectedAppointmentId : null
    );

    // 3. Ütközés (ráfoglalás) ellenőrzése
    if (hasOverlap) {
      this.toast.error(`A kiválasztott orvos ebben az időpontban már foglalt (vagy a vizsgálat ${durationMinutes} perce belelóg egy másik foglalásba)!`);
      return;
    }

    const payload: any = {
      startTime: startDateTime.toISOString(),
      endTime: endDateTime.toISOString(),
      doctorId: this.selectedDoctorId,
      serviceId: this.selectedServiceId
    };

    if (!this.isEditMode) {
      payload.patientId = this.isStaffRole ? this.selectedPatientId : this.loggedInUserId;
    }

    if (this.isEditMode && this.selectedAppointmentId) {
      this.http.patch(`http://localhost:3000/appointments/${this.selectedAppointmentId}`, payload).subscribe({
        next: () => {
          this.closeModal();
          this.fetchAppointments();
          // Patient módosítása staff jóváhagyására vár, nem lép azonnal érvénybe - erről tájékoztatjuk
          if (!this.isStaffRole) {
            this.toast.info('Módosítási kérésed rögzítve! Egy asszisztensnek jóvá kell hagynia, addig az eredeti időpontod marad érvényben.');
          }
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Nem sikerült módosítani az időpontot.';
          this.toast.error(this.errorMessage);
          this.cdr.detectChanges();
        }
      });
    } else {
      this.http.post('http://localhost:3000/appointments', payload).subscribe({
        next: () => {
          this.closeModal();
          this.fetchAppointments();
          this.toast.success(selectedPatient && this.isStaffRole
            ? `Időpont rögzítve ${selectedPatient.lastName} ${selectedPatient.firstName} részére. A pácienst értesítettük.`
            : 'Sikeres foglalás!');
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Nem sikerült elmenteni az időpontot.';
          this.toast.error(this.errorMessage);
          this.cdr.detectChanges();
        }
      });
    }
  }

  async deleteAppointment() {
    if (!this.selectedAppointmentId) return;

    // Lemondás: a backend nem törli fizikailag az időpontot, hanem "lemondott" státuszra állítja
    if (await this.confirmService.ask('Biztosan le szeretnéd mondani ezt az időpontot? A lemondás nem vonható vissza.')) {
      this.http.delete(`http://localhost:3000/appointments/${this.selectedAppointmentId}`).subscribe({
        next: () => {
          this.closeModal();
          this.fetchAppointments();
          this.toast.success('Az időpont lemondva.');
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Hiba történt a lemondás során.';
          this.toast.error(this.errorMessage);
          this.cdr.detectChanges();
        }
      });
    }
  }

  // --- JÓVÁHAGYÁSRA VÁRÓ MÓDOSÍTÁSOK KEZELÉSE (staff) ---

  get pendingChangeRequests(): any[] {
    const requests = this.appointments.filter(apt => apt.pendingStartTime);
    // Mindenki csak a kezelt orvos(ok) időpontjainak módosítási kéréseit lássa/bírálja el
    return requests.filter(apt => this.canManageDoctor(apt.doctorId));
  }

  approveChange(id: number) {
    this.http.post(`http://localhost:3000/appointments/${id}/approve`, {}).subscribe({
      next: () => {
        this.fetchAppointments();
        this.toast.success('A módosítás jóváhagyva!');
      },
      error: (err) => this.toast.error(err?.error?.message || 'Nem sikerült jóváhagyni a módosítást.')
    });
  }

  async rejectChange(id: number) {
    if (!(await this.confirmService.ask('Biztosan elutasítod ezt a módosítási kérést? Az eredeti időpont marad érvényben.'))) return;

    this.http.post(`http://localhost:3000/appointments/${id}/reject`, {}).subscribe({
      next: () => {
        this.fetchAppointments();
        this.toast.success('A módosítás elutasítva, az eredeti időpont maradt érvényben.');
      },
      error: (err) => this.toast.error(err?.error?.message || 'Nem sikerült elutasítani a módosítást.')
    });
  }
}
