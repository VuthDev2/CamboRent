import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { VendorService } from '../../../core/services/vendor.service';
import { SeoService } from '../../../core/services/seo.service';

@Component({
  selector: 'app-become-vendor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './become-vendor.component.html',
  styleUrl: './become-vendor.component.css'
})
export class BecomeVendorComponent {
  private readonly fb = inject(FormBuilder);
  private readonly vendorService = inject(VendorService);
  private readonly router = inject(Router);
  private readonly seoService = inject(SeoService);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
    // location sub-fields
    locationCity: ['', [Validators.required]],
    locationAddress: [''],
    // contactInfo sub-fields
    contactPhone: ['', [Validators.required]],
    contactEmail: [''],
    // bankDetails sub-fields
    bankAccountName: ['', [Validators.required]],
    bankAccountNumber: ['', [Validators.required]],
    bankName: ['', [Validators.required]],
    // Terms
    agreedToTerms: [false, [Validators.requiredTrue]],
  });

  constructor() {
    this.seoService.updateSeoTags({
      title: 'Become a Vendor - Cambo Rent',
      description: 'Apply to become a vendor and start renting out your vehicles.'
    });
  }

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    const payload = {
      name: raw.name,
      description: raw.description,
      location: {
        city: raw.locationCity,
        address: raw.locationAddress,
      },
      contactInfo: {
        phone: raw.contactPhone,
        email: raw.contactEmail,
      },
      bankDetails: {
        accountName: raw.bankAccountName,
        accountNumber: raw.bankAccountNumber,
        bankName: raw.bankName,
      },
      agreedToTerms: raw.agreedToTerms,
    };

    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    this.vendorService.applyForStore(payload).pipe(
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(err.error?.message || 'Failed to submit application. Please try again.');
        return of(null);
      })
    ).subscribe((res) => {
      if (!res) return;
      this.success.set(res.message || 'Application submitted successfully!');
      this.form.reset();

      setTimeout(() => {
        this.router.navigate(['/']);
      }, 3500);
    });
  }

  // Convenience getters for template
  get f() { return this.form.controls; }
}
