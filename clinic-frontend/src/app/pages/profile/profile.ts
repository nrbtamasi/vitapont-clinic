import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ToastService } from '../../services/toast.service';

const MIN_PASSWORD_LENGTH = 8;

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.scss'
})
export class ProfileComponent implements OnInit {
  profile: any = null;
  errorMessage = '';

  // JELSZÓ MÓDOSÍTÁSA MODAL
  isPasswordModalOpen = false;
  passwordError = '';
  passwordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private toast: ToastService,
    private location: Location,
  ) {}

  ngOnInit() {
    this.fetchProfile();
  }

  fetchProfile() {
    // A JWT-t az authInterceptor csatolja automatikusan minden kéréshez, itt nem kell kézzel megadni
    this.http.get<any>('http://localhost:3000/users/me').subscribe({
      next: (data) => {
        this.profile = data;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Hiba a profil betöltésekor:', err);
        this.errorMessage = 'Nem sikerült betölteni a profilt.';
        this.cdr.detectChanges();
      }
    });
  }

  saveProfile() {
    if (!this.profile) return;

    this.errorMessage = '';

    if (!this.profile.username || !this.profile.email || !this.profile.firstName || !this.profile.lastName) {
      this.errorMessage = 'Kérjük, tölts ki minden kötelező mezőt!';
      return;
    }

    // A role és isBlocked mezőt szándékosan nem küldjük innen, azokat a felhasználó saját maga nem módosíthatja
    const payload = {
      username: this.profile.username,
      email: this.profile.email,
      firstName: this.profile.firstName,
      lastName: this.profile.lastName,
      phone: this.profile.phone,
      tajNumber: this.profile.tajNumber
    };

    this.http.patch('http://localhost:3000/users/me', payload).subscribe({
      next: () => {
        // A toast a navigáció után, az előző oldalon is látszik, mivel az app gyökerében,
        // az útvonalváltásoktól függetlenül jelenik meg.
        this.toast.success('Adataid sikeresen frissültek!');
        this.location.back();
      },
      error: (err) => {
        console.error('Hiba a profil mentésekor:', err);
        this.errorMessage = err?.error?.message || 'Hiba történt a mentés során. Előfordulhat, hogy ez az e-mail cím vagy felhasználónév már foglalt.';
        this.cdr.detectChanges();
      }
    });
  }

  // --- JELSZÓ MÓDOSÍTÁSA ---

  openPasswordModal() {
    this.passwordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
    this.passwordError = '';
    this.isPasswordModalOpen = true;
  }

  closePasswordModal() {
    this.isPasswordModalOpen = false;
  }

  changePassword() {
    this.passwordError = '';

    if (!this.passwordForm.currentPassword || !this.passwordForm.newPassword || !this.passwordForm.confirmPassword) {
      this.passwordError = 'Kérjük, tölts ki minden mezőt!';
      return;
    }

    if (this.passwordForm.newPassword.length < MIN_PASSWORD_LENGTH) {
      this.passwordError = `Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie!`;
      return;
    }

    if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
      this.passwordError = 'A két új jelszó nem egyezik!';
      return;
    }

    this.http.patch('http://localhost:3000/users/me/password', {
      currentPassword: this.passwordForm.currentPassword,
      newPassword: this.passwordForm.newPassword
    }).subscribe({
      next: () => {
        this.closePasswordModal();
        this.toast.success('Jelszó sikeresen módosítva!');
      },
      error: (err) => {
        this.passwordError = err?.error?.message || 'Nem sikerült módosítani a jelszót.';
        this.cdr.detectChanges();
      }
    });
  }
}
