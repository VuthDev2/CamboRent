import { Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { NotificationService } from '../../core/services/notification.service';
import { AdminService } from '../../core/services/admin.service';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../core/services/language.service';

export interface AdminNavItem {
  path: string;
  icon: string;
  label: string;
  labelKey: string;
  badge?: () => number;
  badgeType?: 'warning' | 'info' | 'danger' | 'success';
}

export interface AdminNavSection {
  title: string;
  titleKey: string;
  items: AdminNavItem[];
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, TranslatePipe],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css'
})
export class AdminLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly notifications = inject(NotificationService);
  readonly lang = inject(LanguageService);
  private readonly adminService = inject(AdminService);
  private readonly router = inject(Router);

  sidebarOpen = signal(false);
  profileMenuOpen = signal(false);
  notificationMenuOpen = signal(false);
  readonly pageTitle = signal('Dashboard');

  // Real-time administrative badges & platform status
  readonly pendingStoresCount = signal<number>(2);
  readonly unreadMessagesCount = signal<number>(4);
  readonly systemHealth = signal<string>('Normal');

  /**
   * Enterprise Information Architecture for Super Admin Console:
   * 1. Overview (Dashboard)
   * 2. Marketplace (Stores/Vendors, Fleet Inventory, Users & Customers)
   * 3. Operations & Finance (Bookings, Payments & Escrow, Messages & Inquiries)
   * 4. Governance & System (Promotions, Platform Reports, System Settings)
   */
  readonly navSections: AdminNavSection[] = [
    {
      title: 'Overview',
      titleKey: 'LAYOUT.SECTION_OVERVIEW',
      items: [
        {
          path: '/admin/dashboard',
          icon: 'dashboard',
          label: 'Dashboard',
          labelKey: 'LAYOUT.DASHBOARD',
        },
      ],
    },
    {
      title: 'Marketplace',
      titleKey: 'LAYOUT.SECTION_MARKETPLACE',
      items: [
        {
          path: '/admin/stores',
          icon: 'storefront',
          label: 'Stores',
          labelKey: 'LAYOUT.STORES',
          badge: () => this.pendingStoresCount(),
          badgeType: 'warning',
        },
        {
          path: '/admin/vehicles',
          icon: 'directions_car',
          label: 'Vehicles',
          labelKey: 'LAYOUT.VEHICLES',
        },
        {
          path: '/admin/users',
          icon: 'group',
          label: 'Users & Customers',
          labelKey: 'LAYOUT.USERS_CUSTOMERS',
        },
      ],
    },
    {
      title: 'Operations & Finance',
      titleKey: 'LAYOUT.SECTION_OPERATIONS',
      items: [
        {
          path: '/admin/bookings',
          icon: 'receipt_long',
          label: 'Bookings',
          labelKey: 'LAYOUT.BOOKINGS',
        },
        {
          path: '/admin/payments',
          icon: 'payments',
          label: 'Payments & Escrow',
          labelKey: 'LAYOUT.PAYMENTS_ESCROW',
        },
        {
          path: '/admin/messages',
          icon: 'chat',
          label: 'Messages & Support',
          labelKey: 'LAYOUT.MESSAGES',
          badge: () => this.unreadMessagesCount(),
          badgeType: 'info',
        },
      ],
    },
    {
      title: 'Governance & System',
      titleKey: 'LAYOUT.SECTION_GOVERNANCE',
      items: [
        {
          path: '/admin/promotions',
          icon: 'local_offer',
          label: 'Promotions',
          labelKey: 'LAYOUT.PROMOTIONS',
        },
        {
          path: '/admin/reports',
          icon: 'bar_chart',
          label: 'Reports',
          labelKey: 'LAYOUT.REPORTS',
        },
        {
          path: '/admin/settings',
          icon: 'settings',
          label: 'Settings',
          labelKey: 'LAYOUT.SETTINGS',
        },
      ],
    },
  ];

  /** Flat list for route lookups & backwards-compatibility */
  get navItems(): AdminNavItem[] {
    return this.navSections.flatMap((s) => s.items);
  }

  constructor() {
    this.syncTitle();
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationEnd) this.syncTitle();
    });
  }

  ngOnInit(): void {
    this.loadAdminStats();
  }

  private loadAdminStats(): void {
    // 1. Fetch pending store applications
    this.adminService.getStores('pending').subscribe({
      next: (res) => {
        if (res?.stores && Array.isArray(res.stores)) {
          const pending = res.stores.filter((s: any) => s.status === 'pending').length;
          this.pendingStoresCount.set(pending > 0 ? pending : (res.total > 0 ? res.total : 0));
        }
      },
      error: () => {},
    });

    // 2. Fetch platform health
    this.adminService.getHealth().subscribe({
      next: (health) => {
        if (health?.server === 'Online' && health?.api === 'Healthy') {
          this.systemHealth.set('Normal');
        } else {
          this.systemHealth.set('Degraded');
        }
      },
      error: () => {},
    });
  }

  private syncTitle(): void {
    const match = this.navItems.find((n) => this.router.url.startsWith(n.path));
    if (match) {
      const translated = this.lang.instant(match.labelKey);
      this.pageTitle.set(translated && translated !== match.labelKey ? translated : match.label);
    } else {
      this.pageTitle.set('Admin');
    }
  }

  get isMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  hasBadge(item: AdminNavItem): boolean {
    return !!item.badge && (item.badge() ?? 0) > 0;
  }

  handleNotificationClick(notif: any) {
    if (!notif.read) {
      this.notifications.markAsRead(notif._id).subscribe();
    }
    this.notificationMenuOpen.set(false);
    if (notif.link) {
      this.router.navigate([notif.link]);
    }
  }
}
