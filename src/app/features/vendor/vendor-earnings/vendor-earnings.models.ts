export type EarningsPeriodId = '7d' | '30d' | '90d' | 'all';
export type EarningBucket = 'available' | 'pending';
export type EarningsSource = 'ledger' | 'bookings';

export interface EarningRow {
  id: string;
  date: string;
  customerName: string;
  vehicleName: string;
  vehicleImage?: string;
  gross: number;
  commission: number;
  net: number;
  refunded: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  bucket: EarningBucket;
}

export interface PayoutRow {
  id: string;
  date: string;
  amount: number;
  description: string;
}

export interface EarningsBalance {
  available: number;
  pending: number;
  paidOut: number;
  commission: number;
  currency: string;
}

export interface ChartBucket {
  key: string;
  label: string;
  date: string;
  net: number;
  gross: number;
}

export interface TopEarningVehicle {
  id: string;
  name: string;
  image: string;
  trips: number;
  net: number;
}

export interface EarningsStoreSummary {
  name: string;
  commissionRate: number;
  payoutReady: boolean;
  payoutMethodLabel: string;
}

export interface EarningsData {
  rows: EarningRow[];
  payouts: PayoutRow[];
  balance: EarningsBalance;
  source: EarningsSource;
  store: EarningsStoreSummary;
}
