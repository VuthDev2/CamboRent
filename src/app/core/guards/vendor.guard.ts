import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const vendorGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.user();
  
  if (user && (user.role === 'store_owner' || user.role === 'admin')) {
    return true;
  }
  
  // If not a vendor, redirect to home or unauthorized page
  return router.createUrlTree(['/']);
};
