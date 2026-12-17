import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { NotificationService } from '../../core/services/notification.service';
import { VendorService } from '../../core/services/vendor.service';
import { LanguageService } from '../../core/services/language.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { FeatureFlagsService } from '../../core/services/feature-flags.service';
import { CommandPaletteComponent } from '../../shared/ui/command-palette.component';
import { LanguageToggleComponent } from '../../shared/ui/language-toggle.component';

export interface VendorNavItem {
  path: string;
  icon: string;
  label: string;
  labelKey: string;
  badge?: () => number;
  badgeType?: 'warning' | 'info' | 'success';
}

export interface VendorNavSection {
  title: string;
  titleKey: string;
  items: VendorNavItem[];
}

@Component({
  selector: 'app-vendor-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    DatePipe,
    TranslatePipe,
    CommandPaletteComponent,
    LanguageToggleComponent,
  ],
  templateUrl: './vendor-layout.component.html',
  styleUrl: './vendor-layout.component.css',
})
export class VendorLayoutComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly notifications = inject(NotificationService);
  readonly lang = inject(LanguageService);
  readonly network = inject(NetworkStatusService);
  private readonly flags = inject(FeatureFlagsService);
  private readonly vendorService = inject(VendorService);
  private readonly router = inject(Router);

  sidebarOpen = signal(false);
  readonly sidebarCollapsed = signal(this.readCollapsedState());
  moreOpen = signal(false);
  profileMenuOpen = signal(false);
  notificationMenuOpen = signal(false);
  paletteOpen = signal(false);

  private readonly currentUrl = signal('');

  // Store-scoped badges and details.
  readonly pendingBookingsCount = signal(0);
  readonly unreadMessagesCount = signal(0);
  readonly storeInfo = signal<any>(null);

  readonly pageTitle = computed(() => {
    const match = this.allNavItems.find((item) => this.currentUrl().startsWith(item.path));
    if (!match) return 'Vendor Portal';
    const translated = this.lang.instant(match.labelKey);
    return translated && translated !== match.labelKey ? translated : match.label;
  });

  readonly navSections = computed<VendorNavSection[]>(() => {
    const sections: VendorNavSection[] = [
      {
        title: 'Overview',
        titleKey: 'LAYOUT.SECTION_OVERVIEW',
        items: [
          { path: '/vendor/dashboard', icon: 'dashboard', label: 'Dashboard', labelKey: 'LAYOUT.DASHBOARD' },
        ],
      },
      {
        title: 'Operations',
        titleKey: 'LAYOUT.SECTION_OPERATIONS',
        items: [
          {
            path: '/vendor/bookings',
            icon: 'receipt_long',
            label: 'Bookings',
            labelKey: 'LAYOUT.BOOKINGS',
            badge: () => this.pendingBookingsCount(),
            badgeType: 'warning',
          },
          { path: '/vendor/calendar', icon: 'calendar_month', label: 'Calendar', labelKey: 'LAYOUT.CALENDAR' },
          { path: '/vendor/vehicles', icon: 'directions_car', label: 'Vehicles', labelKey: 'LAYOUT.VEHICLES' },
          { path: '/vendor/customers', icon: 'group', label: 'Customers', labelKey: 'LAYOUT.CUSTOMERS' },
        ],
      },
      {
        title: 'Finance & Growth',
        titleKey: 'LAYOUT.SECTION_FINANCE',
        items: [
          { path: '/vendor/earnings', icon: 'payments', label: 'Earnings', labelKey: 'LAYOUT.EARNINGS' },
          { path: '/vendor/promotions', icon: 'local_offer', label: 'Promotions', labelKey: 'LAYOUT.PROMOTIONS' },
        ],
      },
      {
        title: 'Preferences',
        titleKey: 'LAYOUT.SECTION_PREFERENCES',
        items: [
          { path: '/vendor/settings', icon: 'settings', label: 'Settings', labelKey: 'LAYOUT.SETTINGS' },
        ],
      },
    ];

    // Optional modules, off by default.
    if (this.flags.messages()) {
      sections[1].items.splice(4, 0, {
        path: '/vendor/messages',
        icon: 'chat',
        label: 'Messages',
        labelKey: 'LAYOUT.MESSAGES',
        badge: () => this.unreadMessagesCount(),
        badgeType: 'info',
      });
    }
    if (this.flags.reports()) {
      sections[2].items.push({
        path: '/vendor/reports',
        icon: 'bar_chart',
        label: 'Reports',
        labelKey: 'LAYOUT.REPORTS',
      });
    }

    return sections;
  });

  private get allNavItems(): VendorNavItem[] {
    return [
      ...this.navSections().flatMap((section) => section.items),
      { path: '/vendor/messages', icon: 'chat', label: 'Messages', labelKey: 'LAYOUT.MESSAGES' },
      { path: '/vendor/reports', icon: 'bar_chart', label: 'Reports', labelKey: 'LAYOUT.REPORTS' },
      { path: '/vendor/help', icon: 'help', label: 'Help', labelKey: 'LAYOUT.HELP' },
    ];
  }

  readonly mobileTabs: VendorNavItem[] = [
    { path: '/vendor/dashboard', icon: 'home', label: 'Home', labelKey: 'NAV.HOME' },
    { path: '/vendor/bookings', icon: 'receipt_long', label: 'Bookings', labelKey: 'LAYOUT.BOOKINGS' },
    { path: '/vendor/vehicles', icon: 'directions_car', label: 'Vehicles', labelKey: 'LAYOUT.VEHICLES' },
    { path: '/vendor/earnings', icon: 'payments', label: 'Earnings', labelKey: 'LAYOUT.EARNINGS' },
  ];

  readonly moreLinks: VendorNavItem[] = [
    { path: '/vendor/calendar', icon: 'calendar_month', label: 'Calendar', labelKey: 'LAYOUT.CALENDAR' },
    { path: '/vendor/customers', icon: 'group', label: 'Customers', labelKey: 'LAYOUT.CUSTOMERS' },
    { path: '/vendor/promotions', icon: 'local_offer', label: 'Promotions', labelKey: 'LAYOUT.PROMOTIONS' },
    { path: '/vendor/settings', icon: 'settings', label: 'Settings', labelKey: 'LAYOUT.SETTINGS' },
    { path: '/vendor/help', icon: 'help', label: 'Help', labelKey: 'LAYOUT.HELP' },
  ];

  // Notifications grouped by day for the dropdown.
  readonly notificationGroups = computed(() => {
    const list = this.notifications.notifications();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const today = list.filter((item) => new Date(item.createdAt) >= startOfToday);
    const earlier = list.filter((item) => new Date(item.createdAt) < startOfToday);

    return [
      { labelKey: 'LAYOUT.TODAY', items: today },
      { labelKey: 'LAYOUT.EARLIER', items: earlier },
    ].filter((group) => group.items.length > 0);
  });

  readonly storeStatus = computed(() => this.storeInfo()?.status || '');
  readonly storeStatusLabel = computed(() => {
    switch (this.storeStatus()) {
      case 'pending':
        return { title: 'LAYOUT.STORE_PENDING_TITLE', description: 'LAYOUT.STORE_PENDING_DESC', tone: 'pending' };
      case 'rejected':
        return { title: 'LAYOUT.STORE_REJECTED_TITLE', description: 'LAYOUT.STORE_REJECTED_DESC', tone: 'danger' };
      case 'suspended':
        return { title: 'LAYOUT.STORE_SUSPENDED_TITLE', description: 'LAYOUT.STORE_SUSPENDED_DESC', tone: 'danger' };
      default:
        return null;
    }
  });

  constructor() {
    this.syncTitle();
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.syncTitle();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this.onGlobalKeydown);
    }
  }

  ngOnInit(): void {
    this.loadOperationalStats();
  }

  private readCollapsedState(): boolean {
    if (typeof localStorage === 'undefined') return false;
    const stored = localStorage.getItem('vendor_sidebar_collapsed');
    if (stored !== null) return stored === 'true';
    // Tablets start as an icon rail; desktop starts expanded.
    return typeof window !== 'undefined' && window.innerWidth < 1024;
  }

  toggleSidebar(): void {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('vendor_sidebar_collapsed', String(next));
    }
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.onGlobalKeydown);
    }
  }

  private readonly onGlobalKeydown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    const isTyping =
      !!target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !isTyping) {
      event.preventDefault();
      this.paletteOpen.set(true);
    }
  };

  private loadOperationalStats(): void {
    this.vendorService.getBookings().subscribe({
      next: (res) => {
        if (Array.isArray(res?.bookings)) {
          const pending = res.bookings.filter((booking: any) =>
            ['pending', 'pending_approval', 'requested'].includes(booking.status)
          ).length;
          this.pendingBookingsCount.set(pending);
        }
      },
      error: () => {},
    });

    this.vendorService.getMyStore().subscribe({
      next: (res) => {
        if (res?.store) this.storeInfo.set(res.store);
      },
      error: () => {},
    });
  }

  private syncTitle(): void {
    this.currentUrl.set(this.router.url);
  }

  get isMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  handleNotificationClick(notif: any): void {
    if (!notif.read) this.notifications.markAsRead(notif._id).subscribe();
    this.notificationMenuOpen.set(false);
    if (notif.link) this.router.navigate([notif.link]);
  }

  hasBadge(item: VendorNavItem): boolean {
    return !!item.badge && (item.badge() ?? 0) > 0;
  }

  openMore(): void {
    this.moreOpen.set(true);
  }

  closeMore(): void {
    this.moreOpen.set(false);
  }

  logout(): void {
    this.auth.logout();
  }
}
