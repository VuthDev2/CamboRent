import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { VendorService } from '../../core/services/vendor.service';

interface PaletteItem {
  label?: string;
  labelKey?: string;
  sub?: string;
  icon: string;
  path: string;
}

interface PaletteGroup {
  labelKey: string;
  items: PaletteItem[];
}

const QUICK_ACTIONS: PaletteItem[] = [
  { labelKey: 'LAYOUT.COMMAND_NEW_VEHICLE', icon: 'add_circle', path: '/vendor/vehicles' },
  { labelKey: 'LAYOUT.COMMAND_OPEN_BOOKINGS', icon: 'receipt_long', path: '/vendor/bookings' },
  { labelKey: 'LAYOUT.COMMAND_CREATE_PROMOTION', icon: 'local_offer', path: '/vendor/promotions' },
  { labelKey: 'LAYOUT.COMMAND_OPEN_SETTINGS', icon: 'settings', path: '/vendor/settings' },
];

@Component({
  selector: 'v-command-palette',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[2000] flex items-start justify-center pt-[10vh] px-4" (click)="close()">
        <div class="absolute inset-0" style="background: rgba(15, 23, 42, 0.55)" aria-hidden="true"></div>

        <div
          class="relative w-full max-w-xl rounded-xl border shadow-2xl overflow-hidden"
          style="background: var(--v-surface); border-color: var(--v-border)"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center gap-3 px-4 border-b" style="border-color: var(--v-border)">
            <span class="material-symbols-outlined" style="color: var(--v-text-subtle); font-size: 20px" aria-hidden="true">search</span>
            <input
              #searchInput
              type="text"
              class="flex-1 h-12 bg-transparent border-none outline-none text-[14px]"
              style="color: var(--v-text)"
              [placeholder]="'LAYOUT.COMMAND_PLACEHOLDER' | translate"
              [value]="query()"
              (input)="onQuery($event)"
              (keydown)="onKeydown($event)"
              aria-label="Search"
            />
            <kbd class="text-[10px] font-bold px-1.5 py-0.5 rounded border" style="border-color: var(--v-border-strong); color: var(--v-text-subtle)">ESC</kbd>
          </div>

          <div class="max-h-[60vh] overflow-y-auto p-2">
            @if (loading()) {
              <p class="px-3 py-6 text-center text-[13px]" style="color: var(--v-text-subtle)">…</p>
            } @else {
              @for (group of groups(); track group.labelKey) {
                <p class="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.12em]" style="color: var(--v-text-subtle)">
                  {{ group.labelKey | translate }}
                </p>
                @for (item of group.items; track item.path + (item.label || item.labelKey); let i = $index) {
                  <button
                    type="button"
                    class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left"
                    [style.background]="flatIndex(group, i) === activeIndex() ? 'var(--v-surface-3)' : 'transparent'"
                    (mouseenter)="activeIndex.set(flatIndex(group, i))"
                    (click)="go(item)"
                  >
                    <span class="material-symbols-outlined" style="font-size: 19px; color: var(--v-text-subtle)" aria-hidden="true">{{ item.icon }}</span>
                    <span class="min-w-0 flex-1">
                      <span class="block text-[13.5px] font-semibold truncate" style="color: var(--v-text)">
                        {{ item.labelKey ? (item.labelKey | translate) : item.label }}
                      </span>
                      @if (item.sub) {
                        <span class="block text-[11.5px] truncate" style="color: var(--v-text-subtle)">{{ item.sub }}</span>
                      }
                    </span>
                  </button>
                }
              } @empty {
                <p class="px-3 py-8 text-center text-[13px]" style="color: var(--v-text-subtle)">
                  {{ 'VENDOR.COMMON.NO_RESULTS' | translate }}
                </p>
              }
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class CommandPaletteComponent {
  private readonly router = inject(Router);
  private readonly vendorService = inject(VendorService);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly open = model(false);
  readonly query = signal('');
  readonly loading = signal(false);
  readonly activeIndex = signal(0);

  private readonly vehicles = signal<any[]>([]);
  private readonly bookings = signal<any[]>([]);
  private readonly customers = signal<any[]>([]);
  private loaded = false;

  constructor() {
    effect(() => {
      if (this.open() && !this.loaded) {
        this.loadData();
      }
      if (this.open()) {
        this.query.set('');
        this.activeIndex.set(0);
        queueMicrotask(() => this.searchInput()?.nativeElement.focus());
      }
    });
  }

  private loadData(): void {
    this.loading.set(true);
    forkJoin({
      vehicles: this.vendorService.getVehicles().pipe(catchError(() => of({ vehicles: [] }))),
      bookings: this.vendorService.getBookings().pipe(catchError(() => of({ bookings: [] }))),
      customers: this.vendorService.getCustomers().pipe(catchError(() => of({ customers: [] }))),
    }).subscribe((res) => {
      this.vehicles.set(res.vehicles?.vehicles || []);
      this.bookings.set(res.bookings?.bookings || []);
      this.customers.set(res.customers?.customers || res.customers?.users || []);
      this.loaded = true;
      this.loading.set(false);
    });
  }

  onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.activeIndex.set(0);
  }

  groups(): PaletteGroup[] {
    const q = this.query().trim().toLowerCase();

    if (!q) {
      return [{ labelKey: 'LAYOUT.COMMAND_QUICK_ACTIONS', items: QUICK_ACTIONS }];
    }

    const vehicles = this.vehicles()
      .filter((v) => `${v.brand} ${v.model} ${v.name} ${v.licensePlate || ''}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map<PaletteItem>((v) => ({
        label: `${v.brand} ${v.model}`,
        sub: [v.licensePlate, v.location].filter(Boolean).join(' · '),
        icon: 'directions_car',
        path: '/vendor/vehicles',
      }));

    const bookings = this.bookings()
      .filter((b) => `${b._id} ${b.userId?.name || ''} ${b.vehicleId?.name || ''}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map<PaletteItem>((b) => ({
        label: `#${String(b._id).slice(-6).toUpperCase()}`,
        sub: [b.userId?.name, b.vehicleId?.name].filter(Boolean).join(' · '),
        icon: 'receipt_long',
        path: `/vendor/bookings`,
      }));

    const customers = this.customers()
      .filter((c) => `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map<PaletteItem>((c) => ({
        label: c.name,
        sub: c.phone || c.email || '',
        icon: 'person',
        path: '/vendor/customers',
      }));

    return [
      { labelKey: 'LAYOUT.VEHICLES', items: vehicles },
      { labelKey: 'LAYOUT.BOOKINGS', items: bookings },
      { labelKey: 'LAYOUT.CUSTOMERS', items: customers },
    ].filter((group) => group.items.length > 0);
  }

  flatIndex(group: PaletteGroup, index: number): number {
    let start = 0;
    for (const g of this.groups()) {
      if (g.labelKey === group.labelKey) return start + index;
      start += g.items.length;
    }
    return index;
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.close();
      return;
    }

    const count = this.groups().reduce((total, group) => total + group.items.length, 0);
    if (!count) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.update((index) => (index + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.update((index) => (index - 1 + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = this.groups().flatMap((group) => group.items)[this.activeIndex()];
      if (item) this.go(item);
    }
  }

  go(item: PaletteItem): void {
    this.close();
    this.router.navigate([item.path]);
  }

  close(): void {
    this.open.set(false);
  }
}
