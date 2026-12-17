import { Component, computed, inject, signal, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, UpperCasePipe, TitleCasePipe, DecimalPipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { RouterLink } from '@angular/router';
import { BookingService } from '../../../../core/services/booking.service';
import { Booking } from '../../../../models/booking.model';
import { Vehicle } from '../../../../models/vehicle.model';

const STATUS_CONFIG: Record<string, { class: string; dot: string; label: string }> = {
  pending: { class: 'badge-warning', dot: 'warning', label: 'Pending' },
  confirmed: { class: 'badge-info', dot: 'info', label: 'Confirmed' },
  completed: { class: 'badge-success', dot: 'success', label: 'Completed' },
  cancelled: { class: 'badge-danger', dot: 'danger', label: 'Cancelled' },
};

const PAYMENT_CONFIG: Record<string, { class: string; dot: string; label: string }> = {
  unpaid: { class: 'badge-warning', dot: 'warning', label: 'Unpaid' },
  partially_paid: { class: 'badge-warning', dot: 'warning', label: 'Deposit Paid' },
  paid: { class: 'badge-success', dot: 'success', label: 'Paid' },
  refunded: { class: 'badge-info', dot: 'info', label: 'Refunded' },
};

export type BookingFilter = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled';

@Component({
  selector: 'app-my-bookings',
  standalone: true,
  imports: [DatePipe, UpperCasePipe, TitleCasePipe, DecimalPipe, RouterLink, TranslatePipe],
  templateUrl: './my-bookings.component.html',
  styleUrl: './my-bookings.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyBookingsComponent implements OnInit {
  private readonly bookingService = inject(BookingService);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly bookings = signal<Booking[]>([]);
  readonly filter = signal<BookingFilter>('pending'); // Default to Upcoming (pending)

  readonly copiedId = signal<string | null>(null);

  ngOnInit() {
    this.loadBookings();
  }

  loadBookings() {
    this.loading.set(true);
    this.bookingService.getBookings().subscribe({
      next: (res) => {
        this.bookings.set(res.bookings || []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  setFilter(f: BookingFilter): void {
    this.filter.set(f);
  }

  getCount(key: BookingFilter): number {
    const list = this.bookings();
    if (key === 'all') return list.length;
    return list.filter((b) => b.status === key).length;
  }

  readonly tabs = computed(() => {
    return [
      { key: 'all' as BookingFilter, label: 'All Trips' },
      { key: 'pending' as BookingFilter, label: 'Upcoming' },
      { key: 'confirmed' as BookingFilter, label: 'Ongoing' },
      { key: 'completed' as BookingFilter, label: 'Completed' },
      { key: 'cancelled' as BookingFilter, label: 'Canceled' },
    ];
  });

  readonly filteredBookings = computed(() => {
    const f = this.filter();
    const all = this.bookings();
    return f === 'all' ? all : all.filter((b) => b.status === f);
  });

  cancel(id: string) {
    if (confirm('Cancel this booking reservation? This action cannot be undone.')) {
      this.bookingService.cancelBooking(id).subscribe(() => this.loadBookings());
    }
  }

  copyBookingId(id: string) {
    const formatted = 'CRB' + id.substring(id.length - 6).toUpperCase();
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(formatted);
      this.copiedId.set(id);
      setTimeout(() => this.copiedId.set(null), 2200);
    }
  }

  /** Whether the booking card should show action buttons (pay / cancel). */
  showActions(booking: Booking): boolean {
    return (
      booking.status === 'pending' ||
      (booking.paymentStatus === 'unpaid' && booking.status !== 'cancelled')
    );
  }

  get stats() {
    const all = this.bookings();
    const active = all.filter(
      (b) => b.status === 'pending' || b.status === 'confirmed'
    ).length;
    const completed = all.filter((b) => b.status === 'completed').length;
    const spent = all
      .filter((b) => b.paymentStatus === 'paid' || b.status === 'completed')
      .reduce((sum, b) => sum + (Number(b.totalPrice) || 0), 0);
    return [
      {
        label: 'Total Bookings',
        value: String(all.length),
        icon: 'receipt_long',
        color: '#10b981',
      },
      {
        label: 'Active & Upcoming',
        value: String(active),
        icon: 'calendar_month',
        color: '#3b82f6',
      },
      {
        label: 'Completed Trips',
        value: String(completed),
        icon: 'verified',
        color: '#059669',
      },
      {
        label: 'Total Invested',
        value: `$${spent.toFixed(2)}`,
        sub: `≈ ${this.toKhr(spent)}`,
        icon: 'payments',
        color: '#8b5cf6',
      },
    ];
  }

  readonly gettingStarted = [
    {
      icon: 'directions_car',
      title: 'Explore the fleet',
      desc: 'Browse vehicles by type, price and availability.',
    },
    {
      icon: 'calendar_month',
      title: 'Book your ride',
      desc: 'Pick your dates and reserve in minutes.',
    },
    {
      icon: 'receipt_long',
      title: 'Track & pay',
      desc: 'Manage reservations and pay securely anytime.',
    },
  ];

  getVehicleName(v: string | Vehicle | any): string {
    if (typeof v === 'string') return v;
    return v?.name || 'Unknown Vehicle';
  }

  getVehicleIdStr(v: string | Vehicle | any): string {
    if (typeof v === 'object' && v?._id) return v._id;
    return typeof v === 'string' ? v : '';
  }

  getVehicleMeta(v: string | Vehicle | any): string {
    if (typeof v === 'object') {
      const bits = [v?.brand, v?.year].filter(Boolean);
      return bits.join(' · ');
    }
    return '';
  }

  getVehicleLocation(v: string | Vehicle | any): string {
    if (typeof v === 'object' && v?.location) return v.location;
    return '';
  }

  getVehicleType(v: string | Vehicle | any): string {
    if (typeof v === 'object' && v?.type) return v.type;
    return 'Vehicle';
  }

  getStoreName(booking: Booking): string {
    if (booking.storeId && typeof booking.storeId === 'object' && booking.storeId.name) {
      return booking.storeId.name;
    }
    return 'Cambo Rent Verified Partner';
  }

  getStoreSlug(booking: Booking): string {
    if (booking.storeId && typeof booking.storeId === 'object') {
      return booking.storeId.slug || booking.storeId._id || '';
    }
    return '';
  }

  getStoreLocation(booking: Booking): string {
    if (booking.storeId && typeof booking.storeId === 'object' && booking.storeId.address) {
      return booking.storeId.address;
    }
    return this.getVehicleLocation(booking.vehicleId) || 'Phnom Penh, Cambodia';
  }

  getVehicleImage(v: string | Vehicle | any): string {
    if (typeof v === 'object' && v?.images?.[0]) return v.images[0];
    return '/assets/images/default-car.png';
  }

  rentalLabel(booking: Booking): string {
    const type = booking.rentalType || 'day';
    const plural = booking.quantity === 1 ? '' : 's';
    return `${booking.quantity} ${type}${plural}`;
  }

  getStatusClass(status: string): string {
    return STATUS_CONFIG[status]?.class || 'badge-neutral';
  }

  getStatusDot(status: string): string {
    return STATUS_CONFIG[status]?.dot || 'neutral';
  }

  getPaymentClass(status: string): string {
    return PAYMENT_CONFIG[status]?.class || 'badge-neutral';
  }

  getPaymentDot(status: string): string {
    return PAYMENT_CONFIG[status]?.dot || 'neutral';
  }

  getAgreementUrl(bookingId: string): string {
    return this.bookingService.getAgreementUrl(bookingId);
  }

  toKhr(usd: number): string {
    return Math.round((usd || 0) * 4100).toLocaleString('en-US') + ' ៛';
  }
}
