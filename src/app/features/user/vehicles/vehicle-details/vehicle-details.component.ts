import { Component, inject, signal, OnInit, ChangeDetectionStrategy, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { TranslatePipe } from '@ngx-translate/core';
import { VehicleService } from '../../../../core/services/vehicle.service';
import { BookingService } from '../../../../core/services/booking.service';
import { ReviewService } from '../../../../core/services/review.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Vehicle } from '../../../../models/vehicle.model';
import { Review } from '../../../../models/review.model';
import { SeoService } from '../../../../core/services/seo.service';

@Component({
  selector: 'app-vehicle-details',
  standalone: true,
  imports: [RouterLink, FormsModule, TranslatePipe],
  templateUrl: './vehicle-details.component.html',
  styleUrl: './vehicle-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VehicleDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly vehicleService = inject(VehicleService);
  private readonly bookingService = inject(BookingService);
  private readonly reviewService = inject(ReviewService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly seoService = inject(SeoService);

  protected readonly Math = Math;

  readonly loading = signal(true);
  readonly vehicle = signal<Vehicle | null>(null);
  readonly selectedImage = signal(0);
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly qty = signal(1);
  readonly rentalType = signal<'daily' | 'hourly' | 'monthly' | 'yearly'>('daily');
  readonly submitting = signal(false);
  readonly bookingError = signal('');
  readonly agreementAccepted = signal(false);
  readonly showTermsModal = signal(false);

  // ── Cambodia Market Delivery & Deposit Options ──
  readonly deliveryType = signal<'pickup_at_store' | 'hotel_delivery' | 'airport_pickup'>('pickup_at_store');
  readonly hotelName = signal('');
  readonly roomNumber = signal('');
  readonly flightNumber = signal('');
  readonly deliveryNotes = signal('');
  readonly depositMethod = signal<'cash_at_store' | 'original_passport' | 'online_khqr'>('cash_at_store');

  // ── Review System ──
  readonly reviews = signal<Review[]>([]);
  readonly reviewsLoading = signal(true);
  readonly reviewPage = signal(1);
  readonly reviewsPerPage = 5;
  readonly newRating = signal(0);
  readonly hoverRating = signal(0);
  readonly newComment = signal('');
  readonly reviewSubmitting = signal(false);
  readonly reviewError = signal('');
  readonly reviewSuccess = signal('');
  readonly showReviewForm = signal(false);

  readonly paginatedReviews = computed(() => {
    const all = this.reviews();
    const start = (this.reviewPage() - 1) * this.reviewsPerPage;
    return all.slice(start, start + this.reviewsPerPage);
  });

  readonly totalReviewPages = computed(() =>
    Math.ceil(this.reviews().length / this.reviewsPerPage)
  );

  readonly averageRating = computed(() => {
    const all = this.reviews();
    if (all.length === 0) return 0;
    const sum = all.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / all.length) * 10) / 10;
  });

  readonly ratingDistribution = computed(() => {
    const all = this.reviews();
    const dist = [0, 0, 0, 0, 0]; // index 0 = 1 star, index 4 = 5 star
    all.forEach(r => dist[r.rating - 1]++);
    return dist;
  });
  readonly paymentMethod = signal<'online' | 'pay_at_store'>('online');

  get today(): string {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  get tomorrow(): string {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  ngOnInit() {
    // Initialise default dates if unset
    if (!this.startDate()) {
      this.startDate.set(this.today);
    }
    if (!this.endDate()) {
      this.endDate.set(this.tomorrow);
    }

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.vehicleService.getVehicle(id).subscribe({
        next: (res) => {
          this.vehicle.set(res.vehicle);
          this.seoService.updateSeoTags({
            title: `Rent ${res.vehicle.name} - Cambo Rent`,
            description: res.vehicle.description || `Rent this premium ${res.vehicle.type} in Cambodia. Book now on Cambo Rent.`,
            image: res.vehicle.images && res.vehicle.images.length > 0 ? res.vehicle.images[0] : undefined
          });
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });

      // Load reviews for this vehicle
      this.loadReviews(id);
    }
  }

  setStartDate(val: string) {
    this.startDate.set(val);
    this.bookingError.set('');
    // If end date is before new start date, adjust end date
    if (this.endDate() && this.endDate() < val) {
      this.endDate.set(val);
    }
  }

  setEndDate(val: string) {
    this.endDate.set(val);
    this.bookingError.set('');
  }

  setRentalType(type: 'daily' | 'hourly' | 'monthly' | 'yearly') {
    this.rentalType.set(type);
    this.bookingError.set('');
  }

  get specs() {
    const v = this.vehicle();
    if (!v) return [];
    return [
      { icon: 'groups', label: 'Seats', value: (v.seats || 4) + ' Seats' },
      { icon: this.getFuelIcon(v.fuel), label: 'Fuel Type', value: v.fuel || 'Petrol' },
      { icon: 'settings', label: 'Transmission', value: v.transmission || 'Automatic' },
      { icon: 'calendar_today', label: 'Model Year', value: String(v.year || '2024') },
    ];
  }

  getFuelIcon(fuel?: string): string {
    const map: Record<string, string> = {
      Petrol: 'local_gas_station',
      Diesel: 'local_gas_station',
      Hybrid: 'eco',
      Electric: 'bolt',
      'N/A': 'help',
    };
    return (fuel && map[fuel]) || 'local_gas_station';
  }

  /** Duration between selected dates in ms. */
  get durationMs(): number {
    const start = this.startDate();
    const end = this.endDate();
    if (start && end && new Date(end) >= new Date(start)) {
      return new Date(end).getTime() - new Date(start).getTime();
    }
    return 0;
  }

  /** Number of billable units (hours, days, weeks, months, years) used for the estimate & API. */
  get estimateUnits(): number {
    const ms = this.durationMs;
    if (ms <= 0) return 1;
    
    const rt = this.rentalType();
    const hours = ms / 3600_000;
    const days = ms / 86_400_000;
    
    if (rt === 'hourly') return Math.max(1, Math.ceil(hours));
    if (rt === 'monthly') return Math.max(1, Math.ceil(days / 30));
    if (rt === 'yearly') return Math.max(1, Math.ceil(days / 365));
    return Math.max(1, Math.ceil(days));
  }

  get depositAmount(): number {
    return (this.vehicle()?.securityDeposit || 0) * this.qty();
  }

  get estimate(): number {
    const v = this.vehicle();
    if (!v) return 0;
    const rt = this.rentalType();
    let rate = 0;
    if (rt === 'hourly') rate = v.pricing?.hour || 0;
    else if (rt === 'monthly') rate = v.pricing?.month || ((v.pricing?.day || 0) * 30);
    else if (rt === 'yearly') rate = v.pricing?.year || ((v.pricing?.month || ((v.pricing?.day || 0) * 30)) * 12);
    else rate = v.pricing?.day || 0;
    return rate * this.estimateUnits * this.qty();
  }

  get deliveryFee(): number {
    const dt = this.deliveryType();
    if (dt === 'hotel_delivery') return 3;
    if (dt === 'airport_pickup') return 5;
    return 0;
  }

  get totalWithDeposit(): number {
    return this.estimate + this.depositAmount + this.deliveryFee;
  }

  toKhr(usd: number): string {
    return Math.round((usd || 0) * 4100).toLocaleString('en-US') + ' ៛';
  }

  get rates() {
    const v = this.vehicle();
    if (!v || !v.pricing) return [];
    const p = v.pricing;
    return [
      { label: 'Hourly', value: p.hour, suffix: 'hr' },
      { label: 'Daily', value: p.day, suffix: 'day' },
      { label: 'Weekly', value: p.week, suffix: 'wk' },
      { label: 'Monthly', value: p.month, suffix: 'mo' },
      { label: 'Yearly', value: p.year, suffix: 'yr' },
    ].filter((r) => r.value != null && r.value > 0);
  }

  book(): void {
    if (this.submitting()) return;

    const start = this.startDate();
    const end = this.endDate();
    const v = this.vehicle();

    if (!start || !end) {
      this.bookingError.set('Please select both a start and end date.');
      return;
    }
    if (end < start) {
      this.bookingError.set('The end date must be after or equal to the start date.');
      return;
    }
    if (!v) return;
    if (!this.agreementAccepted()) {
      this.bookingError.set('You must accept the Digital Rental Agreement to proceed.');
      return;
    }

    this.bookingError.set('');
    this.submitting.set(true);

    let rtForApi: 'hour' | 'day' | 'week' | 'month' | 'year' = 'day';
    const rt = this.rentalType();
    if (rt === 'hourly') rtForApi = 'hour';
    else if (rt === 'monthly') rtForApi = 'month';
    else if (rt === 'yearly') rtForApi = 'year';

    this.bookingService
      .createBooking({
        vehicleId: v._id,
        startDate: start,
        endDate: end,
        rentalType: rtForApi,
        durationUnits: Math.max(1, this.estimateUnits),
        quantity: this.qty(),
        paymentMethod: this.paymentMethod(),
        deliveryType: this.deliveryType(),
        deliveryDetails: {
          hotelName: this.hotelName(),
          roomNumber: this.roomNumber(),
          flightNumber: this.flightNumber(),
          notes: this.deliveryNotes()
        },
        depositMethod: this.depositMethod(),
      })
      .subscribe({
        next: (res) => {
          if (this.paymentMethod() === 'pay_at_store') {
            this.router.navigate(['/customer/bookings']);
          } else {
            this.router.navigate(['/customer/checkout', res.booking._id]);
          }
        },
        error: (err) => {
          this.submitting.set(false);
          this.bookingError.set(
            err.error?.message || 'Unable to create your booking. Please try again.'
          );
        },
      });
  }

  // ── Review Methods ──
  private loadReviews(vehicleId: string): void {
    this.reviewsLoading.set(true);
    this.reviewService.getVehicleReviews(vehicleId).subscribe({
      next: (res) => {
        this.reviews.set(res.reviews || []);
        this.reviewsLoading.set(false);
      },
      error: () => this.reviewsLoading.set(false),
    });
  }

  setReviewPage(page: number): void {
    if (page >= 1 && page <= this.totalReviewPages()) {
      this.reviewPage.set(page);
    }
  }

  getReviewPagesArray(): number[] {
    return Array.from({ length: this.totalReviewPages() }, (_, i) => i + 1);
  }

  setNewRating(rating: number): void {
    this.newRating.set(rating);
    this.reviewError.set('');
  }

  submitReview(bookingIdInput: HTMLInputElement): void {
    if (this.reviewSubmitting()) return;

    const bookingId = bookingIdInput.value.trim();
    const rating = this.newRating();
    const comment = this.newComment();

    if (!bookingId) {
      this.reviewError.set('Please enter your Booking ID.');
      return;
    }
    if (rating === 0) {
      this.reviewError.set('Please select a star rating.');
      return;
    }

    this.reviewSubmitting.set(true);
    this.reviewError.set('');
    this.reviewSuccess.set('');

    this.reviewService.createReview(bookingId, rating, comment).subscribe({
      next: () => {
        this.reviewSuccess.set('Your review has been submitted successfully!');
        this.newRating.set(0);
        this.newComment.set('');
        bookingIdInput.value = '';
        this.reviewSubmitting.set(false);
        this.showReviewForm.set(false);

        // Reload reviews
        const v = this.vehicle();
        if (v) this.loadReviews(v._id);
      },
      error: (err) => {
        this.reviewSubmitting.set(false);
        this.reviewError.set(err.error?.message || 'Failed to submit your review. Please try again.');
      },
    });
  }

  getReviewerName(review: Review): string {
    const u = review.userId;
    if (typeof u === 'object' && u !== null) return u.name;
    return 'Anonymous';
  }

  getReviewerAvatar(review: Review): string {
    const u = review.userId;
    if (typeof u === 'object' && u !== null) return u.name?.charAt(0)?.toUpperCase() || 'A';
    return 'A';
  }

  getStarsArray(rating: number): boolean[] {
    return Array.from({ length: 5 }, (_, i) => i < rating);
  }

  getTimeAgo(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return `${Math.floor(diffDays / 365)} years ago`;
  }
}
