import { VendorDashboardData } from './vendor-dashboard.models';

const isoDaysFromNow = (days: number, hour = 9): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const todayAt = (hour: number, minute = 0): string => {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

const buildEarnings = (): VendorDashboardData['earnings'] => {
  const points: VendorDashboardData['earnings'] = [];
  for (let i = 29; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const weekend = [0, 6].includes(date.getDay());
    const base = 38 + ((i * 17) % 46);
    const gross = Math.round((weekend ? base * 1.6 : base) * 100) / 100;
    const net = Math.round(gross * 0.9 * 100) / 100;
    points.push({ date: date.toISOString(), net, gross });
  }
  return points;
};

export const VENDOR_DASHBOARD_MOCK: VendorDashboardData = {
  store: {
    _id: 'mock-store',
    name: 'Angkor Wheels',
    slug: 'angkor-wheels',
    logo: '',
    coverImage: '',
    status: 'approved',
    location: { city: 'Siem Reap', address: 'Wat Bo Road, Siem Reap' },
    cancellationPolicy: 'moderate',
    stripeAccountId: 'acct_mock',
    rating: 4.8,
    description: 'Cars, scooters and tuk-tuks in Siem Reap.',
  },
  stats: {
    netEarnings: 1284.5,
    activeRentals: 3,
    utilisation: 72,
    rating: 4.8,
    earningsTrend: 4.2,
  },
  setup: [
    { id: 'location', done: true, link: '/vendor/settings' },
    { id: 'vehicle', done: true, link: '/vendor/vehicles' },
    { id: 'policy', done: true, link: '/vendor/settings' },
    { id: 'payout', done: true, link: '/vendor/earnings' },
    { id: 'hours', done: false, link: '/vendor/settings' },
  ],
  requests: [
    {
      id: 'req-1',
      customerName: 'Sokha Chan',
      vehicleName: 'Toyota Camry 2022',
      expiresAt: new Date(Date.now() + 5 * 3600 * 1000 + 12 * 60 * 1000).toISOString(),
    },
    {
      id: 'req-2',
      customerName: 'Malis Keo',
      vehicleName: 'Honda Click 125',
      expiresAt: new Date(Date.now() + 9 * 3600 * 1000).toISOString(),
    },
  ],
  pickupsToday: 2,
  returnsToday: 1,
  overdueReturns: 1,
  documentsExpiring: 0,
  payoutFailed: 0,
  schedule: [
    { id: 's1', type: 'pickup', time: todayAt(9, 30), customerName: 'Sokha Chan', vehicleName: 'Toyota Camry' },
    { id: 's2', type: 'return', time: todayAt(11, 0), customerName: 'Dara Ly', vehicleName: 'Honda Click' },
    { id: 's3', type: 'overdue', time: todayAt(13, 0), customerName: 'Nita Pich', vehicleName: 'Lexus RX 350' },
    { id: 's4', type: 'pickup', time: todayAt(16, 30), customerName: 'Malis Keo', vehicleName: 'Tuk-tuk' },
  ],
  earnings: buildEarnings(),
  topVehicles: [
    { id: 'v1', name: 'Toyota Camry 2022', trips: 14, revenue: 1120 },
    { id: 'v2', name: 'Honda Click 125', trips: 23, revenue: 690 },
    { id: 'v3', name: 'Lexus RX 350', trips: 6, revenue: 780 },
  ],
  recentBookings: [
    {
      _id: 'bk-1',
      customerName: 'Sokha Chan',
      vehicleName: 'Toyota Camry 2022',
      startDate: isoDaysFromNow(0, 9),
      endDate: isoDaysFromNow(3, 9),
      status: 'confirmed',
      totalPrice: 240,
      vendorAmount: 216,
    },
    {
      _id: 'bk-2',
      customerName: 'Dara Ly',
      vehicleName: 'Honda Click 125',
      startDate: isoDaysFromNow(-2, 9),
      endDate: isoDaysFromNow(0, 11),
      status: 'active',
      totalPrice: 45,
      vendorAmount: 40.5,
    },
    {
      _id: 'bk-3',
      customerName: 'Nita Pich',
      vehicleName: 'Lexus RX 350',
      startDate: isoDaysFromNow(-4, 9),
      endDate: isoDaysFromNow(-1, 9),
      status: 'completed',
      totalPrice: 390,
      vendorAmount: 351,
    },
    {
      _id: 'bk-4',
      customerName: 'Malis Keo',
      vehicleName: 'Tuk-tuk',
      startDate: isoDaysFromNow(1, 9),
      endDate: isoDaysFromNow(2, 9),
      status: 'requested',
      totalPrice: 60,
      vendorAmount: 54,
    },
    {
      _id: 'bk-5',
      customerName: 'Vibol Meas',
      vehicleName: 'Toyota Camry 2022',
      startDate: isoDaysFromNow(-8, 9),
      endDate: isoDaysFromNow(-5, 9),
      status: 'completed',
      totalPrice: 360,
      vendorAmount: 324,
    },
  ],
};
