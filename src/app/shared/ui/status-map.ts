export type StatusTone = 'pending' | 'upcoming' | 'active' | 'done' | 'danger';

export interface StatusMeta {
  tone: StatusTone;
  icon: string;
  key: string;
}

// One mapping for every status in the product, so colour and icon never drift.
const STATUS_MAP: Record<string, StatusMeta> = {
  // Booking lifecycle
  requested: { tone: 'pending', icon: 'schedule', key: 'VENDOR.STATUS.REQUESTED' },
  awaiting_payment: { tone: 'pending', icon: 'payments', key: 'VENDOR.STATUS.AWAITING_PAYMENT' },
  confirmed: { tone: 'upcoming', icon: 'event_available', key: 'VENDOR.STATUS.CONFIRMED' },
  active: { tone: 'active', icon: 'directions_car', key: 'VENDOR.STATUS.ACTIVE' },
  completed: { tone: 'done', icon: 'task_alt', key: 'VENDOR.STATUS.COMPLETED' },
  declined: { tone: 'danger', icon: 'block', key: 'VENDOR.STATUS.DECLINED' },
  expired: { tone: 'danger', icon: 'timer_off', key: 'VENDOR.STATUS.EXPIRED' },
  cancelled: { tone: 'danger', icon: 'cancel', key: 'VENDOR.STATUS.CANCELLED' },
  cancelled_by_customer: { tone: 'danger', icon: 'person_off', key: 'VENDOR.STATUS.CANCELLED_BY_CUSTOMER' },
  cancelled_by_vendor: { tone: 'danger', icon: 'storefront', key: 'VENDOR.STATUS.CANCELLED_BY_VENDOR' },
  no_show: { tone: 'danger', icon: 'person_off', key: 'VENDOR.STATUS.NO_SHOW' },
  disputed: { tone: 'pending', icon: 'gavel', key: 'VENDOR.STATUS.DISPUTED' },

  // Legacy names still used by older screens
  pending: { tone: 'pending', icon: 'schedule', key: 'VENDOR.STATUS.PENDING' },
  pending_approval: { tone: 'pending', icon: 'hourglass_top', key: 'VENDOR.STATUS.PENDING' },

  // Store
  draft: { tone: 'done', icon: 'edit_note', key: 'VENDOR.STATUS.DRAFT' },
  approved: { tone: 'active', icon: 'verified', key: 'VENDOR.STATUS.APPROVED' },
  rejected: { tone: 'danger', icon: 'error', key: 'VENDOR.STATUS.REJECTED' },
  suspended: { tone: 'danger', icon: 'pause_circle', key: 'VENDOR.STATUS.SUSPENDED' },

  // Vehicle
  hidden: { tone: 'done', icon: 'visibility_off', key: 'VENDOR.STATUS.HIDDEN' },
  maintenance: { tone: 'pending', icon: 'build', key: 'VENDOR.STATUS.MAINTENANCE' },
  archived: { tone: 'done', icon: 'archive', key: 'VENDOR.STATUS.ARCHIVED' },

  // Promotion and payment
  scheduled: { tone: 'upcoming', icon: 'event', key: 'VENDOR.STATUS.SCHEDULED' },
  paid: { tone: 'active', icon: 'check_circle', key: 'VENDOR.STATUS.PAID' },
  succeeded: { tone: 'active', icon: 'check_circle', key: 'VENDOR.STATUS.PAID' },
  failed: { tone: 'danger', icon: 'error', key: 'VENDOR.STATUS.FAILED' },
  refunded: { tone: 'done', icon: 'undo', key: 'VENDOR.STATUS.REFUNDED' },
};

export const statusMeta = (status: string | null | undefined): StatusMeta => {
  const key = (status || '').toLowerCase().trim().replace(/\s+/g, '_');
  return STATUS_MAP[key] || {
    tone: 'done',
    icon: 'info',
    key: 'VENDOR.STATUS.UNKNOWN',
  };
};
