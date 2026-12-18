import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login';
import { RegisterComponent } from './pages/register/register';
import { DashboardComponent } from './pages/dashboard/dashboard';
import { Appointments } from './pages/appointments/appointments';
import { ProfileComponent } from './pages/profile/profile';
import { authGuard, staffGuard } from './auth-guard';

// 1. LÉPÉS: Importáld be az új komponenst! (Ellenőrizd, hogy jó-e az elérési út)
import { AboutComponent } from './pages/about/about';

export const routes: Routes = [
  // Alapértelmezett átirányítás a főoldalra (ha csak a sima domainre jönnek be)
  { path: '', redirectTo: 'about', pathMatch: 'full' },

  // A publikus oldalak (ide bárki beléphet authGuard nélkül is)
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'about', component: AboutComponent },

  // A védett oldalak (csak bejelentkezve)
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard, staffGuard] },
  { path: 'appointments', component: Appointments, canActivate: [authGuard] },
  { path: 'profile', component: ProfileComponent, canActivate: [authGuard] },

  // Ha valami olyan URL-t írnak be, ami nem létezik, dobjuk a bejelentkezésre
  { path: '**', redirectTo: 'login' }
];