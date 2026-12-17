import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { delay, map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { VendorService } from '../../../core/services/vendor.service';
import { VENDOR_DASHBOARD_MOCK } from './vendor-dashboard.mock';
import {
  DashboardBooking,
  DashboardPeriod,
  DashboardStats,
  EarningsPoint,
  ScheduleItem,
  SetupStep,
  TopVehicle,
  VendorDashboardData,
} from './vendor-dashboard.models';

const DAY = 24 * 3600 * 1000;

const startOfToday = (): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const periodStart = (period: DashboardPeriod): Date => {
  const now = new Date();
  if (period === '7d') return new Date(now.getTime() - 7 * DAY);
  if (period === '30d') return new Date(now.getTime() - 30 * DAY);
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

@Injectable({ providedIn: 'root' })
export class VendorDashboardApi {
  private readonly vendor = inject(VendorService);

  getDashboard(period: DashboardPeriod = '7d'): Observable<VendorDashboardData> {
    if (environment.useMocks) {
      return of(this.applyPeriod(this.cloneMock(), period)).pipe(delay(450));
    }

    return forkJoin({
      store: this.vendor.getMyStore(),
      bookings: this.vendor.getBookings(),
      vehicles: this.vendor.getVehicles(),
      analytics: this.vendor.getAnalytics(),
    }).pipe(
      map((res) => this.mapResponse(res, period))
    );
  }

  private cloneMock(): VendorDashboardData {
    return JSON.parse(JSON.stringify(VENDOR_DASHBOARD_MOCK)) as VendorDashboardData;
  }

  // Keeps the demo responsive when the period selector changes.
  private applyPeriod(data: VendorDashboardData, period: DashboardPeriod): VendorDashboardData {
    const factor = period === '7d' ? 0.28 : period === 'mtd' ? 0.55 : 1;
    const net = round2(data.stats.netEarnings * factor);
    return {
      ...data,
      stats: { ...data.stats, netEarnings: net, earningsTrend: null },
    };
  }

  private mapResponse(res: any, period: DashboardPeriod): VendorDashboardData {
    const store = res.store?.store || {};
    const rawBookings: any[] = res.bookings?.bookings || [];
    const rawVehicles: any[] = res.vehicles?.vehicles || [];
    const analytics = res.analytics?.summary || {};

    const commissionRate = Number(store.commissionRate ?? analytics.commissionRate ?? 10);
    const vendorAmount = (booking: any): number => {
      if (booking.vendorAmount !== undefined && booking.vendorAmount !== null) {
        return Number(booking.vendorAmount) || 0;
      }
      const total = Number(booking.totalPrice) || 0;
      return round2(total * (1 - commissionRate / 100));
    };

    const now = new Date();
    const today = startOfToday();
    const periodFrom = periodStart(period);

    const earnedInPeriod = rawBookings.filter(
      (booking) =>
        booking.status === 'completed' &&
        new Date(booking.startDate) >= periodFrom &&
        booking.paymentStatus !== 'refunded'
    );

    const stats: DashboardStats = {
      netEarnings: round2(earnedInPeriod.reduce((sum, booking) => sum + vendorAmount(booking), 0)),
      activeRentals: rawBookings.filter((booking) => booking.status === 'active').length,
      utilisation: rawVehicles.length
        ? Math.round(
            (rawVehicles.filter((vehicle) =>
              rawBookings.some(
                (booking) =>
                  ['active', 'confirmed'].includes(booking.status) &&
                  this.vehicleId(booking) === String(vehicle._id)
              )
            ).length /
              rawVehicles.length) *
              100
          )
        : 0,
      rating: Number(store.rating) || 0,
      // No previous period data from this endpoint, so do not invent a trend.
      earningsTrend: null,
    };

    const setup: SetupStep[] = [
      { id: 'location', done: !!store.location?.city, link: '/vendor/settings' },
      { id: 'vehicle', done: rawVehicles.length > 0, link: '/vendor/vehicles' },
      { id: 'policy', done: !!store.cancellationPolicy, link: '/vendor/settings' },
      {
        id: 'payout',
        done: !!(store.stripeAccountId || store.bankDetails?.accountNumber),
        link: '/vendor/earnings',
      },
      { id: 'hours', done: !!store.openingHours, link: '/vendor/settings' },
    ];

    const requestStatuses = ['pending', 'pending_approval', 'requested', 'awaiting_payment'];
    const requests = rawBookings
      .filter((booking) => requestStatuses.includes(booking.status))
      .sort(
        (a, b) =>
          new Date(a.responseDeadline || 0).getTime() - new Date(b.responseDeadline || 0).getTime()
      )
      .slice(0, 5)
      .map((booking) => ({
        id: booking._id,
        customerName: booking.userId?.name || 'Customer',
        vehicleName: this.vehicleName(booking),
        expiresAt:
          booking.responseDeadline ||
          new Date(new Date(booking.createdAt || Date.now()).getTime() + 12 * 3600 * 1000).toISOString(),
      }));

    const pickupsToday = rawBookings.filter(
      (booking) =>
        booking.status !== 'cancelled' &&
        sameDay(new Date(booking.startDate), today)
    ).length;

    const returnsToday = rawBookings.filter(
      (booking) => booking.status === 'active' && sameDay(new Date(booking.endDate), today)
    ).length;

    const overdueReturns = rawBookings.filter(
      (booking) => booking.status === 'active' && new Date(booking.endDate) < now
    ).length;

    const schedule: ScheduleItem[] = rawBookings
      .filter(
        (booking) =>
          booking.status !== 'cancelled' &&
          (sameDay(new Date(booking.startDate), today) || sameDay(new Date(booking.endDate), today))
      )
      .flatMap<ScheduleItem>((booking) => {
        const items: ScheduleItem[] = [];
        if (sameDay(new Date(booking.startDate), today)) {
          items.push({
            id: `${booking._id}-pickup`,
            type: 'pickup',
            time: booking.startDate,
            customerName: booking.userId?.name || 'Customer',
            vehicleName: this.vehicleName(booking),
          });
        }
        if (sameDay(new Date(booking.endDate), today)) {
          items.push({
            id: `${booking._id}-return`,
            type: booking.status === 'active' && new Date(booking.endDate) < now ? 'overdue' : 'return',
            time: booking.endDate,
            customerName: booking.userId?.name || 'Customer',
            vehicleName: this.vehicleName(booking),
          });
        }
        return items;
      })
      .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

    const earnings: EarningsPoint[] = [];
    for (let i = 29; i >= 0; i--) {
      const date = new Date(today.getTime() - i * DAY);
      const dayBookings = rawBookings.filter(
        (booking) =>
          booking.status === 'completed' && sameDay(new Date(booking.startDate), date)
      );
      earnings.push({
        date: date.toISOString(),
        gross: round2(dayBookings.reduce((sum, booking) => sum + (Number(booking.totalPrice) || 0), 0)),
        net: round2(dayBookings.reduce((sum, booking) => sum + vendorAmount(booking), 0)),
      });
    }

    const vehicleTotals = new Map<string, TopVehicle>();
    rawBookings
      .filter((booking) => booking.status === 'completed')
      .forEach((booking) => {
        const name = this.vehicleName(booking);
        const key = this.vehicleId(booking) || name;
        const current = vehicleTotals.get(key) || {
          id: key,
          name,
          image: booking.vehicleId?.images?.[0] || '',
          trips: 0,
          revenue: 0,
        };
        current.trips += 1;
        current.revenue = round2(current.revenue + vendorAmount(booking));
        vehicleTotals.set(key, current);
      });

    const topVehicles = [...vehicleTotals.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const recentBookings: DashboardBooking[] = [...rawBookings]
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.startDate).getTime() -
          new Date(a.createdAt || a.startDate).getTime()
      )
      .slice(0, 5)
      .map((booking) => ({
        _id: booking._id,
        customerName: booking.userId?.name || 'Customer',
        vehicleName: this.vehicleName(booking),
        vehicleImage: booking.vehicleId?.images?.[0] || '',
        startDate: booking.startDate,
        endDate: booking.endDate,
        status: booking.status,
        totalPrice: Number(booking.totalPrice) || 0,
        vendorAmount: vendorAmount(booking),
      }));

    return {
      store: {
        _id: store._id || '',
        name: store.name || 'Your store',
        slug: store.slug || '',
        logo: store.logo || '',
        coverImage: store.coverImage || '',
        status: store.status || 'pending',
        location: store.location || {},
        cancellationPolicy: store.cancellationPolicy || '',
        bankDetails: store.bankDetails || {},
        stripeAccountId: store.stripeAccountId || '',
        openingHours: store.openingHours || '',
        rating: Number(store.rating) || 0,
        description: store.description || '',
      },
      stats,
      setup,
      requests,
      pickupsToday,
      returnsToday,
      overdueReturns,
      // The store document has no document expiry or payout failure data yet.
      documentsExpiring: 0,
      payoutFailed: 0,
      schedule,
      earnings,
      topVehicles,
      recentBookings,
    };
  }

  private vehicleId(booking: any): string {
    return String(booking.vehicleId?._id || booking.vehicleId || '');
  }

  private vehicleName(booking: any): string {
    const vehicle = booking.vehicleId;
    if (!vehicle) return 'Vehicle';
    if (typeof vehicle === 'string') return 'Vehicle';
    return vehicle.name || [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Vehicle';
  }
}
