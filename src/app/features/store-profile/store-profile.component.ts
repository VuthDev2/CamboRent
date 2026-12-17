import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Title, Meta } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';

export interface StoreProfile {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  logo?: string;
  coverImage?: string;
  location?: {
    address?: string;
    city?: string;
    coordinates?: { lat: number; lng: number };
  };
  contactInfo?: {
    phone?: string;
    email?: string;
    website?: string;
  };
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  rating?: number;
  reviewCount?: number;
  cancellationPolicy?: 'flexible' | 'moderate' | 'strict';
  responseWindowHours?: number;
  paymentWindowHours?: number;
  instantBookEnabled?: boolean;
  subscriptionPlan?: 'free_trial' | 'pro' | 'premium';
  createdAt?: string;
  ownerId?: {
    _id: string;
    name?: string;
    avatar?: string;
    email?: string;
    phone?: string;
  };
}

@Component({
  selector: 'app-store-profile',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, DecimalPipe],
  templateUrl: './store-profile.component.html'
})
export class StoreProfileComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  readonly auth = inject(AuthService);

  // Core state signals
  readonly store = signal<StoreProfile | null>(null);
  readonly rawVehicles = signal<any[]>([]);
  readonly loading = signal<boolean>(true);
  readonly error = signal<string>('');

  // Interactive filters & view state
  readonly searchQuery = signal<string>('');
  readonly selectedCategory = signal<string>('all'); // 'all' | 'car' | 'motorcycle' | 'bike' | 'electric'
  readonly selectedSort = signal<string>('recommended'); // 'recommended' | 'price-asc' | 'price-desc' | 'rating' | 'year'
  readonly viewMode = signal<'grid' | 'list'>('grid');

  // Contact modal & toast state
  readonly contactModalOpen = signal<boolean>(false);
  readonly toastMessage = signal<string>('');

  // Check if current logged-in user is the owner of this store or an admin
  readonly isOwnerOrAdmin = computed(() => {
    const s = this.store();
    const u = this.auth.user();
    if (!s || !u) return false;
    if (u.role === 'admin') return true;
    const ownerId = typeof s.ownerId === 'object' ? s.ownerId?._id : s.ownerId;
    return ownerId === u._id;
  });

  // Facts about the store, shown to customers instead of made-up claims.
  readonly minDailyPrice = computed(() => {
    const prices = this.rawVehicles()
      .map((v) => Number(v.pricing?.day) || 0)
      .filter((price) => price > 0);
    return prices.length ? Math.min(...prices) : 0;
  });

  readonly hasRating = computed(() => (Number(this.store()?.rating) || 0) > 0);
  readonly reviewCount = computed(() => Number(this.store()?.reviewCount) || 0);
  readonly responseHours = computed(() => Number(this.store()?.responseWindowHours) || 12);
  readonly instantBook = computed(() => !!this.store()?.instantBookEnabled);

  readonly memberSince = computed(() => {
    const created = this.store()?.createdAt;
    if (!created) return '';
    return new Date(created).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  });

  readonly cancellation = computed(() => {
    const presets = {
      flexible: {
        label: 'Flexible',
        detail: 'Full refund up to 24 hours before pickup. 50% refund after that.',
      },
      moderate: {
        label: 'Moderate',
        detail: 'Full refund up to 72 hours before pickup. 50% up to 24 hours before. No refund after.',
      },
      strict: {
        label: 'Strict',
        detail: '50% refund up to 7 days before pickup. No refund after that.',
      },
    };
    return presets[this.store()?.cancellationPolicy || 'moderate'] || presets.moderate;
  });

  // Dynamic category counts computed from the loaded vehicles
  readonly categoryCounts = computed(() => {
    const list = this.rawVehicles();
    return {
      all: list.length,
      car: list.filter(v => ['Car', 'Sedan', 'SUV', 'Van', 'Truck'].includes(v.type)).length,
      motorcycle: list.filter(v => ['Motorcycle', 'Scooter'].includes(v.type)).length,
      bike: list.filter(v => ['Bike', 'E-Bike'].includes(v.type)).length,
      electric: list.filter(v => v.fuel === 'Electric' || v.type === 'E-Bike').length,
    };
  });

  // Filtered and sorted vehicles computed signal
  readonly filteredVehicles = computed(() => {
    let list = [...this.rawVehicles()];
    const query = this.searchQuery().toLowerCase().trim();
    const category = this.selectedCategory();
    const sort = this.selectedSort();

    // 1. Filter by category
    if (category === 'car') {
      list = list.filter(v => ['Car', 'Sedan', 'SUV', 'Van', 'Truck'].includes(v.type));
    } else if (category === 'motorcycle') {
      list = list.filter(v => ['Motorcycle', 'Scooter'].includes(v.type));
    } else if (category === 'bike') {
      list = list.filter(v => ['Bike', 'E-Bike'].includes(v.type));
    } else if (category === 'electric') {
      list = list.filter(v => v.fuel === 'Electric' || v.type === 'E-Bike');
    }

    // 2. Filter by search query
    if (query) {
      list = list.filter(v => {
        const name = (v.name || '').toLowerCase();
        const brand = (v.brand || '').toLowerCase();
        const model = (v.model || '').toLowerCase();
        const type = (v.type || '').toLowerCase();
        const location = (v.location || '').toLowerCase();
        return name.includes(query) || brand.includes(query) || model.includes(query) || type.includes(query) || location.includes(query);
      });
    }

    // 3. Sort list
    switch (sort) {
      case 'price-asc':
        list.sort((a, b) => (a.pricing?.day || 0) - (b.pricing?.day || 0));
        break;
      case 'price-desc':
        list.sort((a, b) => (b.pricing?.day || 0) - (a.pricing?.day || 0));
        break;
      case 'rating':
        list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
        break;
      case 'year':
        list.sort((a, b) => (b.year || 0) - (a.year || 0));
        break;
      case 'recommended':
      default:
        list.sort((a, b) => {
          if ((b.storePriority || 0) !== (a.storePriority || 0)) {
            return (b.storePriority || 0) - (a.storePriority || 0);
          }
          if ((b.rating || 0) !== (a.rating || 0)) {
            return (b.rating || 0) - (a.rating || 0);
          }
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });
        break;
    }

    return list;
  });

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const slug = params.get('slug');
      if (slug) {
        this.loadStoreProfile(slug);
      }
    });
  }

  loadStoreProfile(slug: string) {
    this.loading.set(true);
    this.error.set('');

    this.http.get<{ store: StoreProfile; vehicles: any[] }>(`${environment.apiUrl}/stores/profile/${slug}`)
      .subscribe({
        next: (res) => {
          this.store.set(res.store);
          this.rawVehicles.set(res.vehicles || []);
          this.loading.set(false);
          this.titleService.setTitle(`${res.store.name} Fleet & Storefront - Cambo Rent`);
          this.metaService.updateTag({
            name: 'description',
            content: res.store.description || `Browse available vehicle rentals from ${res.store.name} on Cambo Rent.`
          });
        },
        error: (err) => {
          console.error('Failed to load store profile:', err);
          this.error.set('Could not load store profile. It may not exist or has been suspended.');
          this.loading.set(false);
        }
      });
  }

  setCategory(cat: string) {
    this.selectedCategory.set(cat);
  }

  setSort(sort: string) {
    this.selectedSort.set(sort);
  }

  resetFilters() {
    this.searchQuery.set('');
    this.selectedCategory.set('all');
    this.selectedSort.set('recommended');
  }

  copyShareLink() {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href).then(() => {
        this.showToast('Store link copied to clipboard!');
      }).catch(() => {
        this.showToast('Store link: ' + window.location.href);
      });
    }
  }

  copyText(text: string, label: string) {
    if (!text) return;
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(`${label} copied to clipboard!`);
      });
    }
  }

  showToast(message: string) {
    this.toastMessage.set(message);
    setTimeout(() => {
      this.toastMessage.set('');
    }, 2800);
  }

  // Returns smart spec labels for bikes, cars, motorcycles
  isBike(type: string): boolean {
    return ['Bike', 'E-Bike', 'Bicycle'].includes(type);
  }

  isMotorcycle(type: string): boolean {
    return ['Motorcycle', 'Scooter'].includes(type);
  }
}
