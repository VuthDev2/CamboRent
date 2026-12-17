import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, delay, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { VendorService } from '../../../core/services/vendor.service';
import { LanguageService } from '../../../core/services/language.service';
import { environment } from '../../../../environments/environment';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { StatCardComponent } from '../../../shared/ui/stat-card.component';
import { StatusChipComponent } from '../../../shared/ui/status-chip.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { EARNINGS_MOCK } from './vendor-earnings.mock';
import { ChartBucket, EarningBucket, EarningRow, EarningsData, EarningsPeriodId, EarningsStoreSummary, TopEarningVehicle } from './vendor-earnings.models';

const DAY = 24 * 3600 * 1000;
const PAGE_SIZE = 10;
const round2 = (v: number): number => Math.round(v * 100) / 100;

@Component({
  selector: 'app-vendor-earnings',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, PageHeaderComponent, StatCardComponent, StatusChipComponent, EmptyStateComponent, SkeletonComponent, MoneyPipe, AppDatePipe],
  templateUrl: './vendor-earnings.component.html',
  styleUrl: './vendor-earnings.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorEarningsComponent implements OnInit {
  private readonly vendor = inject(VendorService);
  readonly lang = inject(LanguageService);

  readonly data = signal<EarningsData | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly period = signal<EarningsPeriodId>('30d');
  readonly chartMode = signal<'net' | 'gross'>('net');
  readonly search = signal('');
  readonly bucketFilter = signal<EarningBucket | 'all'>('all');
  readonly visibleCount = signal(PAGE_SIZE);

  readonly periodOptions = [
    { id: '7d', key: 'VENDOR.EARN.PERIOD_7D' },
    { id: '30d', key: 'VENDOR.EARN.PERIOD_30D' },
    { id: '90d', key: 'VENDOR.EARN.PERIOD_90D' },
    { id: 'all', key: 'VENDOR.EARN.PERIOD_ALL' },
  ] as const;

  readonly bucketOptions: Array<{ id: EarningBucket | 'all'; key: string }> = [
    { id: 'all', key: 'VENDOR.EARN.FILTER_ALL' },
    { id: 'available', key: 'VENDOR.EARN.FILTER_AVAILABLE' },
    { id: 'pending', key: 'VENDOR.EARN.FILTER_PENDING' },
  ];

  readonly chartOptions: Array<{ id: 'net' | 'gross'; key: string }> = [
    { id: 'net', key: 'VENDOR.DASH.NET' },
    { id: 'gross', key: 'VENDOR.DASH.GROSS' },
  ];

  private periodRange(p: EarningsPeriodId, now = new Date()): { from: Date; to: Date; days: number | null } {
    const end = new Date(now.getTime() + DAY);
    if (p === 'all') return { from: new Date(0), to: end, days: null };
    const days = p === '7d' ? 7 : p === '90d' ? 90 : 30;
    return { from: new Date(now.getTime() - days * DAY), to: end, days };
  }

  readonly periodRows = computed<EarningRow[]>(() => {
    const { from, to } = this.periodRange(this.period());
    return (this.data()?.rows || []).filter((r) => {
      const t = new Date(r.date).getTime();
      return t >= from.getTime() && t < to.getTime();
    });
  });

  readonly filteredRows = computed<EarningRow[]>(() => {
    const q = this.search().trim().toLowerCase();
    const b = this.bucketFilter();
    return this.periodRows().filter((r) =>
      (b === 'all' || r.bucket === b) &&
      (!q || r.customerName.toLowerCase().includes(q) || r.vehicleName.toLowerCase().includes(q)));
  });

  readonly totals = computed(() => {
    const rows = this.periodRows();
    return {
      net: round2(rows.reduce((s, r) => s + r.net, 0)),
      gross: round2(rows.reduce((s, r) => s + r.gross, 0)),
      commission: round2(rows.reduce((s, r) => s + r.commission, 0)),
      trips: rows.length,
    };
  });

  readonly netTrend = computed<number | null>(() => {
    const { days } = this.periodRange(this.period());
    if (!days) return null;
    const now = Date.now();
    const curFrom = now - days * DAY;
    const prevNet = round2((this.data()?.rows || [])
      .filter((r) => { const t = new Date(r.date).getTime(); return t >= curFrom - days * DAY && t < curFrom; })
      .reduce((s, r) => s + r.net, 0));
    if (prevNet <= 0) return null;
    return Math.round(((this.totals().net - prevNet) / prevNet) * 100);
  });

  readonly chartBuckets = computed<ChartBucket[]>(() => this.buildBuckets(this.periodRows()));

  readonly chartMax = computed(() => {
    const key = this.chartMode();
    return Math.max(1, ...this.chartBuckets().map((b) => b[key])) * 1.1;
  });

  readonly chartTotal = computed(() => {
    const key = this.chartMode();
    return round2(this.chartBuckets().reduce((s, b) => s + b[key], 0));
  });

  readonly topVehicles = computed<TopEarningVehicle[]>(() => {
    const map = new Map<string, TopEarningVehicle>();
    for (const r of this.periodRows()) {
      if (r.bucket !== 'available') continue;
      const existing = map.get(r.vehicleName);
      if (existing) { existing.trips += 1; existing.net = round2(existing.net + r.net); }
      else map.set(r.vehicleName, { id: r.vehicleName, name: r.vehicleName, image: r.vehicleImage || '', trips: 1, net: r.net });
    }
    return [...map.values()].sort((a, b) => b.net - a.net).slice(0, 5);
  });

  readonly visibleRows = computed(() => this.filteredRows().slice(0, this.visibleCount()));

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.observable().subscribe({
      next: (data) => { this.data.set(data); this.loading.set(false); },
      error: () => { this.error.set('VENDOR.EARN.ERROR_DESC'); this.loading.set(false); },
    });
  }

  private observable(): Observable<EarningsData> {
    if (environment.useMocks) return of(this.mapResponse(EARNINGS_MOCK, EARNINGS_MOCK.store)).pipe(delay(450));
    return forkJoin({ earnRes: this.vendor.getEarnings(), storeRes: this.vendor.getMyStore() }).pipe(
      map((res) => this.mapResponse(res.earnRes || {}, res.storeRes?.store || {})));
  }

  setPeriod(p: EarningsPeriodId): void { if (this.period() !== p) { this.period.set(p); this.visibleCount.set(PAGE_SIZE); } }
  setChartMode(m: 'net' | 'gross'): void { this.chartMode.set(m); }
  setBucket(b: EarningBucket | 'all'): void { this.bucketFilter.set(b); this.visibleCount.set(PAGE_SIZE); }
  onSearch(v: string): void { this.search.set(v); this.visibleCount.set(PAGE_SIZE); }
  showMore(): void { this.visibleCount.update((n) => n + PAGE_SIZE); }
  barHeight(v: number): string { return `${Math.max(2, Math.round((v / this.chartMax()) * 100))}%`; }
  bucketTitle(b: ChartBucket): string { return `${b.label}: ${this.moneyLabel(this.chartMode() === 'net' ? b.net : b.gross)}`; }
  moneyLabel(v: number): string { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v); }
  initials(name: string): string { return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); }

  methodLabel(method: string): string {
    return method === 'online' ? 'VENDOR.EARN.METHOD_ONLINE'
      : method === 'pay_at_store' ? 'VENDOR.EARN.METHOD_PAY_AT_STORE' : 'VENDOR.EARN.COL_METHOD';
  }

  exportCsv(): void {
    const rows = this.filteredRows();
    if (!rows.length) return;
    const esc = (v: string | number): string => `"${String(v).replace(/"/g, '""')}"`;
    const headers = ['COL_DATE', 'COL_CUSTOMER', 'COL_VEHICLE', 'COL_GROSS', 'COL_COMMISSION', 'COL_NET', 'COL_METHOD', 'COL_BUCKET', 'REFUNDED', 'COL_STATUS']
      .map((k) => this.lang.instant(`VENDOR.EARN.${k}`));
    const lines = [headers.map(esc).join(','),
      ...rows.map((r) => [r.date.slice(0, 10), r.customerName, r.vehicleName, r.gross, r.commission, r.net, r.paymentMethod, r.bucket, r.refunded, r.status].map(esc).join(','))];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `earnings-${this.period()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private buildBuckets(rows: EarningRow[]): ChartBucket[] {
    if (!rows.length) return [];
    const p = this.period();
    const now = new Date();
    const sum = (from: Date, to: Date) => ({
      net: round2(rows.filter((r) => { const t = new Date(r.date).getTime(); return t >= from.getTime() && t < to.getTime(); }).reduce((s, r) => s + r.net, 0)),
      gross: round2(rows.filter((r) => { const t = new Date(r.date).getTime(); return t >= from.getTime() && t < to.getTime(); }).reduce((s, r) => s + r.gross, 0)),
    });
    if (p === 'all') {
      const byMonth = new Map<string, { net: number; gross: number; date: Date }>();
      for (const r of rows) {
        const d = new Date(r.date);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const cur = byMonth.get(key) || { net: 0, gross: 0, date: new Date(d.getFullYear(), d.getMonth(), 1) };
        cur.net = round2(cur.net + r.net);
        cur.gross = round2(cur.gross + r.gross);
        byMonth.set(key, cur);
      }
      return [...byMonth.entries()].sort((a, b) => a[1].date.getTime() - b[1].date.getTime()).slice(-12)
        .map(([key, v]) => ({ key, label: this.monthShort(v.date), date: v.date.toISOString(), net: v.net, gross: v.gross }));
    }
    if (p === '90d') {
      const buckets: ChartBucket[] = [];
      for (let i = 12; i >= 0; i--) {
        const to = new Date(now.getTime() - i * 7 * DAY);
        const from = new Date(to.getTime() - 7 * DAY);
        buckets.push({ key: from.toISOString(), label: this.dayShort(from), date: from.toISOString(), ...sum(from, to) });
      }
      return buckets;
    }
    const days = p === '7d' ? 7 : 30;
    const buckets: ChartBucket[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * DAY);
      const from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      buckets.push({ key: from.toISOString(), label: this.dayShort(from), date: from.toISOString(), ...sum(from, new Date(from.getTime() + DAY)) });
    }
    return buckets;
  }

  private mapResponse(res: any, rawStore: any): EarningsData {
    const store = this.storeSummary(rawStore);
    const balance = res?.balance || {};
    return {
      balance: {
        available: round2(Number(balance.available) || 0),
        pending: round2(Number(balance.pending) || 0),
        paidOut: round2(Number(balance.paidOut) || 0),
        commission: round2(Number(balance.commission) || 0),
        currency: String(balance.currency || 'USD'),
      },
      source: res?.source === 'ledger' ? 'ledger' : 'bookings',
      rows: (res?.rows || []).map((r: any) => ({
        id: String(r.id || ''), date: r.date || new Date(0).toISOString(),
        customerName: String(r.customerName || 'Customer'), vehicleName: String(r.vehicleName || 'Vehicle'),
        vehicleImage: String(r.vehicleImage || ''), gross: round2(Number(r.gross) || 0),
        commission: round2(Number(r.commission) || 0), net: round2(Number(r.net) || 0),
        refunded: round2(Number(r.refunded) || 0), status: String(r.status || ''),
        paymentStatus: String(r.paymentStatus || ''), paymentMethod: String(r.paymentMethod || ''),
        bucket: r.bucket === 'pending' ? 'pending' : 'available',
      })).sort((a: EarningRow, b: EarningRow) => new Date(b.date).getTime() - new Date(a.date).getTime()),
      payouts: (res?.payouts || []).map((p: any) => ({
        id: String(p.id || ''), date: p.date || new Date(0).toISOString(),
        amount: round2(Number(p.amount) || 0), description: String(p.description || ''),
      })),
      store,
    };
  }

  private storeSummary(rawStore: any): EarningsStoreSummary {
    const accountNumber = String(rawStore?.bankDetails?.accountNumber || '');
    const bankName = String(rawStore?.bankDetails?.bankName || '');
    return {
      name: String(rawStore?.name || ''),
      commissionRate: Number(rawStore?.commissionRate ?? 10) || 0,
      payoutReady: !!(rawStore?.stripeChargesEnabled || rawStore?.stripeAccountId || accountNumber),
      payoutMethodLabel: accountNumber
        ? `${bankName ? bankName + ' ' : ''}•••• ${accountNumber.slice(-4)}`
        : rawStore?.stripeAccountId || rawStore?.stripeChargesEnabled ? 'Stripe Connect' : '',
    };
  }

  private dayShort(d: Date): string { return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(d); }
  private monthShort(d: Date): string { return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(d); }
}
