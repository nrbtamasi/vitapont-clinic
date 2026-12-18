import { Injectable, signal } from '@angular/core';

// Globális "hány kérés fut épp" számláló. A signal-t a gyökér komponens (app.ts) olvassa ki,
// hogy megjelenítse/elrejtse a betöltésjelző overlay-t - a signal-alapú reaktivitás miatt ez
// automatikusan frissíti a nézetet, még akkor is, ha az adott komponens máshol kézzel hívja a
// ChangeDetectorRef.detectChanges()-t (ez az app zone.js nélkül fut).
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private activeRequests = 0;
  readonly isLoading = signal(false);

  show() {
    this.activeRequests++;
    this.isLoading.set(true);
  }

  hide() {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    if (this.activeRequests === 0) {
      this.isLoading.set(false);
    }
  }
}
