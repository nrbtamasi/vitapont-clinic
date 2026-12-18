import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  message: string;
  resolve: (value: boolean) => void;
}

// A window.confirm()-öt váltja ki: Promise<boolean>-t ad vissza, amit a gyökérben megjelenített
// <app-confirm-dialog> tölt ki, amikor a felhasználó rákattint az Igen/Mégse gombra.
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);

  ask(message: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.request.set({ message, resolve });
    });
  }

  respond(value: boolean) {
    const current = this.request();
    if (current) {
      current.resolve(value);
      this.request.set(null);
    }
  }
}
