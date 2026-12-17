import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, DatePipe, CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { VendorService } from '../../../core/services/vendor.service';

export interface RenterBooking {
  _id: string;
  bookingCode: string;
  vehicleName: string;
  vehicleImage?: string;
  startDate: string;
  endDate: string;
  status: string;
  totalPrice: number;
  createdAt?: string;
}

export interface RenterCustomer {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  stats: {
    totalBookings: number;
    totalSpent: number;
    activeBookings?: number;
    completedBookings?: number;
    lastBookingDate?: string;
  };
  lastBookingDate?: string;
  recentBookings?: RenterBooking[];
  createdAt: string;
}

export type RenterSegment = 'all' | 'vip' | 'repeat' | 'first_time' | 'active';
export type SortOption = 'recent' | 'spent_desc' | 'trips_desc' | 'name_asc';

@Component({
  selector: 'app-vendor-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DatePipe, CurrencyPipe],
  templateUrl: './vendor-customers.component.html',
  styleUrl: './vendor-customers.component.css'
})
export class VendorCustomersComponent implements OnInit {
  private readonly vendorService = inject(VendorService);
  private readonly router = inject(Router);

  readonly renters = signal<RenterCustomer[]>([]);
  readonly loading = signal(true);
  readonly searchQuery = signal('');
  readonly segmentFilter = signal<RenterSegment>('all');
  readonly sortBy = signal<SortOption>('recent');
  readonly currentPage = signal(1);
  readonly pageSize = 8;

  // Slide-over Customer CRM Drawer
  readonly selectedRenter = signal<RenterCustomer | null>(null);
  readonly hostNote = signal('');
  readonly noteSaved = signal(false);

  ngOnInit() {
    this.loadRenters();
  }

  loadRenters() {
    this.loading.set(true);
    this.vendorService.getCustomers().subscribe({
      next: (res: any) => {
        const raw = res.customers || res.users || [];
        this.renters.set(raw);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      }
    });
  }

  // Realistic Store KPI Metrics
  readonly stats = computed(() => {
    const all = this.renters();
    const totalRenters = all.length;
    const repeatRenters = all.filter(r => (r.stats?.totalBookings || 0) >= 2).length;
    const activeRenters = all.filter(r => (r.stats?.activeBookings || 0) > 0).length;
    const totalRevenue = all.reduce((sum, r) => sum + (r.stats?.totalSpent || 0), 0);
    const avgSpend = totalRenters > 0 ? totalRevenue / totalRenters : 0;

    return {
      totalRenters,
      repeatRenters,
      activeRenters,
      totalRevenue,
      avgSpend
    };
  });

