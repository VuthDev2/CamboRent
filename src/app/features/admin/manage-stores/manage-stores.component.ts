import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AdminService } from '../../../core/services/admin.service';
import { SeoService } from '../../../core/services/seo.service';
import { environment } from '../../../../environments/environment';

export type StoreStatusTab = 'all' | 'pending' | 'approved' | 'rejected' | 'suspended';
export type ViewMode = 'grid' | 'table';
export type SortOption = 'newest' | 'oldest' | 'name';

@Component({
  selector: 'app-manage-stores',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './manage-stores.component.html',
})
export class ManageStoresComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly seoService = inject(SeoService);
  private readonly http = inject(HttpClient);

  // Core Data Signals
  readonly allStores = signal<any[]>([]);
  readonly loading = signal(false);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly successMsg = signal('');

  // Filtering & View Signals
  readonly activeTab = signal<StoreStatusTab>('all');
  readonly searchQuery = signal('');
  readonly selectedCity = signal('all');
  readonly sortBy = signal<SortOption>('newest');
  readonly viewMode = signal<ViewMode>('grid');

  // Reject Modal Signals
  readonly selectedStoreForReject = signal<any | null>(null);
  rejectReason = '';
  readonly quickRejectReasons = [
    'Incomplete business documentation',
    'Unverifiable owner ID or identity',
    'Invalid or unresponsive contact number',
    'Does not meet vehicle rental safety standards',
    'Duplicate store application',
  ];

  // Details Modal Signals
  readonly selectedStoreForDetails = signal<any | null>(null);
  readonly selectedStoreVehicles = signal<any[]>([]);
  readonly loadingVehicles = signal(false);

  // Real-time KPI Counts
  readonly totalStoresCount = computed(() => this.allStores().length);
  readonly pendingCount = computed(() => this.allStores().filter((s) => s.status === 'pending').length);
  readonly approvedCount = computed(() => this.allStores().filter((s) => s.status === 'approved').length);
  readonly rejectedCount = computed(() => this.allStores().filter((s) => s.status === 'rejected').length);
  readonly suspendedCount = computed(() => this.allStores().filter((s) => s.status === 'suspended').length);

  // Available Cities for Filter Dropdown
  readonly availableCities = computed(() => {
    const set = new Set<string>();
    this.allStores().forEach((s) => {
      const city = s.location?.city?.trim();
      if (city) set.add(this.formatCity(city));
    });
    // Add default Cambodian business hubs if not present
    ['Phnom Penh', 'Siem Reap', 'Sihanoukville', 'Battambang', 'Kampot'].forEach((c) => set.add(c));
    return Array.from(set).sort();
  });

  // Filtered & Sorted Stores for Active View
  readonly filteredStores = computed(() => {
    let list = this.allStores();

    // 1. Filter by Tab Status
    const tab = this.activeTab();
    if (tab !== 'all') {
      list = list.filter((s) => s.status === tab);
    }

    // 2. Filter by Search Query
    const query = this.searchQuery().trim().toLowerCase();
    if (query) {
      list = list.filter((s) => {
        const name = (s.name || '').toLowerCase();
        const slug = (s.slug || '').toLowerCase();
        const ownerName = (s.ownerId?.name || '').toLowerCase();
        const ownerEmail = (s.ownerId?.email || '').toLowerCase();
        const phone = (s.contactInfo?.phone || '').toLowerCase();
        const city = (s.location?.city || '').toLowerCase();
        const address = (s.location?.address || '').toLowerCase();
        return (
          name.includes(query) ||
          slug.includes(query) ||
          ownerName.includes(query) ||
          ownerEmail.includes(query) ||
          phone.includes(query) ||
          city.includes(query) ||
          address.includes(query)
        );
      });
    }

    // 3. Filter by City
    const city = this.selectedCity();
    if (city !== 'all') {
      list = list.filter((s) => this.formatCity(s.location?.city).toLowerCase() === city.toLowerCase());
    }

    // 4. Sort
    const sort = this.sortBy();
    const sorted = [...list];
    if (sort === 'newest') {
      sorted.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } else if (sort === 'oldest') {
      sorted.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    } else if (sort === 'name') {
      sorted.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }

    return sorted;
  });

  ngOnInit() {
    this.seoService.updateSeoTags({
      title: 'Store Management - Cambo Rent Admin',
      description: 'Review and approve vendor store applications.',
    });
    this.loadStores();
  }

  loadStores(silent = false) {
    if (!silent) this.loading.set(true);
    else this.refreshing.set(true);

    this.error.set('');

    // Fetch up to 200 stores to build complete real-time KPIs and client filtering
    this.adminService.getStores(undefined, 1, 200).subscribe({
      next: (res) => {
        this.allStores.set(res.stores || []);
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Failed to load stores.');
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }

  setTab(tab: StoreStatusTab) {
    this.activeTab.set(tab);
  }

  resetFilters() {
    this.searchQuery.set('');
    this.selectedCity.set('all');
    this.sortBy.set('newest');
  }

  formatCity(city?: string): string {
    if (!city || !city.trim()) return 'Cambodia';
    const c = city.trim();
    if (c.toLowerCase() === 'phnompenh' || c.toLowerCase() === 'phnom penh') return 'Phnom Penh';
    if (c.toLowerCase() === 'siemreap' || c.toLowerCase() === 'siem reap') return 'Siem Reap';
    if (c.toLowerCase() === 'sihanoukville' || c.toLowerCase() === 'kampong som') return 'Sihanoukville';
    return c.charAt(0).toUpperCase() + c.slice(1);
  }

  approveStore(store: any) {
    if (!confirm(`Are you sure you want to approve store "${store.name}"?`)) return;

    this.loading.set(true);
    this.adminService.approveStore(store._id).subscribe({
      next: (res) => {
        this.successMsg.set(res.message || `Store "${store.name}" approved successfully!`);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.loadStores(true);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Failed to approve store.');
        this.loading.set(false);
      },
    });
  }

  openRejectModal(store: any) {
    this.selectedStoreForReject.set(store);
    this.rejectReason = '';
  }

  closeRejectModal() {
    this.selectedStoreForReject.set(null);
    this.rejectReason = '';
  }

  applyQuickReason(reason: string) {
    this.rejectReason = reason;
  }

  confirmReject() {
    const store = this.selectedStoreForReject();
    if (!store) return;

    this.loading.set(true);
    this.adminService.rejectStore(store._id, this.rejectReason).subscribe({
      next: (res) => {
        this.successMsg.set(res.message || `Store "${store.name}" rejected.`);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.closeRejectModal();
        this.loadStores(true);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Failed to reject store.');
        this.loading.set(false);
      },
    });
  }

  suspendStore(store: any) {
    if (!confirm(`Are you sure you want to suspend store "${store.name}"?`)) return;

    this.loading.set(true);
    this.adminService.suspendStore(store._id).subscribe({
      next: (res) => {
        this.successMsg.set(res.message || `Store "${store.name}" suspended.`);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.loadStores(true);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Failed to suspend store.');
        this.loading.set(false);
      },
    });
  }

  openDetailsModal(store: any) {
    this.selectedStoreForDetails.set(store);
    this.selectedStoreVehicles.set([]);

    if (store.status === 'approved') {
      this.loadingVehicles.set(true);
      this.http
        .get<{ store: any; vehicles: any[] }>(`${environment.apiUrl}/stores/profile/${store.slug}`)
        .subscribe({
          next: (res) => {
            this.selectedStoreVehicles.set(res.vehicles || []);
            this.loadingVehicles.set(false);
          },
          error: () => {
            this.loadingVehicles.set(false);
          },
        });
    }
  }

  closeDetailsModal() {
    this.selectedStoreForDetails.set(null);
    this.selectedStoreVehicles.set([]);
  }

  exportToCsv() {
    const stores = this.filteredStores();
    if (!stores.length) {
      alert('No stores available to export.');
      return;
    }

    const headers = ['Store Name', 'Slug', 'Status', 'Owner Name', 'Owner Email', 'Phone', 'City', 'Applied Date'];
    const rows = stores.map((s) => [
      `"${s.name || ''}"`,
      `"${s.slug || ''}"`,
      `"${s.status || ''}"`,
      `"${s.ownerId?.name || ''}"`,
      `"${s.ownerId?.email || ''}"`,
      `"${s.contactInfo?.phone || ''}"`,
      `"${s.location?.city || ''}"`,
      `"${s.createdAt ? new Date(s.createdAt).toLocaleDateString() : ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cambo_rent_stores_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
