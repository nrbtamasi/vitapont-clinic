import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, Router } from '@angular/router';
// Itt is kivettük a .component kiterjesztést az útvonalból:
import { NavbarComponent } from './components/navbar/navbar';
import { ToastContainerComponent } from './components/toast-container/toast-container';
import { ConfirmDialogComponent } from './components/confirm-dialog/confirm-dialog';
import { LoadingService } from './services/loading.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent, ToastContainerComponent, ConfirmDialogComponent],
  template: `
    <div class="global-spinner-overlay" *ngIf="loadingService.isLoading()">
      <div class="global-spinner"></div>
    </div>
    <app-toast-container></app-toast-container>
    <app-confirm-dialog></app-confirm-dialog>
    <app-navbar *ngIf="showNavbar()"></app-navbar>
    <router-outlet></router-outlet>
  `,
  styleUrl: './app.scss' // Ha nálad itt is app.scss a neve
})
export class App { // <-- ITT A LÉNYEG: AppComponent helyett App, mert ezt keresi a main.ts!
  loadingService = inject(LoadingService);

  constructor(private router: Router) {}

  showNavbar(): boolean {
    return this.router.url !== '/login' && this.router.url !== '/register';
  }
}
