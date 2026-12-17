import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { AdminLayoutComponent } from './layouts/admin-layout/admin-layout.component';
import { CustomerLayoutComponent } from './layouts/customer-layout/customer-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';

// Lazy-load helper to keep route definitions concise.
const load = (path: string, symbol: string) => () =>
  import(/* @vite-ignore */ path).then((m: any) => m[symbol]);

export const routes: Routes = [
  // ─── Public Layout ──────────────────────────────────────────────────────
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent),
      },
      {
        path: 'vehicles',
        canActivate: [authGuard],
        loadComponent: () => import('./features/user/vehicles/vehicle-list/vehicle-list.component').then(m => m.VehicleListComponent),
      },
      {
        path: 'vehicles/:id',
        canActivate: [authGuard],
        loadComponent: () => import('./features/user/vehicles/vehicle-details/vehicle-details.component').then(m => m.VehicleDetailsComponent),
      },
      {
        path: 'explore',
        redirectTo: 'customer/explore',
        pathMatch: 'full',
      },
      {
        path: 'explore/:id',
        redirectTo: 'customer/explore/:id',
        pathMatch: 'full',
      },
      {
        path: 'store/:slug',
        loadComponent: () => import('./features/store-profile/store-profile.component').then(m => m.StoreProfileComponent),
      },
      {
        path: 'stores',
        loadComponent: () => import('./features/store-list/store-list.component').then(m => m.StoreListComponent),
        data: { title: 'Marketplace Stores' }
      },
      {
        path: 'about',
        loadComponent: () => import('./features/simple-page/simple-page.component').then(m => m.SimplePageComponent),
        data: {
          title: 'About Us',
          body: 'Cambo Rent offers premium vehicle rental services across Cambodia. Enjoy hassle-free online bookings, flexible durations (hourly, daily, weekly, monthly, yearly), and 24/7 concierge delivery services.',
        },
      },
      {
        path: 'contact',
        loadComponent: () => import('./features/simple-page/simple-page.component').then(m => m.SimplePageComponent),
        data: {
          title: 'Contact Us',
          body: 'Get in touch with Cambo Rent. Reach our support desk at support@camborent.com, call us at +855 12 345 678, or visit our central hub in Phnom Penh.',
        },
      },
      {
        path: 'partners',
        canActivate: [authGuard],
        loadComponent: () => import('./features/vendor/become-vendor/become-vendor.component').then(m => m.BecomeVendorComponent),
      },
    ],
  },

  // ─── Design system showcase (no shell, for review) ──────────────────────
  {
    path: 'ui-kit',
    loadComponent: () => import('./features/ui-kit/ui-kit.component').then(m => m.UiKitComponent),
  },

  // ─── Auth (guest-only) ──────────────────────────────────────────────────
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/reset-password/reset-password.component').then(m => m.ResetPasswordComponent),
  },
  // Verification is authenticated by email + code (not the session), so it stays open to all users.
  {
    path: 'verify-email',
    loadComponent: () => import('./features/auth/verify-email/verify-email.component').then(m => m.VerifyEmailComponent),
  },
  // ABA PayWay hosted-checkout return page (verifies payment, marks booking paid).
  {
    path: 'payment/return',
    loadComponent: () => import('./features/user/payments/payment-return/payment-return.component').then(m => m.PaymentReturnComponent),
  },

  // ─── Customer Layout ────────────────────────────────────────────────────
  {
    path: 'customer',
    component: CustomerLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/user/dashboard/dashboard.component').then(m => m.DashboardComponent),
      },
      {
        path: 'explore',
        loadComponent: () => import('./features/user/vehicles/vehicle-list/vehicle-list.component').then(m => m.VehicleListComponent),
      },
      {
        path: 'explore/:id',
        loadComponent: () => import('./features/user/vehicles/vehicle-details/vehicle-details.component').then(m => m.VehicleDetailsComponent),
      },
      {
        path: 'vehicles',
        redirectTo: 'explore',
        pathMatch: 'full',
      },
      {
        path: 'vehicles/:id',
        redirectTo: 'explore/:id',
        pathMatch: 'full',
      },
      {
        path: 'bookings',
        loadComponent: () => import('./features/user/bookings/my-bookings/my-bookings.component').then(m => m.MyBookingsComponent),
      },
      {
        path: 'payments',
        loadComponent: () => import('./features/user/payments/payment-history/payment-history.component').then(m => m.PaymentHistoryComponent),
      },
      {
        path: 'checkout/:bookingId',
        loadComponent: () => import('./features/user/payments/checkout/checkout.component').then(m => m.CheckoutComponent),
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/user/profile/profile.component').then(m => m.ProfileComponent),
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/user/notifications/notifications.component').then(m => m.NotificationsComponent),
      },
    ],
  },

  // ─── Admin Layout ───────────────────────────────────────────────────────
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [authGuard, adminGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/admin/dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent),
      },
      {
        path: 'vehicles',
        loadComponent: () => import('./features/admin/manage-vehicles/manage-vehicles.component').then(m => m.ManageVehiclesComponent),
      },
      {
        path: 'users',
        loadComponent: () => import('./features/admin/manage-users/manage-users.component').then(m => m.ManageUsersComponent),
      },
      {
        path: 'bookings',
        loadComponent: () => import('./features/admin/manage-bookings/manage-bookings.component').then(m => m.ManageBookingsComponent),
      },
      {
        path: 'payments',
        loadComponent: () => import('./features/admin/manage-payments/manage-payments.component').then(m => m.ManagePaymentsComponent),
      },
      {
        path: 'promotions',
        loadComponent: () => import('./features/admin/manage-promotions/manage-promotions.component').then(m => m.ManagePromotionsComponent),
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/admin/reports/reports.component').then(m => m.ReportsComponent),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/admin/manage-settings/manage-settings.component').then(m => m.ManageSettingsComponent),
      },
      {
        path: 'stores',
        loadComponent: () => import('./features/admin/manage-stores/manage-stores.component').then(m => m.ManageStoresComponent),
      },
      {
        path: 'stores/:id',
        loadComponent: () => import('./features/admin/store-details/store-details.component').then(m => m.AdminStoreDetailsComponent),
      },
      {
        path: 'messages',
        loadComponent: () => import('./features/admin/manage-messages/manage-messages.component').then(m => m.ManageMessagesComponent),
      },
    ],
  },

  // ─── Vendor Layout ───────────────────────────────────────────────────────
  {
    path: 'vendor',
    loadComponent: () => import('./layouts/vendor-layout/vendor-layout.component').then(m => m.VendorLayoutComponent),
    canActivate: [authGuard, () => import('./core/guards/vendor.guard').then(m => m.vendorGuard)],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/vendor/dashboard/dashboard.component').then(m => m.DashboardComponent),
      },
      {
        path: 'vehicles',
        loadComponent: () => import('./features/vendor/vendor-vehicles/vendor-vehicles.component').then(m => m.VendorVehiclesComponent),
      },
      {
        path: 'customers',
        loadComponent: () => import('./features/vendor/vendor-customers/vendor-customers.component').then(m => m.VendorCustomersComponent),
      },
      {
        path: 'bookings',
        loadComponent: () => import('./features/vendor/vendor-bookings/vendor-bookings.component').then(m => m.VendorBookingsComponent),
      },
      {
        path: 'messages',
        loadComponent: () => import('./features/admin/manage-messages/manage-messages.component').then(m => m.ManageMessagesComponent),
      },
      {
        path: 'payments',
        loadComponent: () => import('./features/admin/manage-payments/manage-payments.component').then(m => m.ManagePaymentsComponent),
      },
      {
        path: 'promotions',
        loadComponent: () => import('./features/admin/manage-promotions/manage-promotions.component').then(m => m.ManagePromotionsComponent),
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/admin/reports/reports.component').then(m => m.ReportsComponent),
      },
      {
        path: 'settings',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'profile' },
          {
            path: ':section',
            loadComponent: () => import('./features/vendor/vendor-settings/vendor-settings.component').then(m => m.VendorSettingsComponent),
            canDeactivate: [
              (
                component: { canDeactivate?: (nextUrl?: string) => boolean | Promise<boolean> },
                _route: unknown,
                _state: unknown,
                nextState?: { url?: string },
              ) => (component.canDeactivate ? component.canDeactivate(nextState?.url) : true),
            ],
          },
        ],
      },
      {
        path: 'calendar',
        loadComponent: () => import('./features/vendor/vendor-calendar/vendor-calendar.component').then(m => m.VendorCalendarComponent),
      },
      {
        path: 'earnings',
        loadComponent: () => import('./features/vendor/vendor-earnings/vendor-earnings.component').then(m => m.VendorEarningsComponent),
      },
      {
        path: 'help',
        loadComponent: () => import('./features/vendor/vendor-placeholder/vendor-placeholder.component').then(m => m.VendorPlaceholderComponent),
        data: { titleKey: 'LAYOUT.HELP', descriptionKey: 'VENDOR.COMMON.COMING_SOON_DESC' },
      },
      {
        path: 'subscription',
        loadComponent: () => import('./features/vendor/vendor-subscription/vendor-subscription').then(m => m.VendorSubscriptionComponent),
      },
    ]
  },

  // ─── Fallback ───────────────────────────────────────────────────────────
  { path: '**', redirectTo: '' },
];
