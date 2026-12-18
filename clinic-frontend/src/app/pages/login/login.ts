import { Component, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent {
  // Itt vettük ki az automatikus kitöltést:
  email = ''; 
  password = '';
  errorMessage = '';

  constructor(
    private http: HttpClient, 
    private router: Router,
    private cdr: ChangeDetectorRef 
  ) {}

  onLogin() {
    this.http.post<any>('http://localhost:3000/auth/login', {
      email: this.email,
      password: this.password
    }).subscribe({
      next: (res) => {
        sessionStorage.setItem('token', res.access_token);
        this.router.navigate(['/about']);
      },
      error: (err) => {
        // A backend konkrét üzenetet ad (pl. blokkolt fiók), ezt jelenítjük meg, ha van
        this.errorMessage = err?.error?.message || 'Hibás bejelentkezési adatok!';
        this.cdr.detectChanges();
      }
    });
  }
}