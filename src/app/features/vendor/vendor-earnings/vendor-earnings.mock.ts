const daysAgo = (days: number, hour = 9): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

// Shape matches GET /vendor/earnings. Only used when environment.useMocks is true.
export const EARNINGS_MOCK = {
  balance: { available: 1296.0, pending: 81.0, paidOut: 540.0, commission: 274.5, currency: 'USD' },
  source: 'ledger' as const,
  payouts: [
    { id: 'po-m1', date: daysAgo(20), amount: 540.0, description: 'Payout to ABA Bank' },
  ],
  rows: [
    { id: 'bk-m1', date: daysAgo(1), customerName: 'Sokha Chan', vehicleName: 'Toyota Camry 2022', vehicleImage: '', gross: 240, commission: 24, net: 216, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m2', date: daysAgo(3), customerName: 'Dara Ly', vehicleName: 'Honda Click 125', vehicleImage: '', gross: 45, commission: 4.5, net: 40.5, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m3', date: daysAgo(6), customerName: 'Nita Pich', vehicleName: 'Lexus RX 350', vehicleImage: '', gross: 390, commission: 39, net: 351, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m4', date: daysAgo(12), customerName: 'Vibol Meas', vehicleName: 'Toyota Camry 2022', vehicleImage: '', gross: 360, commission: 36, net: 324, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m5', date: daysAgo(21), customerName: 'Malis Keo', vehicleName: 'Honda Click 125', vehicleImage: '', gross: 120, commission: 12, net: 108, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m6', date: daysAgo(38), customerName: 'Arun Sok', vehicleName: 'Toyota Camry 2022', vehicleImage: '', gross: 600, commission: 60, net: 540, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m7', date: daysAgo(64), customerName: 'Srey Mom', vehicleName: 'Lexus RX 350', vehicleImage: '', gross: 180, commission: 18, net: 162, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m8', date: daysAgo(95), customerName: 'Chantha Penh', vehicleName: 'Toyota Camry 2022', vehicleImage: '', gross: 520, commission: 52, net: 468, refunded: 0, status: 'completed', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'available' },
    { id: 'bk-m9', date: daysAgo(1), customerName: 'Dara Ly', vehicleName: 'Honda Click 125', vehicleImage: '', gross: 90, commission: 9, net: 81, refunded: 0, status: 'active', paymentStatus: 'paid', paymentMethod: 'online', bucket: 'pending' },
  ],
  store: {
    name: 'Angkor Wheels',
    commissionRate: 10,
    stripeChargesEnabled: true,
    stripeAccountId: 'acct_mock',
    bankDetails: { bankName: 'ABA Bank', accountName: 'Angkor Wheels', accountNumber: '56781234' },
  },
};
