import { Component, computed, inject, signal, OnInit, AfterViewInit, NgZone, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { AuthLayoutComponent } from '../shared/auth-layout.component';
import { environment } from '../../../../environments/environment';
import { SeoService } from '../../../core/services/seo.service';

declare var google: any;

function passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirm = control.get('confirmPassword')?.value;
  return password && confirm && password !== confirm ? { passwordMismatch: true } : null;
}

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthLayoutComponent],
  templateUrl: './register.component.html',
})
export class RegisterComponent implements OnInit, AfterViewInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);

  ngOnInit() {
    this.seoService.updateSeoTags({
      title: 'Create Account - Cambo Rent',
      description: 'Sign up for a Cambo Rent account to easily book cars, motorcycles, and bicycles.'
    });
  }

  readonly loading = signal(false);
  readonly error = signal('');
  readonly showPass = signal(false);

  readonly form = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email, Validators.pattern(/^[a-zA-Z0-9._%+-]+@gmail\.com$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', Validators.required],
    agreeTerms: [false, Validators.requiredTrue],
  }, { validators: passwordMatchValidator });

  hasLength = signal(false);
  hasNumber = signal(false);
  hasUpper = signal(false);

  constructor() {
    this.form.get('password')?.valueChanges.subscribe(val => {
      const v = val || '';
      this.hasLength.set(v.length >= 6);
      this.hasNumber.set(/\d/.test(v));
      this.hasUpper.set(/[A-Z]/.test(v));
    });
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');

    const { name, email, password } = this.form.value;
    this.auth.register(name!, email!, '', password!).pipe(
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(err.error?.message || 'Registration failed. Please try again.');
        return of(null);
      })
    ).subscribe((res) => {
      if (!res) return;
      this.router.navigate(['/customer/dashboard']);
    });
  }

  isFieldInvalid(fieldName: string): boolean {
    const field = this.form.get(fieldName);
    return !!(field?.invalid && field?.touched);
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
        const targetRoute = res.user.role === 'admin' ? '/admin/dashboard' : '/customer/dashboard';
        this.router.navigateByUrl(targetRoute);
      });
    });
  }
}
