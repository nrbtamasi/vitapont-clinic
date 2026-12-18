import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

function getRoleFromToken(token: string): string {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return (payload.role || payload.user_role || '').toLowerCase();
  } catch (e) {
    return '';
  }
}

export const authGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const token = sessionStorage.getItem('token');

  // Ha van token, mehet tovább. Ha nincs, visszadobjuk a loginra!
  if (token) {
    return true;
  } else {
    router.navigate(['/login']);
    return false;
  }
};

// Csak a személyzet (nem patient) léphet be. Direkt URL-be írással sem kerülhető meg.
export const staffGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);
  const token = sessionStorage.getItem('token');

  if (token && getRoleFromToken(token) !== 'patient') {
    return true;
  }

  router.navigate(['/appointments']);
  return false;
};