import { Component, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './register.html',
  styleUrl: './register.scss'
})
export class RegisterComponent {
  // A user_role itt nem választható, regisztrációkor mindig PATIENT lesz (a backend is ezt kényszeríti ki)
  firstName = '';
  lastName = '';
  username = '';
  email = '';
  password = '';

  errorMessage = '';
  successMessage = '';

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  onRegister() {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.firstName || !this.lastName || !this.username || !this.email || !this.password) {
      this.errorMessage = 'Kérjük, tölts ki minden mezőt!';
      return;
    }

    // Ugyanaz a szabály, mint a szerveren (a szerver is ellenőrzi, ez csak az azonnali visszajelzés)
    if (this.password.length < 8) {
      this.errorMessage = 'A jelszónak legalább 8 karakter hosszúnak kell lennie!';
      return;
    }

    this.http.post<any>('http://localhost:3000/auth/register', {
      firstName: this.firstName,
      lastName: this.lastName,
      username: this.username,
      email: this.email,
      password: this.password
    }).subscribe({
      next: () => {
        this.successMessage = 'Sikeres regisztráció! Most már bejelentkezhetsz.';
        this.cdr.detectChanges();
        setTimeout(() => this.router.navigate(['/login']), 1500);
      },
      error: (err) => {
        // A szerver validációs (400) és foglalt e-mail (409) hibaüzenete magyarul, közvetlenül megjeleníthető
        this.errorMessage = err?.error?.message || 'Hiba történt a regisztráció során. Előfordulhat, hogy ez az e-mail cím vagy felhasználónév már foglalt.';
        this.cdr.detectChanges();
      }
    });
  }
}
