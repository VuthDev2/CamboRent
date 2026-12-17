// Cancellation policy presets (see BR-7).
// Each preset is a list of tiers, sorted from the largest to the smallest
// number of hours before pickup. The first matching tier gives the refund.

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

const PRESETS = {
  flexible: {
    label: 'Flexible',
    tiers: [
      { minHours: 24, percent: 100 },
      { minHours: 0, percent: 50 },
    ],
  },
  moderate: {
    label: 'Moderate',
    tiers: [
      { minHours: 72, percent: 100 },
      { minHours: 24, percent: 50 },
      { minHours: 0, percent: 0 },
    ],
  },
  strict: {
    label: 'Strict',
    tiers: [
      { minHours: 168, percent: 50 },
      { minHours: 0, percent: 0 },
    ],
  },
};

const PRESET_NAMES = Object.keys(PRESETS);

const normalizePreset = (value) =>
  PRESET_NAMES.includes(value) ? value : 'moderate';

// Copy stored on the booking so later policy changes do not rewrite history.
const snapshotPolicy = (preset) => {
  const name = normalizePreset(preset);
  return {
    preset: name,
    label: PRESETS[name].label,
    tiers: PRESETS[name].tiers.map((tier) => ({ ...tier })),
  };
};

const getPolicy = (preset) => snapshotPolicy(preset);

/**
 * Calculate the refund for a cancellation.
 * @param {object} params
 * @param {number} params.totalPrice  Amount the customer paid for the booking.
 * @param {object|string} params.policy  Snapshot object or preset name.
 * @param {Date} params.pickupAt  Booking start date.
 * @param {Date} [params.now]  Current time.
 * @returns {{preset:string, hoursBeforePickup:number, refundPercent:number, refundAmount:number}}
 */
const quoteRefund = ({ totalPrice, policy, pickupAt, now = new Date() }) => {
  const snapshot = typeof policy === 'string' ? snapshotPolicy(policy) : policy;
  const tiers = snapshot && Array.isArray(snapshot.tiers)
    ? snapshot.tiers
    : PRESETS[normalizePreset(snapshot && snapshot.preset)].tiers;

  const pickup = new Date(pickupAt);
  const hoursBeforePickup = (pickup.getTime() - new Date(now).getTime()) / 3600000;

  // Pickup already passed: treat it as a no-show, no automatic refund.
  const tier = hoursBeforePickup < 0
    ? null
    : (tiers.find((item) => hoursBeforePickup >= item.minHours) ||
       tiers[tiers.length - 1]);
  const refundPercent = tier ? tier.percent : 0;

  return {
    preset: (snapshot && snapshot.preset) || 'moderate',
    hoursBeforePickup: Math.round(hoursBeforePickup * 100) / 100,
    refundPercent,
    refundAmount: round2((Number(totalPrice) || 0) * refundPercent / 100),
  };
};

module.exports = {
  PRESETS,
  PRESET_NAMES,
  normalizePreset,
  snapshotPolicy,
  getPolicy,
  quoteRefund,
  round2,
};