  // Filtered & Sorted Renters
  readonly filteredRenters = computed(() => {
    let list = [...this.renters()];
    const query = this.searchQuery().trim().toLowerCase();
    const segment = this.segmentFilter();
    const sort = this.sortBy();

    // 1. Text search
    if (query) {
      list = list.filter(r =>
        (r.name && r.name.toLowerCase().includes(query)) ||
        (r.email && r.email.toLowerCase().includes(query)) ||
        (r.phone && r.phone.toLowerCase().includes(query)) ||
        (r.recentBookings && r.recentBookings.some(b => b.vehicleName.toLowerCase().includes(query)))
      );
    }

    // 2. Segment filter
    if (segment === 'vip') {
      list = list.filter(r => (r.stats?.totalSpent || 0) >= 500);
    } else if (segment === 'repeat') {
      list = list.filter(r => (r.stats?.totalBookings || 0) >= 2);
    } else if (segment === 'first_time') {
      list = list.filter(r => (r.stats?.totalBookings || 0) === 1);
    } else if (segment === 'active') {
      list = list.filter(r => (r.stats?.activeBookings || 0) > 0);
    }

    // 3. Sorting
    list.sort((a, b) => {
      if (sort === 'spent_desc') {
        return (b.stats?.totalSpent || 0) - (a.stats?.totalSpent || 0);
      }
      if (sort === 'trips_desc') {
        return (b.stats?.totalBookings || 0) - (a.stats?.totalBookings || 0);
      }
      if (sort === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '');
      }
      // 'recent'
      const dateA = new Date(a.stats?.lastBookingDate || a.createdAt || 0).getTime();
      const dateB = new Date(b.stats?.lastBookingDate || b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    return list;
  });

  // Pagination
  readonly totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredRenters().length / this.pageSize));
  });

  readonly paginatedRenters = computed(() => {
    const page = this.currentPage();
    const start = (page - 1) * this.pageSize;
    return this.filteredRenters().slice(start, start + this.pageSize);
  });

  onSearch(val: string) {
    this.searchQuery.set(val);
    this.currentPage.set(1);
  }

  setSegment(seg: RenterSegment) {
    this.segmentFilter.set(seg);
    this.currentPage.set(1);
  }

  setSort(sort: SortOption) {
    this.sortBy.set(sort);
    this.currentPage.set(1);
  }

  clearFilters() {
    this.searchQuery.set('');
    this.segmentFilter.set('all');
    this.sortBy.set('recent');
    this.currentPage.set(1);
  }

  goToPage(p: number) {
    if (p >= 1 && p <= this.totalPages()) {
      this.currentPage.set(p);
    }
  }

  // Renter Drawer & Notes
  openRenterDrawer(renter: RenterCustomer) {
    this.selectedRenter.set(renter);
    this.noteSaved.set(false);
    // Load local private store note
    const saved = localStorage.getItem(`store_renter_note_${renter._id}`) || '';
    this.hostNote.set(saved);
  }

  closeRenterDrawer() {
    this.selectedRenter.set(null);
  }

  saveHostNote() {
    const renter = this.selectedRenter();
    if (!renter) return;
    localStorage.setItem(`store_renter_note_${renter._id}`, this.hostNote().trim());
    this.noteSaved.set(true);
    setTimeout(() => this.noteSaved.set(false), 2500);
  }

  // CSV Export for Store Owner
  exportCSV() {
    const list = this.filteredRenters();
    if (list.length === 0) return;

    const headers = ['Renter Name', 'Email', 'Phone', 'Loyalty Tier', 'Total Trips with Store', 'Total Spent ($)', 'Last Rental Date'];
    const rows = list.map(r => [
      `"${(r.name || 'Renter').replace(/"/g, '""')}"`,
      `"${(r.email || '').replace(/"/g, '""')}"`,
      `"${(r.phone || 'N/A').replace(/"/g, '""')}"`,
      `"${this.getRenterTier(r).label}"`,
      r.stats?.totalBookings || 0,
      (r.stats?.totalSpent || 0).toFixed(2),
      `"${r.stats?.lastBookingDate ? new Date(r.stats.lastBookingDate).toLocaleDateString() : 'N/A'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `store_renters_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  getRenterTier(renter: RenterCustomer): { label: string; badgeClass: string; icon: string } {
    const spent = renter.stats?.totalSpent || 0;
    const bookings = renter.stats?.totalBookings || 0;
    if (spent >= 500) {
      return { label: 'VIP Client', badgeClass: 'tier-vip', icon: 'workspace_premium' };
    }
    if (bookings >= 2) {
      return { label: 'Repeat Renter', badgeClass: 'tier-repeat', icon: 'sync' };
    }
    return { label: 'New Renter', badgeClass: 'tier-new', icon: 'person' };
  }

  getInitials(name: string): string {
    if (!name) return 'R';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  getAvatarBg(name: string): string {
    const colors = [
      '#059669', '#2563eb', '#7c3aed', '#d97706',
      '#dc2626', '#0d9488', '#4f46e5', '#e11d48'
    ];
    let hash = 0;
    for (let i = 0; i < (name || '').length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }
}
