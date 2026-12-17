import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { StatCardComponent } from '../../shared/ui/stat-card.component';
import { StatusChipComponent } from '../../shared/ui/status-chip.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { TabsComponent, TabItem } from '../../shared/ui/tabs.component';
import { ToastHostComponent } from '../../shared/ui/toast-host.component';
import { ToastService } from '../../shared/ui/toast.service';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ThemeService } from '../../core/services/theme.service';
import { LanguageService } from '../../core/services/language.service';

@Component({
  selector: 'app-ui-kit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    PageHeaderComponent,
    StatCardComponent,
    StatusChipComponent,
    EmptyStateComponent,
    SkeletonComponent,
    TabsComponent,
    ToastHostComponent,
    MoneyPipe,
    AppDatePipe,
    RelativeTimePipe,
  ],
  template: `
    <div class="v-surface-page min-h-screen px-4 md:px-8 py-8">
      <div class="max-w-6xl mx-auto">
        <v-page-header title="VENDOR.UI_KIT.TITLE" description="VENDOR.UI_KIT.SUBTITLE">
          <button type="button" class="v-btn v-btn-secondary" (click)="toggleLang()">
            {{ lang.currentLang() === 'km' ? 'ខ្មែរ' : 'EN' }} | {{ lang.currentLang() === 'km' ? 'EN' : 'ខ្មែរ' }}
          </button>
          <button type="button" class="v-btn v-btn-secondary" (click)="theme.toggleTheme()">
            <span class="material-symbols-outlined" style="font-size: 18px" aria-hidden="true">
              {{ theme.isDark() ? 'light_mode' : 'dark_mode' }}
            </span>
            {{ (theme.isDark() ? 'VENDOR.COMMON.LIGHT_MODE' : 'VENDOR.COMMON.DARK_MODE') | translate }}
          </button>
        </v-page-header>

        <!-- Colors and type -->
        <section class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div class="v-card p-5">
            <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
              {{ 'VENDOR.UI_KIT.COLORS' | translate }}
            </h2>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
              @for (swatch of swatches; track swatch.name) {
                <div>
                  <div class="h-12 rounded-lg border" [style.background]="swatch.value" style="border-color: var(--v-border)"></div>
                  <p class="text-[12px] font-semibold mt-1.5 mb-0" style="color: var(--v-text)">{{ swatch.name }}</p>
                  <p class="text-[11px] m-0 v-tabular" style="color: var(--v-text-subtle)">{{ swatch.value }}</p>
                </div>
              }
            </div>
          </div>

          <div class="v-card p-5">
            <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
              {{ 'VENDOR.UI_KIT.TYPOGRAPHY' | translate }}
            </h2>
            <p class="text-[24px] leading-[32px] font-bold m-0" style="color: var(--v-text)">{{ 'VENDOR.UI_KIT.SAMPLE_TITLE' | translate }}</p>
            <p class="text-[18px] leading-[28px] font-semibold mt-2 mb-0" style="color: var(--v-text)">{{ 'VENDOR.UI_KIT.SAMPLE_SECTION' | translate }}</p>
            <p class="text-[14px] leading-[22px] mt-2 mb-0" style="color: var(--v-text-muted)">{{ 'VENDOR.UI_KIT.SAMPLE_BODY' | translate }} {{ 1250.5 | money }}</p>
            <p class="text-[12px] leading-[16px] mt-2 mb-0" style="color: var(--v-text-subtle)">{{ 'VENDOR.UI_KIT.SAMPLE_CAPTION' | translate }}</p>
            <p class="text-[14px] leading-[22px] mt-4 mb-0" style="color: var(--v-text)">{{ 'VENDOR.UI_KIT.KHMER_SAMPLE' | translate }}</p>
          </div>
        </section>

        <!-- Status chips -->
        <section class="v-card p-5 mb-4">
          <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
            {{ 'VENDOR.UI_KIT.STATUS' | translate }}
          </h2>
          <div class="flex flex-wrap gap-2">
            @for (status of statuses; track status) {
              <v-status-chip [status]="status" />
            }
          </div>
        </section>

        <!-- Stat cards -->
        <section class="mb-4">
          <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-3" style="color: var(--v-text)">
            {{ 'VENDOR.UI_KIT.STATS' | translate }}
          </h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <v-stat-card label="VENDOR.UI_KIT.STAT_NET" value="$1,284.50" hint="VENDOR.UI_KIT.STAT_HINT" icon="paid" link="/vendor/earnings" />
            <v-stat-card label="VENDOR.UI_KIT.STAT_ACTIVE" value="3" icon="directions_car" />
            <v-stat-card label="VENDOR.UI_KIT.STAT_UTIL" value="72%" [trend]="4.2" icon="trending_up" />
            <v-stat-card label="VENDOR.UI_KIT.STAT_RATING" value="4.8" icon="star" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-4">
            <v-stat-card label="VENDOR.UI_KIT.STAT_NET" [loading]="true" />
          </div>
        </section>

        <!-- Tabs -->
        <section class="v-card p-5 mb-4">
          <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-2" style="color: var(--v-text)">
            {{ 'VENDOR.UI_KIT.TABS' | translate }}
          </h2>
          <v-tabs [items]="tabs" [(active)]="activeTab" />
          <p class="text-[13px] mt-4 mb-0" style="color: var(--v-text-muted)">
            {{ 'VENDOR.UI_KIT.ACTIVE_TAB' | translate }}: <strong>{{ activeTab() }}</strong>
          </p>
        </section>

        <!-- Buttons and inputs -->
        <section class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div class="v-card p-5">
            <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
              {{ 'VENDOR.UI_KIT.BUTTONS' | translate }}
            </h2>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="v-btn v-btn-primary">{{ 'VENDOR.COMMON.SAVE' | translate }}</button>
              <button type="button" class="v-btn v-btn-secondary">{{ 'VENDOR.COMMON.CANCEL' | translate }}</button>
              <button type="button" class="v-btn v-btn-danger">{{ 'VENDOR.UI_KIT.DANGER' | translate }}</button>
              <button type="button" class="v-btn v-btn-secondary" disabled>{{ 'VENDOR.UI_KIT.DISABLED' | translate }}</button>
            </div>
          </div>

          <div class="v-card p-5">
            <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
              {{ 'VENDOR.UI_KIT.INPUTS' | translate }}
            </h2>
            <label class="v-label" for="ui-kit-name">{{ 'VENDOR.UI_KIT.LABEL_EXAMPLE' | translate }}</label>
            <input id="ui-kit-name" class="v-input" placeholder="Cambo Rent" />
            <p class="v-hint mt-1.5" style="margin-bottom: 0">{{ 'VENDOR.UI_KIT.HINT_EXAMPLE' | translate }}</p>
          </div>
        </section>

        <!-- Feedback -->
        <section class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div class="v-card p-5">
            <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
              {{ 'VENDOR.UI_KIT.FEEDBACK' | translate }}
            </h2>
            <button type="button" class="v-btn v-btn-primary" (click)="showToast()">
              {{ 'VENDOR.UI_KIT.SHOW_TOAST' | translate }}
            </button>
            <div class="mt-4">
              <p class="text-[12px] font-semibold uppercase tracking-wide mb-2" style="color: var(--v-text-subtle)">
                {{ 'VENDOR.UI_KIT.LOADING_BLOCK' | translate }}
              </p>
              <v-skeleton variant="line" width="70%" />
              <div class="h-2"></div>
              <v-skeleton variant="line" width="45%" />
            </div>
          </div>

          <div class="v-card">
            <v-empty-state
              icon="inbox"
              title="VENDOR.UI_KIT.EMPTY_TITLE"
              description="VENDOR.UI_KIT.EMPTY_DESC"
              actionLabel="VENDOR.COMMON.VIEW_ALL"
              actionLink="/stores"
            />
          </div>
        </section>

        <!-- Formats -->
        <section class="v-card p-5">
          <h2 class="text-[18px] leading-[28px] font-bold m-0 mb-4" style="color: var(--v-text)">
            {{ 'VENDOR.UI_KIT.MONEY' | translate }} · {{ 'VENDOR.UI_KIT.DATE' | translate }}
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]" style="color: var(--v-text)">
            <div>
              <p class="font-semibold m-0">{{ 'VENDOR.UI_KIT.MONEY' | translate }}</p>
              <p class="m-0 mt-1 v-tabular">{{ 1.5 | money }} · {{ 150 | money: 'USD' : true }}</p>
              <p class="m-0 mt-1 v-tabular">{{ 4000 | money: 'KHR' }}</p>
            </div>
            <div>
              <p class="font-semibold m-0">{{ 'VENDOR.UI_KIT.DATE' | translate }}</p>
              <p class="m-0 mt-1">{{ '2026-12-13T07:30:00Z' | appDate }}</p>
            </div>
            <div>
              <p class="font-semibold m-0">{{ 'VENDOR.UI_KIT.RELATIVE' | translate }}</p>
              <p class="m-0 mt-1">{{ relativeSample | relativeTime }}</p>
            </div>
          </div>
        </section>
      </div>

      <v-toast-host />
    </div>
  `,
})
export class UiKitComponent {
  readonly theme = inject(ThemeService);
  readonly lang = inject(LanguageService);
  private readonly toast = inject(ToastService);

