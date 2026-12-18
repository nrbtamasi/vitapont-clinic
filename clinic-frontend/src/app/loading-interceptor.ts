import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { LoadingService } from './services/loading.service';

// Minden HTTP kérésnél megjeleníti a globális betöltésjelzőt, amíg a kérés fut - jelzi a
// felhasználónak, hogy történik valami (mentés/betöltés), ne kelljen csak találgatnia.
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  const loadingService = inject(LoadingService);
  loadingService.show();

  return next(req).pipe(finalize(() => loadingService.hide()));
};
