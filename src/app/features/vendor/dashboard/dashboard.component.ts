import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';
import { StatCardComponent } from '../../../shared/ui/stat-card.component';
import { StatusChipComponent } from '../../../shared/ui/status-chip.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { VendorDashboardApi } from './vendor-dashboard.api';
import { DashboardPeriod, EarningsPoint, VendorDashboardData } from './vendor-dashboard.models';

interface AttentionItem {
  key: string;
  icon: string;
  count: number;
  hint?: string;
  tone?: 'danger' | 'pending';
  link: string;
}

@Component({
  selector: 'app-vendor-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    StatCardComponent,
    StatusChipComponent,
    EmptyStateComponent,
    SkeletonComponent,
    MoneyPipe,
    AppDatePipe,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(VendorDashboardApi);
  private readonly auth = inject(AuthService);
  readonly lang = inject(LanguageService);

  readonly today = new Date();
  readonly data = signal<VendorDashboardData | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly period = signal<DashboardPeriod>('30d');
  readonly chartMode = signal<'net' | 'gross'>('net');

  readonly periodOptions: Array<{ id: DashboardPeriod; key: string }> = [
    { id: '7d', key: 'PERIOD_7D' },
    { id: '30d', key: 'PERIOD_30D' },
    { id: 'mtd', key: 'PERIOD_MTD' },
  ];

  readonly chartOptions: Array<{ id: 'net' | 'gross'; key: string }> = [
    { id: 'net', key: 'NET' },
    { id: 'gross', key: 'GROSS' },
  ];
  private readonly now = signal(new Date());

  private clock?: ReturnType<typeof setInterval>;

  readonly userName = computed(() => {
    this.lang.currentLang();
    // Greet the person who owns the store, not the store name.
    return this.auth.user()?.name || this.data()?.store?.name || '';
  });

  readonly greeting = computed(() => {
    this.lang.currentLang();
    return this.lang.instant('VENDOR.DASH.GREETING').replace('{{name}}', this.userName());
  });

  readonly setupDone = computed(() => (this.data()?.setup || []).filter((step) => step.done).length);
  readonly setupTotal = computed(() => (this.data()?.setup || []).length);
  readonly setupPercent = computed(() =>
    this.setupTotal() ? Math.round((this.setupDone() / this.setupTotal()) * 100) : 0
  );
  readonly showSetup = computed(() => this.setupDone() < this.setupTotal());

  readonly attention = computed<AttentionItem[]>(() => {
    const data = this.data();
    if (!data) return [];

    const items: AttentionItem[] = [];
    const nearest = data.requests[0];
    if (data.requests.length) {
      items.push({
        key: 'VENDOR.DASH.ATTENTION_REQUESTS',
        icon: 'mark_email_unread',
        count: data.requests.length,
        hint: nearest ? nearest.expiresAt : '',
        tone: 'pending',
        link: '/vendor/bookings',
      });
    }
    if (data.pickupsToday) {
      items.push({ key: 'VENDOR.DASH.ATTENTION_PICKUPS', icon: 'key', count: data.pickupsToday, link: '/vendor/calendar' });
    }
    if (data.returnsToday) {
      items.push({ key: 'VENDOR.DASH.ATTENTION_RETURNS', icon: 'assignment_return', count: data.returnsToday, link: '/vendor/calendar' });
    }
    if (data.overdueReturns) {
      items.push({
        key: 'VENDOR.DASH.ATTENTION_OVERDUE',
        icon: 'running_with_errors',
        count: data.overdueReturns,
        tone: 'danger',
        link: '/vendor/calendar',
      });
    }
    if (data.documentsExpiring) {
      items.push({
        key: 'VENDOR.DASH.ATTENTION_DOCS',
        icon: 'description',
        count: data.documentsExpiring,
        tone: 'pending',
        link: '/vendor/vehicles',
      });
    }
    if (data.payoutFailed) {
      items.push({
        key: 'VENDOR.DASH.ATTENTION_PAYOUT',
        icon: 'error',
        count: data.payoutFailed,
        tone: 'danger',
        link: '/vendor/earnings',
      });
    }
    return items;
  });

  readonly chartMax = computed(() => {
    const key = this.chartMode();
    const values = (this.data()?.earnings || []).map((point) => point[key]);
    const max = Math.max(1, ...values);
    return max * 1.1;
  });

  readonly chartTotal = computed(() => {
    const key = this.chartMode();
    return (this.data()?.earnings || []).reduce((sum, point) => sum + point[key], 0);
  });

  ngOnInit(): void {
    this.load();

    if (typeof window !== 'undefined') {
      this.clock = setInterval(() => this.now.set(new Date()), 30000);
    }
  }

  ngOnDestroy(): void {
    if (this.clock) clearInterval(this.clock);
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');

    this.api.getDashboard(this.period()).subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('VENDOR.DASH.ERROR_DESC');
        this.loading.set(false);
      },
    });
  }

  setPeriod(period: DashboardPeriod): void {
    if (this.period() === period) return;
    this.period.set(period);
    this.load();
  }

  setChartMode(mode: 'net' | 'gross'): void {
    this.chartMode.set(mode);
  }

  pointValue(point: EarningsPoint): number {
    return point[this.chartMode()];
  }

  barHeight(value: number): string {
    const percent = Math.max(2, Math.round((value / this.chartMax()) * 100));
    return `${percent}%`;
  }

  countdown(expiresAt: string): string {
    const diff = new Date(expiresAt).getTime() - this.now().getTime();
    if (diff <= 0) return this.lang.instant('VENDOR.DASH.EXPIRED');

    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  }

  scheduleIcon(type: string): string {
    if (type === 'pickup') return 'key';
    if (type === 'overdue') return 'running_with_errors';
    return 'assignment_return';
  }

  scheduleKey(type: string): string {
    if (type === 'pickup') return 'VENDOR.DASH.PICKUP';
    if (type === 'overdue') return 'VENDOR.DASH.OVERDUE';
    return 'VENDOR.DASH.RETURN';
  }
}