  readonly activeTab = signal('overview');
  readonly tabs: TabItem[] = [
    { id: 'overview', label: 'VENDOR.UI_KIT.TAB_ONE' },
    { id: 'requests', label: 'VENDOR.UI_KIT.TAB_TWO', count: 3 },
    { id: 'completed', label: 'VENDOR.UI_KIT.TAB_THREE', count: 12 },
  ];

  readonly statuses = [
    'requested',
    'awaiting_payment',
    'confirmed',
    'active',
    'completed',
    'declined',
    'expired',
    'cancelled_by_customer',
    'cancelled_by_vendor',
    'no_show',
    'disputed',
  ];

  readonly swatches = [
    { name: 'Brand', value: 'var(--v-brand)' },
    { name: 'Accent', value: 'var(--v-accent)' },
    { name: 'Surface', value: 'var(--v-surface)' },
    { name: 'Page', value: 'var(--v-page)' },
    { name: 'Border', value: 'var(--v-border)' },
    { name: 'Muted text', value: 'var(--v-text-muted)' },
  ];

  // Fixed sample so the demo is stable.
  readonly relativeSample = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();

  toggleLang(): void {
    this.lang.switchLang(this.lang.currentLang() === 'km' ? 'en' : 'km');
  }

  showToast(): void {
    this.toast.success('Settings saved successfully.', {
      actionLabel: 'Undo',
      action: () => this.toast.info('Undo is only a demo here.'),
    });
  }
}
