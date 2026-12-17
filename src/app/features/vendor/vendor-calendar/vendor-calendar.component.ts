import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { VendorService } from '../../../core/services/vendor.service';
import { LanguageService } from '../../../core/services/language.service';
import { Booking } from '../../../models/booking.model';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { StatCardComponent } from '../../../shared/ui/stat-card.component';
import { StatusChipComponent } from '../../../shared/ui/status-chip.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';

interface CalDay {
  date: Date;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  bookings: Booking[];
}

const ACTIVE_STATUSES = new Set(['pending', 'pending_approval', 'requested', 'confirmed', 'active', 'overdue']);

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(d: Date): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const AVATAR_COLORS = ['#0B3D20', '#005DAC', '#7C3AED', '#059669', '#B45309', '#DB2777', '#0D9488', '#4F46E5'];

@Component({
  selector: 'app-vendor-calendar',
  standalone: true,
  imports: [
    NgClass,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    StatCardComponent,
    StatusChipComponent,
    EmptyStateComponent,
    SkeletonComponent,
    MoneyPipe,
    AppDatePipe,
  ],
  templateUrl: './vendor-calendar.component.html',
  styleUrl: './vendor-calendar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorCalendarComponent implements OnInit {
  private readonly vendorService = inject(VendorService);
  readonly lang = inject(LanguageService);

  readonly bookings = signal<Booking[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);

  readonly today = new Date();
  readonly cursor = signal(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
  readonly selected = signal<Date>(new Date(this.today));

  readonly weekdayKeys = [
    'VENDOR.CAL.SUN',
    'VENDOR.CAL.MON',
    'VENDOR.CAL.TUE',
    'VENDOR.CAL.WED',
    'VENDOR.CAL.THU',
    'VENDOR.CAL.FRI',
    'VENDOR.CAL.SAT',
  ];

  readonly monthLabel = computed(() => {
    this.lang.currentLang();
    const c = this.cursor();
    const locale = this.lang.currentLang() === 'km' ? 'km-KH' : this.lang.currentLang() === 'zh' ? 'zh-CN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(c);
  });

  readonly weeks = computed<CalDay[][]>(() => {
    const cursor = this.cursor();
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const start = new Date(year, month, 1 - startOffset);
    const lastDay = new Date(year, month + 1, 0).getDate();
    const weekCount = Math.ceil((startOffset + lastDay) / 7);
    const totalDays = weekCount * 7;
    const all = this.bookings();
    const days: CalDay[] = [];

    for (let i = 0; i < totalDays; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const ts = startOfDay(date);
      const dayBookings = all.filter((b) => {
        if (!b.startDate || !b.endDate) return false;
        const s = startOfDay(new Date(b.startDate));
        const e = startOfDay(new Date(b.endDate));
        return ts >= s && ts <= e;
      });
      days.push({
        date,
        dayNumber: date.getDate(),
        inMonth: date.getMonth() === month,
        isToday: sameDay(date, this.today),
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
        bookings: dayBookings,
      });
    }
    const rows: CalDay[][] = [];
    for (let r = 0; r < weekCount; r++) rows.push(days.slice(r * 7, r * 7 + 7));
    return rows;
  });

  readonly selectedBookings = computed<Booking[]>(() => {
    const sel = startOfDay(this.selected());
    return this.bookings()
      .filter((b) => {
        if (!b.startDate || !b.endDate) return false;
        return sel >= startOfDay(new Date(b.startDate)) && sel <= startOfDay(new Date(b.endDate));
      })
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  });

  readonly monthStats = computed(() => {
    const c = this.cursor();
    const inMonth = (b: Booking) => {
      const d = new Date(b.startDate);
      return d.getFullYear() === c.getFullYear() && d.getMonth() === c.getMonth();
    };
    const list = this.bookings().filter(inMonth);
    const now = startOfDay(this.today);
    return {
      pickups: list.filter((b) => Math.abs(startOfDay(new Date(b.startDate)) - now) <= 86400000).length,
      journeys: list.filter((b) => ACTIVE_STATUSES.has(b.status)).length,
      returns: list.filter((b) => Math.abs(startOfDay(new Date(b.endDate)) - now) <= 86400000).length,
      pending: this.bookings().filter((b) => b.status === 'pending' || b.status === 'pending_approval').length,
      total: list.length,
    };
  });

  readonly selectedDateLabel = computed(() => {
    this.lang.currentLang();
    const locale = this.lang.currentLang() === 'km' ? 'km-KH' : this.lang.currentLang() === 'zh' ? 'zh-CN' : 'en-US';
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
      this.selected()
    );
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.vendorService.getBookings().subscribe({
      next: (res) => {
        const list: Booking[] = Array.isArray(res?.bookings) ? res.bookings : Array.isArray(res) ? res : [];
        this.bookings.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  prevMonth(): void {
    const c = this.cursor();
    this.cursor.set(new Date(c.getFullYear(), c.getMonth() - 1, 1));
  }

  nextMonth(): void {
    const c = this.cursor();
    this.cursor.set(new Date(c.getFullYear(), c.getMonth() + 1, 1));
  }

  goToday(): void {
    this.cursor.set(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
    this.selected.set(new Date(this.today));
  }

  selectDay(day: CalDay): void {
    this.selected.set(new Date(day.date));
    if (!day.inMonth) {
      this.cursor.set(new Date(day.date.getFullYear(), day.date.getMonth(), 1));
    }
  }

  isSelected(day: CalDay): boolean {
    return sameDay(day.date, this.selected());
  }

  dotClass(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'active':
        return 'dot-active';
      case 'confirmed':
        return 'dot-upcoming';
      case 'pending':
      case 'pending_approval':
      case 'requested':
        return 'dot-pending';
      case 'cancelled':
      case 'declined':
      case 'rejected':
        return 'dot-danger';
      case 'completed':
        return 'dot-done';
      default:
        return 'dot-done';
    }
  }

  // Order dots and labels by status importance so pending/active bookings
  // are never hidden behind completed ones on busy days.
  private static readonly STATUS_RANK: Record<string, number> = {
    pending: 0,
    pending_approval: 0,
    requested: 0,
    active: 1,
    confirmed: 2,
    overdue: 3,
    cancelled: 4,
    declined: 4,
    rejected: 4,
    completed: 5,
  };

  sortedBookings(list: Booking[]): Booking[] {
    const rank = (s: string) => VendorCalendarComponent.STATUS_RANK[(s || '').toLowerCase()] ?? 6;
    return [...list].sort((a, b) => rank(a.status) - rank(b.status));
  }

  customerName(b: Booking): string {
    const u = b.userId;
    return typeof u === 'object' && u !== null ? u.name : 'Walk-in';
  }

  vehicleName(b: Booking): string {
    const v = b.vehicleId;
    return typeof v === 'object' && v !== null ? v.name : 'Vehicle';
  }

  initials(name: string): string {
    return initials(name);
  }

  avatarColor(name: string): string {
    const sum = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return AVATAR_COLORS[sum % AVATAR_COLORS.length];
  }

  nights(b: Booking): number {
    if (!b.startDate || !b.endDate) return 0;
    return Math.max(1, Math.round((startOfDay(new Date(b.endDate)) - startOfDay(new Date(b.startDate))) / 86400000));
  }
}
