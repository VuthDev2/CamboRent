import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PaymentService } from '../../../core/services/payment.service';
import { Payment, PaymentStatus } from '../../../models/payment.model';

const PAYMENT_METHOD_ICONS: Record<string, string> = {
  Card: 'credit_card',
  PayPal: 'account_balance',
  Cash: 'payments',
  'ABA Pay': 'qr_code_scanner',
  Wing: 'smartphone',
};

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  succeeded: { bg: '#E7F5ED', color: '#1E7B4C' },
  pending: { bg: '#FFF8E1', color: '#8A6D00' },
  failed: { bg: '#FFDAD6', color: '#B3261E' },
  refunded: { bg: '#E3E2E2', color: '#49454F' },
};

type PaymentStatusFilter = 'all' | PaymentStatus;

@Component({
  selector: 'app-manage-payments',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './manage-payments.component.html',
})
export class ManagePaymentsComponent implements OnInit {
  protected readonly Math = Math;
  protected readonly PAYMENT_METHOD_ICONS = PAYMENT_METHOD_ICONS;
  protected readonly STATUS_STYLE = STATUS_STYLE;

  private readonly paymentService = inject(PaymentService);

  readonly payments = signal<Payment[]>([]);
  readonly loading = signal(true);
  readonly currentPage = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly searchTerm = signal('');
  readonly statusFilter = signal<PaymentStatusFilter>('all');
  
  readonly stats = signal({
    totalRevenue: 0,
    totalPending: 0,
    totalFailed: 0,
    totalRefunded: 0
  });
  readonly pageSize = 20;
  readonly statusOptions: { value: PaymentStatusFilter; label: string }[] = [
    { value: 'all', label: 'All Status' },
    { value: 'succeeded', label: 'Succeeded' },
    { value: 'pending', label: 'Pending' },
    { value: 'failed', label: 'Failed' },
    { value: 'refunded', label: 'Refunded' },
  ];

  readonly statCards = computed(() => {
    const s = this.stats();
    return [
      { label: 'Total Revenue', icon: 'payments', bg: '#E7F5ED', color: '#1E7B4C', value: '$' + (s.totalRevenue || 0).toLocaleString() },
      { label: 'Pending', icon: 'schedule', bg: '#FFF8E1', color: '#8A6D00', value: String(s.totalPending || 0) },
      { label: 'Refunded', icon: 'undo', bg: '#E3E2E2', color: '#49454F', value: String(s.totalRefunded || 0) },
      { label: 'Failed', icon: 'error', bg: '#FFDAD6', color: '#B3261E', value: String(s.totalFailed || 0) },
    ];
  });

  ngOnInit() { this.loadPayments(); }

  readonly filteredPayments = computed(() => {
    const status = this.statusFilter();
    const query = this.searchTerm().trim().toLowerCase();

    return this.payments().filter((payment) => {
      const matchesStatus = status === 'all' || payment.status === status;
      if (!matchesStatus) return false;
      if (!query) return true;

      const searchable = [
        payment.transactionId,
        payment._id,
        payment.method,
        payment.status,
        this.getCustomerName(payment),
        this.getCustomerEmail(payment),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(query);
    });
  });

  readonly pageNumbers = computed<(number | '...')[]>(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | '...')[] = [1];
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  });

  loadPayments() {
    this.loading.set(true);
    this.paymentService.getPayments(this.currentPage(), this.pageSize).subscribe({
      next: (res) => {
        this.payments.set(res.payments || []);
        this.totalPages.set(res.totalPages || 1);
        this.total.set(res.total || 0);
        if (res.stats) {
          this.stats.set(res.stats);
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  goToPage(page: number | '...') {
    if (typeof page !== 'number') return;
    if (page < 1 || page > this.totalPages()) return;
    this.currentPage.set(page);
    this.loadPayments();
  }

  updateSearch(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  getCustomerName(payment: Payment): string {
    const user = payment.userId;
    if (!user) return 'Deleted / Guest User';
    if (typeof user === 'object' && user !== null) {
      return user.name || 'Walk-in Customer';
    }
    return typeof user === 'string' ? `User #${user.slice(-4)}` : 'Walk-in Customer';
  }

  getCustomerEmail(payment: Payment): string {
    const user = payment.userId;
    if (!user) return 'N/A';
    if (typeof user === 'object' && user !== null) {
      return user.email || 'N/A';
    }
    return 'N/A';
  }

  getInitials(name?: string | null): string {
    if (!name) return '??';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '??';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getAvatarColor(name: string): string {
    const colors = ['#3980f4', '#7C3AED', '#059669', '#DC2626', '#D97706', '#DB2777', '#0D9488', '#4F46E5'];
    if (!name) return colors[0];
    const sum = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[Math.abs(sum) % colors.length];
  }
}
