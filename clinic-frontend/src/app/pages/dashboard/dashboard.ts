import { Component, OnInit, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class DashboardComponent implements OnInit {
  // Eredeti változó, ezt használja a HTML
  users: any[] = [];

  // ÚJ VÁLTOZÓK A KERESŐHÖZ:
  allUsers: any[] = []; // Itt tároljuk az összes letöltött usert
  searchTerm: string = ''; // Ide van kötve a keresőmező

  isModalOpen = false;
  selectedUser: any = null;

  // JELSZÓ-VISSZAÁLLÍTÁS (csak ADMIN, a szerkesztett felhasználó jelenlegi jelszavának ismerete nélkül)
  isPasswordResetModalOpen = false;
  passwordResetError = '';
  passwordResetForm = { newPassword: '', confirmPassword: '' };

  // ÚJ FELHASZNÁLÓ LÉTREHOZÁSA
  isCreateModalOpen = false;
  newUser: any = this.getEmptyNewUser();
  highlightedUserId: number | null = null; // Ideiglenesen kiemeli az imént létrehozott/frissített usert

  // A user_role mező csak ADMIN-nak legyen elérhető/szerkeszthető a vezérlőpulton
  currentUserRole = '';
  loggedInUserId: string | null = null;
  assignedDoctorIds: string[] = []; // Csak assistant-nál értelmezett: a hozzá rendelt orvosok ID-jai (egy assistant több orvosnak is segíthet)
  get isAdmin(): boolean {
    return this.currentUserRole === 'admin';
  }
  // Egy doctor csak saját magának jelölhet ki szabadnapot / rendelhet hozzá szolgáltatást,
  // és más orvos hozzárendelését sem láthatja
  get isDoctorRole(): boolean {
    return this.currentUserRole === 'doctor';
  }
  // Egy assistant csak a hozzá rendelt orvos(ok)nak jelölhet ki szabadnapot / rendelhet hozzá
  // szolgáltatást, és más orvos hozzárendelését sem láthatja - ugyanaz a korlátozás, mint a
  // doctornál, csak áttételesen, és mostantól akár több orvosra vetítve is.
  get isAssistantRole(): boolean {
    return this.currentUserRole === 'assistant';
  }

  // Azok az orvosok, akiknek az adott felhasználó (doctor: csak saját maga; assistant: a hozzá
  // rendelt orvosok; admin: mindenki) szabadnapot vagy szolgáltatás-hozzárendelést kezelhet.
  get manageableDoctors(): any[] {
    if (this.isDoctorRole) {
      return this.doctors.filter(d => String(d.id) === String(this.loggedInUserId));
    }
    if (this.isAssistantRole) {
      return this.doctors.filter(d => this.assignedDoctorIds.includes(String(d.id)));
    }
    return this.doctors;
  }

  @ViewChild('scrollContainer') scrollContainer?: ElementRef<HTMLDivElement>;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private toast: ToastService,
    private confirmService: ConfirmService,
  ) {}

  // SZOLGÁLTATÁSOK KEZELÉSE
  services: any[] = [];
  isServiceModalOpen = false;
  newService: any = this.getEmptyNewService();
  serviceSearchTerm: string = '';

  // A táblázat ezt listázza: megnevezés alapján szűrve, de a legördülők (pl. orvos-szolgáltatás
  // hozzárendelés) mindig a teljes `services` listát használják, azt a keresés nem szűkíti.
  get filteredServices(): any[] {
    const term = this.serviceSearchTerm.toLowerCase().trim();
    if (!term) {
      return this.services;
    }
    return this.services.filter(s => (s.name || '').toLowerCase().includes(term));
  }

  // ORVOSOK LISTÁJA (a szabadnapok és szolgáltatás-hozzárendelések legördülőihez kell)
  doctors: any[] = [];

  // ORVOS SZABADNAPOK KEZELÉSE
  leaveDays: any[] = [];
  newLeaveDoctorId = '';
  newLeaveDate = '';
  leaveDaySearchTerm = '';

  // ORVOS-SZOLGÁLTATÁS HOZZÁRENDELÉSEK KEZELÉSE
  doctorServiceMappings: any[] = [];
  newMappingDoctorId = '';
  newMappingServiceId = '';
  mappingSearchTerm = '';

  // ORVOS ASSZISZTENSÉNEK BEÁLLÍTÁSA (csak admin és doctor teheti meg)
  doctorAssistantMappings: any[] = [];
  newAssignmentDoctorId = '';
  newAssignmentAssistantId = '';
  assistantSearchTerm = '';

  // STATISZTIKA
  stats: any = null;

  // MŰVELETI NAPLÓ (csak admin)
  auditLogs: any[] = [];
  private readonly auditActionLabels: Record<string, string> = {
    APPOINTMENT_CREATED: 'Időpont foglalása',
    APPOINTMENT_UPDATED: 'Időpont módosítása',
    APPOINTMENT_CHANGE_REQUESTED: 'Módosítási kérés',
    APPOINTMENT_CHANGE_APPROVED: 'Módosítás jóváhagyása',
    APPOINTMENT_CHANGE_REJECTED: 'Módosítás elutasítása',
    APPOINTMENT_CANCELLED: 'Időpont lemondása',
    USER_CREATED: 'Felhasználó létrehozása',
    USER_UPDATED: 'Felhasználó módosítása',
    USER_DELETED: 'Felhasználó törlése',
    USER_PASSWORD_RESET: 'Jelszó visszaállítása',
  };

  ngOnInit() {
    this.decodeUserFromToken();
    this.fetchUsers();
    this.fetchServices();
    this.fetchDoctors();
    this.fetchLeaveDays();
    this.fetchDoctorServiceMappings();
    this.fetchDoctorAssistantMappings();
    this.fetchStats();
    if (this.isAdmin) {
      this.fetchAuditLogs();
    }
  }

  fetchAuditLogs() {
    this.http.get<any[]>('http://localhost:3000/audit-logs?limit=100').subscribe({
      next: (data) => {
        this.auditLogs = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a műveleti napló betöltésekor:', err)
    });
  }

  auditActionLabel(action: string): string {
    return this.auditActionLabels[action] || action;
  }

  // Rövid, olvasható összefoglaló a napló "details" mezőjéből (módosított mezők, időpont)
  auditDetails(log: any): string {
    const d = log.details || {};
    const parts: string[] = [];
    if (d.changedFields?.length) {
      parts.push('Mezők: ' + d.changedFields.join(', '));
    }
    if (d.startTime) {
      parts.push('Időpont: ' + new Date(d.startTime).toLocaleString('hu-HU', { dateStyle: 'short', timeStyle: 'short' }));
    }
    if (d.role) {
      parts.push('Szerepkör: ' + d.role);
    }
    return parts.join(' · ') || '–';
  }

  fetchStats() {
    this.http.get<any>('http://localhost:3000/stats/overview').subscribe({
      next: (data) => {
        this.stats = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a statisztika betöltésekor:', err)
    });
  }

  // A napi/szolgáltatásonkénti/orvosonkénti oszlopdiagramoknál a legmagasabb érték adja a 100%-os skálát
  get maxDailyCount(): number {
    return Math.max(1, ...(this.stats?.dailyCounts || []).map((d: any) => d.count));
  }

  get maxServiceCount(): number {
    return Math.max(1, ...(this.stats?.byService || []).map((s: any) => s.count));
  }

  get maxDoctorCount(): number {
    return Math.max(1, ...(this.stats?.byDoctor || []).map((d: any) => d.count));
  }

  // A dátumot rövid "hó. nap." formában jelenítjük meg a napi oszlopdiagram alatt
  formatShortDate(dateStr: string): string {
    const d = new Date(`${dateStr}T00:00:00`);
    return d.toLocaleDateString('hu-HU', { month: 'numeric', day: 'numeric' });
  }

  decodeUserFromToken() {
    const token = sessionStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        this.currentUserRole = (payload.role || payload.user_role || '').toLowerCase();
        this.loggedInUserId = payload.sub || payload.id;
        this.assignedDoctorIds = Array.isArray(payload.assignedDoctorIds)
          ? payload.assignedDoctorIds.map((id: number) => String(id))
          : [];
      } catch (e) {
        console.error('Token dekódolási hiba', e);
      }
    }

    // Doctor csak saját magának jelölhet ki szabadnapot / rendelhet hozzá szolgáltatást, ezért neki
    // ez mindig előre a saját ID-jára rögzített. Assistant esetén - mivel akár több orvosnak is
    // segíthet - csak akkor tölthető ki automatikusan, ha pontosan egy orvoshoz van rendelve;
    // több orvos esetén aktívan ki kell választania, melyikük szabadnapját/hozzárendelését kezeli.
    if (this.isDoctorRole && this.loggedInUserId) {
      this.newLeaveDoctorId = this.loggedInUserId;
      this.newMappingDoctorId = this.loggedInUserId;
      this.newAssignmentDoctorId = this.loggedInUserId;
    } else if (this.isAssistantRole && this.assignedDoctorIds.length === 1) {
      this.newLeaveDoctorId = this.assignedDoctorIds[0];
      this.newMappingDoctorId = this.assignedDoctorIds[0];
    }
  }

  // A focusOnNewest=true esetén a lista frissülése után automatikusan
  // a legutóbb létrehozott userre görget és kiemeli, hogy biztosan látszódjon.
  fetchUsers(focusOnNewest: boolean = false) {
    this.http.get<any>('http://localhost:3000/users').subscribe({
      next: (data) => {
        // Először a "fő" változóba mentjük az adatokat
        if (Array.isArray(data)) {
          this.allUsers = data;
        } else if (data && Array.isArray(data.users)) {
          this.allUsers = data.users;
        } else if (data && Array.isArray(data.data)) {
          this.allUsers = data.data;
        }

        // 1. SORBARENDEZÉS ID ALAPJÁN (Növekvő: a.id - b.id)
        this.allUsers.sort((a, b) => a.id - b.id);

        // 2. KERESŐ/SZŰRŐ LEFUTTATÁSA (Ez tölti fel a "users" változót)
        this.filterUsers();

        this.cdr.detectChanges();

        if (focusOnNewest && this.allUsers.length) {
          const newestUser = this.allUsers[this.allUsers.length - 1];
          this.highlightedUserId = newestUser.id;

          // A táblázat aljára görgetünk, hogy a legújabb (legmagasabb ID-jú) user látszódjon,
          // hiszen a görgethető konténer csak ~5 sort mutat egyszerre.
          setTimeout(() => {
            if (this.scrollContainer) {
              const el = this.scrollContainer.nativeElement;
              el.scrollTop = el.scrollHeight;
            }
          });

          setTimeout(() => {
            this.highlightedUserId = null;
            this.cdr.detectChanges();
          }, 3000);
        }
      },
      error: (err) => console.error('Hiba a userek betöltésekor', err)
    });
  }

  // ÚJ FÜGGVÉNY: Ezt hívja meg a keresőmező, ha gépelsz bele
  filterUsers() {
    const term = this.searchTerm.toLowerCase().trim();

    // Ha üres a kereső, mindenkit mutatunk
    if (!term) {
      this.users = [...this.allUsers];
      return;
    }

    // Ha van benne szöveg, szűrünk név, email, username, szerepkör, TAJ szám és telefonszám alapján is
    this.users = this.allUsers.filter(user => {
      const fullName = `${user.lastName} ${user.firstName}`.toLowerCase();
      return fullName.includes(term) ||
             (user.email && user.email.toLowerCase().includes(term)) ||
             (user.username && user.username.toLowerCase().includes(term)) ||
             (user.role && user.role.toLowerCase().includes(term)) ||
             (user.tajNumber && user.tajNumber.toLowerCase().includes(term)) ||
             (user.phone && user.phone.toLowerCase().includes(term));
    });
  }

  // Admin bárkit szerkeszthet; orvos/asszisztens csak pácienst (a backend ugyanezt kényszeríti ki)
  canEditUser(user: any): boolean {
    return this.isAdmin || String(user?.role).toUpperCase() === 'PATIENT';
  }

  // Saját fiókját az admin sem tilthatja le (és a szerepkörét sem állíthatja át)
  get isEditingSelf(): boolean {
    return String(this.selectedUser?.id) === String(this.loggedInUserId);
  }

  openUserModal(user: any) {
    if (!this.canEditUser(user)) {
      this.toast.info('Munkatársak adatait csak adminisztrátor módosíthatja.');
      return;
    }
    // Készítünk egy másolatot.
    this.selectedUser = { ...user };

    // Ha a backend nem küldené ezeket, inicializáljuk őket, hogy a form ne omoljon össze
    if (this.selectedUser.isBlocked === undefined) {
      this.selectedUser.isBlocked = false;
    }

    this.isModalOpen = true;
  }

  toggleBlockStatus() {
    this.selectedUser.isBlocked = !this.selectedUser.isBlocked;
  }

  saveUser() {
    if (!this.selectedUser) return;

    // Ügyeljünk rá, hogy a backend végpontod (PATCH) pontosan milyen kulcsokat vár!
    // Ha camelCase-t küld ki (firstName), valószínűleg a fogadásnál is azt várja.
    const payload: any = {
      username: this.selectedUser.username,
      email: this.selectedUser.email,
      firstName: this.selectedUser.firstName,
      lastName: this.selectedUser.lastName,
      phone: this.selectedUser.phone || null,
      tajNumber: this.selectedUser.tajNumber || null,
      isBlocked: this.selectedUser.isBlocked,
    };
    // Szerepkört és rendelési időt csak admin módosíthat
    if (this.isAdmin) {
      payload.role = this.selectedUser.role;
      payload.workStartTime = this.selectedUser.workStartTime || null;
      payload.workEndTime = this.selectedUser.workEndTime || null;
    }

    this.http.patch(`http://localhost:3000/users/${this.selectedUser.id}`, payload).subscribe({
      next: () => {
        this.closeModal();
        this.fetchUsers();
        this.toast.success('Felhasználó adatai sikeresen frissítve!');
      },
      error: (err) => {
        console.error('Hiba a módosításnál:', err);
        this.toast.error(err?.error?.message || 'Hiba történt a mentés során.');
      }
    });
  }

  closeModal() {
    this.isModalOpen = false;
    this.selectedUser = null;
    this.isPasswordResetModalOpen = false;
  }

  // --- JELSZÓ-VISSZAÁLLÍTÁS (admin) ---

  openPasswordResetModal() {
    this.passwordResetForm = { newPassword: '', confirmPassword: '' };
    this.passwordResetError = '';
    this.isPasswordResetModalOpen = true;
  }

  closePasswordResetModal() {
    this.isPasswordResetModalOpen = false;
  }

  submitPasswordReset() {
    if (!this.selectedUser) return;
    this.passwordResetError = '';

    if (!this.passwordResetForm.newPassword || !this.passwordResetForm.confirmPassword) {
      this.passwordResetError = 'Kérjük, tölts ki minden mezőt!';
      return;
    }

    if (this.passwordResetForm.newPassword.length < 8) {
      this.passwordResetError = 'Az új jelszónak legalább 8 karakter hosszúnak kell lennie!';
      return;
    }

    if (this.passwordResetForm.newPassword !== this.passwordResetForm.confirmPassword) {
      this.passwordResetError = 'A két új jelszó nem egyezik!';
      return;
    }

    this.http.patch(`http://localhost:3000/users/${this.selectedUser.id}/password`, {
      newPassword: this.passwordResetForm.newPassword
    }).subscribe({
      next: () => {
        this.closePasswordResetModal();
        this.toast.success('A felhasználó jelszava sikeresen módosítva!');
      },
      error: (err) => {
        this.passwordResetError = err?.error?.message || 'Nem sikerült módosítani a jelszót.';
        this.cdr.detectChanges();
      }
    });
  }

  getEmptyNewUser() {
    return {
      username: '',
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      phone: '',
      tajNumber: '',
      role: 'patient', // Alapértelmezetten patient
    };
  }

  openCreateUserModal() {
    this.newUser = this.getEmptyNewUser();
    this.isCreateModalOpen = true;
  }

  closeCreateModal() {
    this.isCreateModalOpen = false;
  }

  createUser() {
    if (!this.newUser.username || !this.newUser.email || !this.newUser.password) {
      this.toast.error('Kérjük, tölts ki minden kötelező mezőt (felhasználónév, e-mail, jelszó)!');
      return;
    }

    this.http.post('http://localhost:3000/users', this.newUser).subscribe({
      next: () => {
        this.closeCreateModal();
        this.searchTerm = ''; // Hogy egy aktív szűrés ne rejtse el az új usert
        this.fetchUsers(true); // Automatikus frissítés + rágörgetés az új userre
      },
      error: (err) => {
        console.error('Hiba a felhasználó létrehozásakor:', err);
        this.toast.error(err?.error?.message || 'Hiba történt a felhasználó létrehozása során.');
      }
    });
  }

  // --- SZOLGÁLTATÁSOK KEZELÉSE ---

  fetchServices() {
    this.http.get<any[]>('http://localhost:3000/services').subscribe({
      next: (data) => {
        this.services = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a szolgáltatások betöltésekor:', err)
    });
  }

  getEmptyNewService() {
    return {
      name: '',
      durationMinutes: 30,
      price: 0
    };
  }

  openCreateServiceModal() {
    this.newService = this.getEmptyNewService();
    this.isServiceModalOpen = true;
  }

  closeServiceModal() {
    this.isServiceModalOpen = false;
  }

  createService() {
    if (!this.newService.name || !this.newService.durationMinutes || this.newService.price === null || this.newService.price === undefined || this.newService.price === '') {
      this.toast.error('Kérjük, tölts ki minden mezőt (megnevezés, időtartam, ár)!');
      return;
    }

    this.http.post('http://localhost:3000/services', this.newService).subscribe({
      next: () => {
        this.closeServiceModal();
        this.fetchServices();
      },
      error: (err) => {
        console.error('Hiba a szolgáltatás létrehozásakor:', err);
        this.toast.error('Hiba történt a szolgáltatás létrehozása során.');
      }
    });
  }

  fetchDoctors() {
    this.http.get<any[]>('http://localhost:3000/users?role=doctor').subscribe({
      next: (data) => {
        this.doctors = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba az orvosok betöltésekor:', err)
    });
  }

  // --- ORVOS SZABADNAPOK KEZELÉSE ---

  fetchLeaveDays() {
    this.http.get<any[]>('http://localhost:3000/doctor-leave').subscribe({
      next: (data) => {
        this.leaveDays = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba a szabadnapok betöltésekor:', err)
    });
  }

  addLeaveDay() {
    if (!this.newLeaveDoctorId || !this.newLeaveDate) {
      this.toast.error('Válassz orvost és dátumot a szabadnap felvételéhez!');
      return;
    }

    const payload = { doctorId: this.newLeaveDoctorId, date: this.newLeaveDate };
    this.http.post('http://localhost:3000/doctor-leave', payload).subscribe({
      next: () => {
        this.newLeaveDate = '';
        this.fetchLeaveDays();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Nem sikerült felvenni a szabadnapot.');
      }
    });
  }

  async removeLeaveDay(id: number) {
    if (!(await this.confirmService.ask('Biztosan törlöd ezt a szabadnapot?'))) return;

    this.http.delete(`http://localhost:3000/doctor-leave/${id}`).subscribe({
      next: () => this.fetchLeaveDays(),
      error: (err) => this.toast.error('Nem sikerült törölni a szabadnapot.')
    });
  }

  // --- ORVOS-SZOLGÁLTATÁS HOZZÁRENDELÉSEK KEZELÉSE ---

  fetchDoctorServiceMappings() {
    this.http.get<any[]>('http://localhost:3000/doctor-services').subscribe({
      next: (data) => {
        this.doctorServiceMappings = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba az orvos-szolgáltatás hozzárendelések betöltésekor:', err)
    });
  }

  // Doctor csak a saját szabadnapjait lássa, assistant csak a hozzá rendelt orvosét,
  // más orvosét egyikük se; admin mindenkiét látja. Emellett a keresőmező orvos neve
  // és dátum alapján tovább szűkíti a listát.
  get visibleLeaveDays(): any[] {
    let list = this.leaveDays;
    if (this.isDoctorRole) {
      list = list.filter(l => String(l.doctorId) === String(this.loggedInUserId));
    } else if (this.isAssistantRole) {
      list = list.filter(l => this.assignedDoctorIds.includes(String(l.doctorId)));
    }

    const term = this.leaveDaySearchTerm.toLowerCase().trim();
    if (!term) return list;
    return list.filter(l => {
      const doctorName = `${l.doctor?.lastName} ${l.doctor?.firstName}`.toLowerCase();
      return doctorName.includes(term) || (l.date || '').includes(term);
    });
  }

  // Doctor csak a saját hozzárendeléseit lássa, assistant csak a hozzá rendelt orvosét,
  // más orvosét egyikük se; admin mindenkiét látja. Emellett a keresőmező orvos neve
  // és szolgáltatás neve alapján tovább szűkíti a listát.
  get visibleDoctorServiceMappings(): any[] {
    let list = this.doctorServiceMappings;
    if (this.isDoctorRole) {
      list = list.filter(m => String(m.doctorId) === String(this.loggedInUserId));
    } else if (this.isAssistantRole) {
      list = list.filter(m => this.assignedDoctorIds.includes(String(m.doctorId)));
    }

    const term = this.mappingSearchTerm.toLowerCase().trim();
    if (!term) return list;
    return list.filter(m => {
      const doctorName = `${m.doctor?.lastName} ${m.doctor?.firstName}`.toLowerCase();
      const serviceName = (m.service?.name || '').toLowerCase();
      return doctorName.includes(term) || serviceName.includes(term);
    });
  }

  addDoctorServiceMapping() {
    if (!this.newMappingDoctorId || !this.newMappingServiceId) {
      this.toast.error('Válassz orvost és szolgáltatást a hozzárendeléshez!');
      return;
    }

    const payload = { doctorId: this.newMappingDoctorId, serviceId: this.newMappingServiceId };
    this.http.post('http://localhost:3000/doctor-services', payload).subscribe({
      next: () => {
        this.newMappingServiceId = '';
        this.fetchDoctorServiceMappings();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Nem sikerült felvenni a hozzárendelést.');
      }
    });
  }

  async removeDoctorServiceMapping(id: number) {
    if (!(await this.confirmService.ask('Biztosan törlöd ezt a hozzárendelést?'))) return;

    this.http.delete(`http://localhost:3000/doctor-services/${id}`).subscribe({
      next: () => this.fetchDoctorServiceMappings(),
      error: (err) => this.toast.error('Nem sikerült törölni a hozzárendelést.')
    });
  }

  // --- ORVOS ASSZISZTENSÉNEK BEÁLLÍTÁSA (csak admin és doctor teheti meg, assistant nem) ---
  // Sok-a-sokhoz kapcsolat: egy orvoshoz több asszisztens is tartozhat, és egy asszisztens is
  // segíthet több orvosnak - ezt a /doctor-assistants végpont kezeli, nem a felhasználó rekordja.

  fetchDoctorAssistantMappings() {
    this.http.get<any[]>('http://localhost:3000/doctor-assistants').subscribe({
      next: (data) => {
        this.doctorAssistantMappings = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Hiba az orvos-asszisztens hozzárendelések betöltésekor:', err)
    });
  }

  // A legördülőben felkínált asszisztensek köre: bárki felkínálható, akit a kiválasztott orvoshoz
  // még nem rendeltek hozzá (egy asszisztens egy adott orvoshoz csak egyszer rendelhető, de más
  // orvosokhoz már hozzá lehet rendelve - ez nem akadály, hiszen egy asszisztens több orvosnak is segíthet).
  get assignableAssistants(): any[] {
    const assistants = this.allUsers.filter(u => (u.role || '').toLowerCase() === 'assistant');
    if (!this.newAssignmentDoctorId) {
      return assistants;
    }
    return assistants.filter(a => !this.doctorAssistantMappings.some(
      m => String(m.assistantId) === String(a.id) && String(m.doctorId) === String(this.newAssignmentDoctorId)
    ));
  }

  // A jelenlegi hozzárendelések listája: doctor csak a saját asszisztenseit látja, admin mindenkiét.
  // Emellett a keresőmező asszisztens és orvos neve alapján tovább szűkíti a listát.
  get visibleAssistantAssignments(): any[] {
    let list = this.isDoctorRole
      ? this.doctorAssistantMappings.filter(m => String(m.doctorId) === String(this.loggedInUserId))
      : this.doctorAssistantMappings;

    const term = this.assistantSearchTerm.toLowerCase().trim();
    if (!term) return list;
    return list.filter(m => {
      const assistantName = `${m.assistant?.lastName} ${m.assistant?.firstName}`.toLowerCase();
      const doctorName = `${m.doctor?.lastName} ${m.doctor?.firstName}`.toLowerCase();
      return assistantName.includes(term) || doctorName.includes(term);
    });
  }

  assignAssistant() {
    if (!this.newAssignmentDoctorId || !this.newAssignmentAssistantId) {
      this.toast.error('Válassz orvost és asszisztenst a hozzárendeléshez!');
      return;
    }

    const payload = { doctorId: this.newAssignmentDoctorId, assistantId: this.newAssignmentAssistantId };
    this.http.post('http://localhost:3000/doctor-assistants', payload).subscribe({
      next: () => {
        this.newAssignmentAssistantId = '';
        this.fetchDoctorAssistantMappings();
        this.toast.success('Asszisztens sikeresen hozzárendelve!');
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Nem sikerült hozzárendelni az asszisztenst.');
      }
    });
  }

  async unassignAssistant(mapping: any) {
    const message = `Biztosan leválasztod ${mapping.assistant?.lastName} ${mapping.assistant?.firstName} asszisztenst Dr. ${mapping.doctor?.lastName} ${mapping.doctor?.firstName}-ról?`;
    if (!(await this.confirmService.ask(message))) return;

    this.http.delete(`http://localhost:3000/doctor-assistants/${mapping.id}`).subscribe({
      next: () => this.fetchDoctorAssistantMappings(),
      error: (err) => this.toast.error(err?.error?.message || 'Nem sikerült leválasztani az asszisztenst.')
    });
  }
}
