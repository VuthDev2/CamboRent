export type DashboardPeriod = '7d' | '30d' | 'mtd';

export interface VendorStoreSummary {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
  coverImage?: string;
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'suspended';
  location?: { city?: string; address?: string };
  cancellationPolicy?: string;
  bankDetails?: { accountNumber?: string };
  stripeAccountId?: string;
  openingHours?: string;
  rating?: number;
  description?: string;
}

export interface DashboardBooking {
  _id: string;
  customerName: string;
  vehicleName: string;
  vehicleImage?: string;
  startDate: string;
  endDate: string;
  status: string;
  totalPrice: number;
  vendorAmount: number;
}

export interface DashboardRequest {
  id: string;
  customerName: string;
  vehicleName: string;
  expiresAt: string;
}

export interface ScheduleItem {
  id: string;
  type: 'pickup' | 'return' | 'overdue';
  time: string;
  customerName: string;
  vehicleName: string;
}

export interface SetupStep {
  id: 'location' | 'vehicle' | 'policy' | 'payout' | 'hours';
  done: boolean;
  link: string;
}

export interface EarningsPoint {
  date: string;
  net: number;
  gross: number;
}

export interface TopVehicle {
  id: string;
  name: string;
  image?: string;
  trips: number;
  revenue: number;
}

export interface DashboardStats {
  netEarnings: number;
  activeRentals: number;
  utilisation: number;
  rating: number;
  earningsTrend: number | null;
}

export interface VendorDashboardData {
  store: VendorStoreSummary;
  stats: DashboardStats;
  setup: SetupStep[];
  requests: DashboardRequest[];
  pickupsToday: number;
  returnsToday: number;
  overdueReturns: number;
  documentsExpiring: number;
  payoutFailed: number;
  schedule: ScheduleItem[];
  earnings: EarningsPoint[];
  topVehicles: TopVehicle[];
  recentBookings: DashboardBooking[];
}
