import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Megnézzük, van-e elmentett tokenünk
  const token = sessionStorage.getItem('token');
  const router = inject(Router);

  // Ha van, készítünk egy másolatot a kérésről, és belerakjuk a tokent a fejlécbe (Header).
  // Ha nincs (pl. épp most jelentkezik be), simán továbbengedjük az eredeti kérést.
  const request = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(request).pipe(
    catchError((err) => {
      // A szerver 401-et ad, ha a token lejárt, érvénytelen, vagy a felhasználót közben blokkolták -
      // ilyenkor a munkamenet már nem használható, ezért azonnal kijelentkeztetjük.
      if (err.status === 401 && token) {
        sessionStorage.removeItem('token');
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
