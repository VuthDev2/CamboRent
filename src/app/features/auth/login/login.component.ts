import { Component, inject, signal, AfterViewInit, NgZone, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { AuthLayoutComponent } from '../shared/auth-layout.component';
import { environment } from '../../../../environments/environment';
import { SeoService } from '../../../core/services/seo.service';

declare var google: any;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthLayoutComponent],
  templateUrl: './login.component.html',
})
export class LoginComponent implements OnInit, AfterViewInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);

  ngOnInit() {
    this.seoService.updateSeoTags({
      title: 'Log In - Cambo Rent',
      description: 'Log in to your Cambo Rent account to book vehicles and manage rentals.'
    });
  }

  readonly loading = signal(false);
  readonly error = signal('');
  readonly showPass = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.pattern(/^[a-zA-Z0-9._%+-]+@gmail\.com$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rememberMe: [true],
  });

  onSubmit(): void {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');

    const { email, password } = this.form.getRawValue();

    this.auth.login(email, password).pipe(
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(err.error?.message || 'Authentication failed. Please verify your credentials.');
        return of(null);
      })
    ).subscribe((res) => {
      if (!res) return;
      const targetRoute = res.user.role === 'admin' 
        ? '/admin/dashboard' 
        : (res.user.role === 'store_owner' ? '/vendor/dashboard' : '/customer/dashboard');
      this.router.navigateByUrl(targetRoute);
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.initGoogleSignIn();
  }

  onGoogleClick(): void {
    const gsiButton = document.querySelector<HTMLElement>('#googleBtn div[role="button"]');
    if (gsiButton) {
      gsiButton.click();
      return;
    }
    // Google is not ready yet: try to load it again.
    this.initGoogleSignIn();
  }

  private initGoogleSignIn(attempts = 0): void {
    if (typeof google === 'undefined' || !google.accounts) {
      if (attempts >= 50) {
        console.warn('Google Identity Services not loaded after 10 seconds.');
        return;
      }
      setTimeout(() => this.initGoogleSignIn(attempts + 1), 200);
      return;
    }

    if (!(window as any)._gsiInitialized) {
      google.accounts.id.initialize({
        client_id: environment.googleClientId,
        callback: this.handleCredentialResponse.bind(this),
        locale: 'en'
      });
      (window as any)._gsiInitialized = true;
    }

    const host = document.getElementById('googleBtn');
    if (!host) return;

    this.renderGoogleButton(host);
  }

  private renderGoogleButton(host: HTMLElement, attempt = 0): void {
    if (host.childElementCount > 0) return;

    google.accounts.id.renderButton(host, {
      theme: 'outline',
      size: 'large',
      type: 'standard',
      text: 'continue_with',
      locale: 'en',
      width: Math.min(400, host.clientWidth || 400),
    });

    if (!host.childElementCount && attempt < 10) {
      setTimeout(() => this.renderGoogleButton(host, attempt + 1), 300);
    }
  }

  handleCredentialResponse(response: any): void {
    this.loading.set(true);
    this.error.set('');
    
    // Google returns the ID token in response.credential
    this.auth.googleLogin(response.credential).pipe(
      finalize(() => {
        // Must use NgZone because Google's callback is outside Angular's zone
        this.ngZone.run(() => this.loading.set(false));
      }),
      catchError((err) => {
        this.ngZone.run(() => {
          this.error.set(err.error?.message || 'Google authentication failed.');
        });
        return of(null);
      })
    ).subscribe((res) => {
      if (!res) return;
      this.ngZone.run(() => {
        const targetRoute = res.user.role === 'admin' 
          ? '/admin/dashboard' 
          : (res.user.role === 'store_owner' ? '/vendor/dashboard' : '/customer/dashboard');
        this.router.navigateByUrl(targetRoute);
      });
    });
  }

  isFieldInvalid(fieldName: 'email' | 'password'): boolean {
    const field = this.form.get(fieldName);
    return !!(field?.invalid && field?.touched);
  }
}
