import { Component, OnInit, OnDestroy, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule], // Fontos a RouterModule!
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss' // (Vagy .css)
})
export class NavbarComponent implements OnInit, OnDestroy {
  currentUserRole = '';
  isLoggedIn = false;

  // ÉRTESÍTÉSEK (harang ikon)
  notifications: any[] = [];
  unreadCount = 0;
  isNotificationsOpen = false;
  private pollHandle: ReturnType<typeof setInterval> | null = null;

  // MOBIL MENÜ (hamburger): 768px alatt a menüpontok egy lenyíló panelben vannak
  isMenuOpen = false;
  private routerSub: Subscription | null = null;

  constructor(private router: Router, private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    // Oldalváltáskor (menüpontra kattintás után) a mobil menü magától bezáródik
    this.routerSub = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.isMenuOpen = false;
        this.cdr.detectChanges();
      });

    this.decodeUserFromToken();
    if (this.isLoggedIn) {
      this.fetchUnreadCount();
      // 30 másodpercenként frissítjük az olvasatlan értesítések számát, hogy ne kelljen újratölteni az oldalt
      this.pollHandle = setInterval(() => this.fetchUnreadCount(), 30000);
    }
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
    }
  }

  decodeUserFromToken() {
    const token = sessionStorage.getItem('token');
    this.isLoggedIn = !!token;
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        this.currentUserRole = (payload.role || payload.user_role || '').toLowerCase();
      } catch (e) {
        console.error('Token dekódolási hiba a menüben', e);
      }
    }
  }

  // A JWT-t az authInterceptor csatolja automatikusan minden kéréshez, itt nem kell kézzel megadni
  fetchUnreadCount() {
    this.http.get<{ count: number }>('http://localhost:3000/notifications/unread-count')
      .subscribe({
        next: (res) => {
          this.unreadCount = res.count;
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  fetchNotifications() {
    this.http.get<any[]>('http://localhost:3000/notifications')
      .subscribe({
        next: (data) => {
          this.notifications = data;
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  toggleMenu(event: Event) {
    // Ne kapja el a lenti document-click listener, ami azonnal be is zárná
    event.stopPropagation();
    this.isMenuOpen = !this.isMenuOpen;
    this.isNotificationsOpen = false;
  }

  // A menüben linkre/gombra kattintva zárjuk a menüt (akkor is, ha az épp aktuális oldalra mutat,
  // amikor nincs útvonalváltás); a panel üres részére kattintva viszont nyitva marad.
  onMenuClick(event: Event) {
    event.stopPropagation();
    if ((event.target as HTMLElement).closest('a, button')) {
      this.isMenuOpen = false;
    }
  }

  toggleNotifications() {
    this.isMenuOpen = false;
    this.isNotificationsOpen = !this.isNotificationsOpen;
    if (this.isNotificationsOpen) {
      this.fetchNotifications();
    }
  }

  // A dropdown belsejére kattintva ne záruljon be (lásd a document-click listenert lent)
  stopClosing(event: Event) {
    event.stopPropagation();
  }

  // Bárhova máshova kattintva zárja be a dropdown-t és a mobil menüt
  @HostListener('document:click')
  closeDropdown() {
    this.isNotificationsOpen = false;
    this.isMenuOpen = false;
  }

  // Ha mobilról asztali szélességre nő az ablak, ne maradjon "nyitva" a rejtett menü állapota
  @HostListener('window:resize')
  onResize() {
    if (window.innerWidth > 768 && this.isMenuOpen) {
      this.isMenuOpen = false;
    }
  }

  markRead(notification: any) {
    if (notification.isRead) return;
    this.http.patch(`http://localhost:3000/notifications/${notification.id}/read`, {})
      .subscribe({
        next: () => {
          notification.isRead = true;
          this.fetchUnreadCount();
        },
        error: () => {}
      });
  }

  markAllRead() {
    this.http.post('http://localhost:3000/notifications/read-all', {})
      .subscribe({
        next: () => {
          this.notifications.forEach((n) => (n.isRead = true));
          this.unreadCount = 0;
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  logout() {
    sessionStorage.removeItem('token');
    // A navbar egyetlen, az útvonalváltások között is élő komponens, ezért ezeket az állapotokat
    // itt is frissíteni kell - különben a "Kijelentkezés" gomb és a csak bejelentkezve látszó
    // menüpontok (Vezérlőpult, Időpontok stb.) tévesen tovább látszódnának egy oldalújratöltésig.
    this.isLoggedIn = false;
    this.currentUserRole = '';
    this.notifications = [];
    this.unreadCount = 0;
    this.isNotificationsOpen = false;
    this.isMenuOpen = false;
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
    this.cdr.detectChanges();

    // Kijelentkezés után a főoldalra (publikus "Bemutatkozás" oldal) dobjuk vissza, ne a
    // bejelentkező oldalra - előbbi bárkinek elérhető, utóbbi azt sugallná, mintha ott kellene
    // folytatnia, holott csak megnézgetheti a nyilvános tartalmat is.
    this.router.navigate(['/about']);
  }
}
