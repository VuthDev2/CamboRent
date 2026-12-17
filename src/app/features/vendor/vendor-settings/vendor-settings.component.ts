import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { VendorService } from '../../../core/services/vendor.service';
import { ToastService } from '../../../shared/ui/toast.service';
import { StatusChipComponent } from '../../../shared/ui/status-chip.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { environment } from '../../../../environments/environment';

export type SectionId = 'profile' | 'visuals' | 'contact' | 'rules' | 'bank';
export type SectionState = 'complete' | 'incomplete' | 'error' | 'unsaved';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// A bare domain (mystore.com) or a full URL (https://mystore.com/path).
const WEBSITE_RE = /^([a-z][a-z0-9+.-]*:\/\/)?[^\s/$.?#]+\.[^\s/]{2,}(\/\S*)?$/i;

function websiteState(value: string | undefined): string {
  const site = (value || '').trim();
  return site && !WEBSITE_RE.test(site) ? 'invalid' : '';
}
// Phone numbers, email addresses and links are not allowed in the public description.
const CONTACT_INFO_RE = /(https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{7,}\d/;

@Component({
  selector: 'app-vendor-settings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    StatusChipComponent,
    SkeletonComponent,
    PageHeaderComponent,
    DatePipe,
  ],
  templateUrl: './vendor-settings.component.html',
  styleUrl: './vendor-settings.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorSettingsComponent implements OnInit, OnDestroy {
  private readonly vendorService = inject(VendorService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly titleService = inject(Title);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);

  readonly sections: { id: SectionId; icon: string; labelKey: string; subKey: string }[] = [
    { id: 'profile', icon: 'store', labelKey: 'VENDOR.SETS.PROFILE', subKey: 'VENDOR.SETS.PROFILE_SUB' },
    { id: 'visuals', icon: 'image', labelKey: 'VENDOR.SETS.VISUALS', subKey: 'VENDOR.SETS.VISUALS_SUB' },
    { id: 'contact', icon: 'contact_mail', labelKey: 'VENDOR.SETS.CONTACT', subKey: 'VENDOR.SETS.CONTACT_SUB' },
    { id: 'rules', icon: 'policy', labelKey: 'VENDOR.SETS.RULES', subKey: 'VENDOR.SETS.RULES_SUB' },
    { id: 'bank', icon: 'account_balance', labelKey: 'VENDOR.SETS.BANK', subKey: 'VENDOR.SETS.BANK_SUB' },
  ];

  readonly activeSection = signal<SectionId>('profile');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly onboardingLoading = signal(false);
  readonly lastSavedAt = signal<Date | null>(null);
  readonly copied = signal(false);
  readonly leaveDialog = signal(false);
  readonly conflictDialog = signal(false);

  readonly policies = [
    { id: 'flexible', noteKey: 'VENDOR.SETS.POLICY_FLEXIBLE_NOTE' },
    { id: 'moderate', noteKey: 'VENDOR.SETS.POLICY_MODERATE_NOTE' },
    { id: 'strict', noteKey: 'VENDOR.SETS.POLICY_STRICT_NOTE' },
  ];
  readonly storeStatus = computed(() => this.store().status || 'draft');
  readonly canViewStore = computed(() => this.storeStatus() === 'approved');
  readonly descriptionMax = 600;
  readonly descriptionMin = 50;
  readonly descriptionLength = computed(() => (this.store().description || '').length);

  readonly error = signal('');
  readonly successMsg = signal('');
  readonly serverErrors = signal<Record<string, string>>({});

  readonly store = signal<any>({
    name: '',
    description: '',
    logo: '',
    coverImage: '',
    location: { address: '', city: '' },
    contactInfo: { phone: '', email: '', website: '' },
    bankDetails: { bankName: '', accountName: '', accountNumber: '' },
    cancellationPolicy: 'moderate',
    responseWindowHours: 12,
    paymentWindowHours: 2,
    commissionRate: 10,
  });

  /** Snapshot of the last saved store. Dirty state is derived from it. */
  readonly saved = signal<any>(null);
  private leaveResolver: ((leave: boolean) => void) | null = null;
  private copyTimer?: number;

  private readonly sectionFields: Record<SectionId, (s: any) => unknown> = {
    profile: (s) => ({ name: s.name, description: s.description }),
    visuals: (s) => ({ logo: s.logo, coverImage: s.coverImage }),
    contact: (s) => ({
      email: s.contactInfo?.email,
      phone: s.contactInfo?.phone,
      website: s.contactInfo?.website,
      address: s.location?.address,
      city: s.location?.city,
    }),
    rules: (s) => ({
      cancellationPolicy: s.cancellationPolicy,
      responseWindowHours: s.responseWindowHours,
      paymentWindowHours: s.paymentWindowHours,
    }),
    bank: (s) => ({ bankDetails: s.bankDetails }),
  };

  readonly issues = computed(() => {
    const s = this.store();
    const name = (s.name || '').trim();
    const email = (s.contactInfo?.email || '').trim();
    const description = (s.description || '').trim();
    return {
      name: !name ? 'required' : name.length < 3 ? 'short' : name.length > 60 ? 'long' : '',
      email: email && !EMAIL_RE.test(email) ? 'invalid' : '',
      website: websiteState(s.contactInfo?.website),
      description: description && CONTACT_INFO_RE.test(description) ? 'contact' : '',
    };
  });

  readonly hasBlockingErrors = computed(
    () =>
      !!(this.issues().name || this.issues().email || this.issues().website || this.issues().description) ||
      Object.keys(this.serverErrors()).length > 0,
  );

  readonly dirtySections = computed(() => {
    const saved = this.saved();
    const current = this.store();
    const dirty = new Set<SectionId>();
    if (!saved) return dirty;
    for (const section of this.sections) {
      const read = this.sectionFields[section.id];
      if (JSON.stringify(read(current)) !== JSON.stringify(read(saved))) dirty.add(section.id);
    }
    return dirty;
  });

  readonly dirty = computed(() => this.dirtySections().size > 0);

  readonly saveDisabled = computed(
    () => this.saving() || !this.dirty() || this.hasBlockingErrors(),
  );

  readonly saveDisabledReason = computed(() => {
    if (this.saving() || !this.saveDisabled()) return '';
    if (!this.dirty()) return 'VENDOR.SETS.NO_CHANGES';
    return this.hasBlockingErrors() ? 'VENDOR.SETS.FIX_ERRORS' : '';
  });

  private readonly completionChecks: {
    labelKey: string;
    section: SectionId;
    done: (s: any) => boolean;
  }[] = [
    { labelKey: 'VENDOR.SETS.NEXT_NAME', section: 'profile', done: (s) => (s.name || '').trim().length >= 3 },
    {
      labelKey: 'VENDOR.SETS.NEXT_DESCRIPTION',
      section: 'profile',
      done: (s) => (s.description || '').trim().length >= this.descriptionMin,
    },
    { labelKey: 'VENDOR.SETS.NEXT_LOGO', section: 'visuals', done: (s) => !!s.logo },
    { labelKey: 'VENDOR.SETS.NEXT_COVER', section: 'visuals', done: (s) => !!s.coverImage },
    { labelKey: 'VENDOR.SETS.NEXT_EMAIL', section: 'contact', done: (s) => !!s.contactInfo?.email },
    { labelKey: 'VENDOR.SETS.NEXT_PHONE', section: 'contact', done: (s) => !!s.contactInfo?.phone },
    { labelKey: 'VENDOR.SETS.NEXT_ADDRESS', section: 'contact', done: (s) => !!s.location?.address },
    { labelKey: 'VENDOR.SETS.NEXT_CITY', section: 'contact', done: (s) => !!s.location?.city },
    {
      labelKey: 'VENDOR.SETS.NEXT_PAYOUT',
      section: 'bank',
      done: (s) => !!s.stripeChargesEnabled,
    },
  ];

  readonly completion = computed(() => {
    const s = this.store();
    const done = this.completionChecks.filter((check) => check.done(s)).length;
    const next = this.completionChecks.find((check) => !check.done(s)) ?? null;
    return {
      percent: Math.round((done / this.completionChecks.length) * 100),
      next,
    };
  });

  readonly storeUrl = computed(() => {
    const slug = this.store().slug;
    if (!slug) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/store/${slug}`;
  });

  readonly requestChangeUrl = computed(() => {
    const subject = `Store URL change request: ${this.store().slug || ''}`;
    return `mailto:support@camborent.com?subject=${encodeURIComponent(subject)}`;
  });

  private readonly langSub = this.translate.onLangChange.subscribe(() => this.applyTitle());

  ngOnInit() {
    this.route.paramMap.subscribe((params) => {
      const section = params.get('section') as SectionId | null;
      if (!section || !this.sections.some((item) => item.id === section)) {
        this.router.navigate(['/vendor/settings', 'profile'], { replaceUrl: true });
        return;
      }
      this.activeSection.set(section);
      this.applyTitle();
    });

    this.route.queryParams.subscribe((params) => {
      if (params['stripe'] === 'success') {
        this.successMsg.set('VENDOR.SETS.STRIPE_LINKED');
        this.goToSection('bank');
      } else if (params['stripe'] === 'refresh') {
        this.error.set('VENDOR.SETS.STRIPE_INTERRUPTED');
        this.goToSection('bank');
      }
    });

    this.loadStore();
  }

  ngOnDestroy() {
    this.langSub.unsubscribe();
    this.leaveResolver?.(true);
  }

  private applyTitle(): void {
    const section = this.sections.find((item) => item.id === this.activeSection());
    const app = this.translate.instant('VENDOR.SETS.TITLE');
    const part = section ? this.translate.instant(section.labelKey) : '';
    this.titleService.setTitle(`${app} · ${part} · Cambo Rent`);
  }

  loadStore() {
    this.loading.set(true);
    this.error.set('');
    this.serverErrors.set({});
    this.vendorService.getMyStore().subscribe({
      next: (res) => {
        this.applyStore(res.store);
        this.saved.set(this.snapshot(this.store()));
        this.lastSavedAt.set(new Date());
        this.loading.set(false);
      },
      error: (err) => {
        console.error(err);
        this.error.set('VENDOR.SETS.LOAD_FAIL');
        this.loading.set(false);
      },
    });
  }

  private applyStore(s: any): void {
    this.store.set({
      ...s,
      location: s.location || { address: '', city: '' },
      contactInfo: s.contactInfo || { phone: '', email: '' },
      bankDetails: s.bankDetails || { bankName: '', accountName: '', accountNumber: '' },
    });
  }

  private snapshot(value: any): any {
    return JSON.parse(JSON.stringify(value));
  }

  goToSection(id: SectionId): void {
    this.router.navigate(['/vendor/settings', id], { queryParams: {} });
  }

  tabState(id: SectionId): SectionState {
    // Errors block saving, so they matter more than an unsaved dot.
    if (this.sectionHasError(id)) return 'error';
    if (this.dirtySections().has(id)) return 'unsaved';
    return this.sectionComplete()[id] ? 'complete' : 'incomplete';
  }

  stateLabelKey(id: SectionId): string {
    const map: Record<SectionState, string> = {
      complete: 'VENDOR.SETS.STATE_COMPLETE',
      incomplete: 'VENDOR.SETS.STATE_INCOMPLETE',
      error: 'VENDOR.SETS.STATE_ERROR',
      unsaved: 'VENDOR.SETS.STATE_UNSAVED',
    };
    return map[this.tabState(id)];
  }

  private sectionHasError(id: SectionId): boolean {
    const issues = this.issues();
    const paths = Object.keys(this.serverErrors());
    if (id === 'profile') {
      return !!(issues.name || issues.description) || paths.some((p) => p === 'name' || p === 'description');
    }
    if (id === 'contact') {
      return !!issues.email || paths.some((p) => p.startsWith('contactInfo.'));
    }
    return false;
  }

  private sectionComplete(): Record<SectionId, boolean> {
    const s = this.store();
    return {
      profile: (s.name || '').trim().length >= 3 && (s.description || '').trim().length >= this.descriptionMin,
      visuals: !!s.logo && !!s.coverImage,
      contact: !!(s.contactInfo?.email && s.contactInfo?.phone && s.location?.address && s.location?.city),
      rules: true,
      bank: !!s.stripeChargesEnabled,
    };
  }

  issueMessageKey(field: 'name' | 'email' | 'website' | 'description'): string | null {
    const issue = this.issues()[field];
    if (issue === 'required') return 'VENDOR.SETS.NAME_REQUIRED';
    if (issue === 'short') return 'VENDOR.SETS.NAME_SHORT';
    if (issue === 'long') return 'VENDOR.SETS.NAME_LONG';
    if (issue === 'invalid') {
      return field === 'website' ? 'VENDOR.SETS.WEBSITE_INVALID' : 'VENDOR.SETS.EMAIL_INVALID';
    }
    if (issue === 'contact') return 'VENDOR.SETS.DESC_CONTACT';
    return null;
  }

  serverError(path: string): string | null {
    return this.serverErrors()[path] || null;
  }

  patchField(key: string, value: unknown): void {
    this.serverErrors.set({});
    this.store.set({ ...this.store(), [key]: value });
  }

  /** Directions link for the store location. Empty until an address or city exists. */
  readonly mapUrl = computed(() => {
    const s = this.store();
    const query = [s.location?.address, s.location?.city].filter(Boolean).join(', ').trim();
    return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : '';
  });

  /** Website shown without its protocol, the way a customer reads it. */
  readonly websiteLabel = computed(() =>
    (this.store().contactInfo?.website || '').trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/\/$/, ''),
  );

  readonly hasContactDetails = computed(() => {
    const s = this.store();
    return !!(s.contactInfo?.phone || s.contactInfo?.email || s.contactInfo?.website || s.location?.address || s.location?.city);
  });

  patchContact(key: string, value: unknown): void {
    this.serverErrors.set({});
    this.store.set({ ...this.store(), contactInfo: { ...this.store().contactInfo, [key]: value } });
  }

  patchLocation(key: string, value: unknown): void {
    this.serverErrors.set({});
    this.store.set({ ...this.store(), location: { ...this.store().location, [key]: value } });
  }

  setCancellationPolicy(policy: string) {
    this.store.set({ ...this.store(), cancellationPolicy: policy });
  }

  discardChanges(): void {
    const saved = this.saved();
    if (!saved) return;
    this.store.set(this.snapshot(saved));
    this.serverErrors.set({});
    this.successMsg.set('');
    this.error.set('');
  }

  saveSettings() {
    if (this.saveDisabled()) return;
    this.saving.set(true);
    this.error.set('');
    this.successMsg.set('');
    this.serverErrors.set({});

    this.vendorService.updateMyStore(this.store()).subscribe({
      next: (res) => {
        this.applyStore(res.store);
        this.saved.set(this.snapshot(this.store()));
        this.lastSavedAt.set(new Date());
        this.saving.set(false);
        this.toast.success(this.translate.instant('VENDOR.SETS.SAVED'));
      },
      error: (err) => {
        this.saving.set(false);
        if (err.status === 409) {
          this.conflictDialog.set(true);
          return;
        }
        this.applyServerErrors(err);
        this.error.set(err.error?.message || 'VENDOR.SETS.SAVE_FAILED');
        this.focusFirstError();
      },
    });
  }

  private applyServerErrors(err: any): void {
    const list: { path?: string; msg?: string }[] = err.error?.errors || [];
    const mapped: Record<string, string> = {};
    for (const item of list) {
      if (item.path && item.msg) mapped[item.path] = item.msg;
    }
    this.serverErrors.set(mapped);
  }

  private focusFirstError(): void {
    if (typeof document === 'undefined') return;
    const server = this.serverErrors();
    const issues = this.issues();
    const order: [string, string][] = [
      ['store-name', 'name'],
      ['store-description', 'description'],
      ['store-email', 'contactInfo.email'],
      ['store-website', 'contactInfo.website'],
    ];
    const match =
      order.find(([, key]) => server[key]) ||
      (issues.name ? order[0] : issues.description ? order[1] : issues.email ? order[2] : order[0]);
    document.getElementById(match[0])?.focus();
  }

  closeConflict(): void {
    this.conflictDialog.set(false);
  }

  reloadLatest(): void {
    this.conflictDialog.set(false);
    this.loadStore();
  }

  overwriteWithMine(): void {
    this.conflictDialog.set(false);
    this.saving.set(true);
    this.vendorService.updateMyStore(this.store()).subscribe({
      next: (res) => {
        this.applyStore(res.store);
        this.saved.set(this.snapshot(this.store()));
        this.lastSavedAt.set(new Date());
        this.saving.set(false);
        this.toast.success(this.translate.instant('VENDOR.SETS.SAVED'));
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message || 'VENDOR.SETS.SAVE_FAILED');
      },
    });
  }

  copyStoreUrl(): void {
    const url = this.storeUrl();
    if (!url || typeof window === 'undefined') return;
    const done = () => {
      this.copied.set(true);
      window.clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => this.copied.set(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => {});
      return;
    }
    const input = document.getElementById('store-url') as HTMLInputElement | null;
    input?.select();
    done();
  }

  startStripeOnboarding() {
    this.onboardingLoading.set(true);
    this.error.set('');
    this.http.post<{ url: string }>(`${environment.apiUrl}/stores/onboarding-link`, {}).subscribe({
      next: (res) => {
        window.location.href = res.url;
      },
      error: (err) => {
        console.error(err);
        this.error.set(err.error?.message || 'VENDOR.SETS.STRIPE_FAILED');
        this.onboardingLoading.set(false);
      },
    });
  }

  /** Route guard: warn before leaving the settings area with unsaved work. */
  canDeactivate(nextUrl?: string): boolean | Promise<boolean> {
    // Moving between settings sections keeps the edits, so only warn on exit.
    if (nextUrl && this.isSettingsUrl(nextUrl)) return true;
    if (!this.dirty() || this.saving()) return true;
    this.leaveDialog.set(true);
    setTimeout(() => document.getElementById('leave-stay')?.focus());
    return new Promise<boolean>((resolve) => {
      this.leaveResolver = resolve;
    });
  }

  private isSettingsUrl(url: string): boolean {
    try {
      const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
      return new URL(url, base).pathname.startsWith('/vendor/settings');
    } catch {
      return false;
    }
  }

  confirmLeave(): void {
    this.leaveDialog.set(false);
    const resolve = this.leaveResolver;
    this.leaveResolver = null;
    resolve?.(true);
  }

  cancelLeave(): void {
    this.leaveDialog.set(false);
    const resolve = this.leaveResolver;
    this.leaveResolver = null;
    resolve?.(false);
  }

  @HostListener('window:beforeunload', ['$event'])
  warnOnUnload(event: BeforeUnloadEvent): void {
    if (!this.dirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }
}
