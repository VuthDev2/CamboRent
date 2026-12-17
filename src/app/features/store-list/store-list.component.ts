import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-store-list',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './store-list.component.html',
  styleUrl: './store-list.component.css'
})
export class StoreListComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly titleService = inject(Title);

  readonly stores = signal<any[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly searchQuery = signal('');
  readonly selectedCity = signal('all');
  readonly selectedSort = signal('rating');

  readonly cities = computed(() => {
    const names = new Set<string>();
    for (const store of this.stores()) {
      const city = (store.location?.city || '').trim();
      if (city) names.add(city);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  });

  readonly filteredStores = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const city = this.selectedCity();
    const sort = this.selectedSort();

    let list = this.stores().filter((store) => {
      const matchesQuery =
        !query ||
        store.name?.toLowerCase().includes(query) ||
        store.location?.city?.toLowerCase().includes(query);
      const matchesCity = city === 'all' || store.location?.city === city;
      return matchesQuery && matchesCity;
    });

    list = [...list].sort((a, b) => {
      if (sort === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sort === 'reviews') return (b.reviewCount || 0) - (a.reviewCount || 0);
      return (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0);
    });

    return list;
  });

  readonly totalReviews = computed(() =>
    this.stores().reduce((sum, store) => sum + (Number(store.reviewCount) || 0), 0)
  );

  ngOnInit() {
    this.titleService.setTitle('Rental Stores - Cambo Rent');
    this.loadStores();
  }

  loadStores() {
    this.loading.set(true);
    this.error.set('');

    this.http.get<{ stores: any[] }>(`${environment.apiUrl}/stores`)
      .subscribe({
        next: (res) => {
          this.stores.set(res.stores || []);
          this.loading.set(false);
        },
        error: (err) => {
          console.error(err);
          this.error.set('We could not load the stores right now. Please try again.');
          this.loading.set(false);
        }
      });
  }

  clearFilters() {
    this.searchQuery.set('');
    this.selectedCity.set('all');
  }
}
