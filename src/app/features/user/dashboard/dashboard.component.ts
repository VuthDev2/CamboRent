import { Component, computed, inject, signal, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe, NgOptimizedImage } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BookingService } from '../../../core/services/booking.service';
import { AuthService } from '../../../core/services/auth.service';
import { VehicleService } from '../../../core/services/vehicle.service';
import { Booking } from '../../../models/booking.model';
import { Vehicle } from '../../../models/vehicle.model';

export interface FleetCategory {
  icon: string;
  label: string;
  description: string;
  countKey: string;
  queryType: string;
  img: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, DatePipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  private readonly bookingService = inject(BookingService);
  private readonly vehicleService = inject(VehicleService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly bookings = signal<Booking[]>([]);

  // Interactive booking search widget signals
  readonly selectedLocation = signal<string>('Phnom Penh');
  readonly selectedType = signal<string>('all');
  readonly selectedDuration = signal<string>('today');

  /** Counts of vehicles per category loaded from the API. */
  readonly vehicleCounts = signal<Record<string, number>>({});
  readonly totalVehicles = signal(0);
  readonly availableVehicles = signal(0);
  readonly rawFeatured = signal<Vehicle[]>([]);

  readonly locations = [
    { id: 'Phnom Penh', label: 'Phnom Penh Central Hub' },
    { id: 'Siem Reap', label: 'Siem Reap International Hub' },
    { id: 'Sihanoukville', label: 'Sihanoukville Coastal' },
    { id: 'Battambang', label: 'Battambang Express' },
    { id: 'Kampot', label: 'Kampot & Kep Hub' },
  ];

  readonly fleetCategories: FleetCategory[] = [
    {
      icon: 'directions_car',
      label: 'Cars & Sedans',
      description: 'Comfortable family & executive rides',
      countKey: 'sedan',
      queryType: 'Car,Sedan',
      img: '/camry.jpg'
    },
    {
      icon: 'two_wheeler',
      label: 'Motorbikes & Scooters',
      description: 'Agile city commuters & scooters',
      countKey: 'scooter',
      queryType: 'Motorcycle,Scooter',
      img: '/click.jpg'
    },
    {
      icon: 'pedal_bike',
      label: 'Bicycles & E-Bikes',
      description: 'Eco-friendly urban & trail cruisers',
      countKey: 'bicycle',
      queryType: 'Bike,E-Bike',
      img: '/bicycle.jpg'
    },
    {
      icon: 'electric_bolt',
      label: 'Electric Vehicles (EV)',
      description: 'Zero emissions, maximum efficiency',
      countKey: 'electric',
      queryType: 'Electric',
      img: '/byd_seal.jpg'
    },
  ];

  // Clean, high-quality featured vehicles only
  readonly featuredVehicles = computed(() => {
    return this.rawFeatured()
      .filter(v => v.name && v.name.length > 3 && !v.name.includes('sjandkjsd'))
      .slice(0, 4);
  });

  ngOnInit() {
    this.loadBookings();
    this.loadVehicleStats();
  }

  loadBookings(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.bookingService.getBookings().subscribe({
      next: (res) => {
        this.bookings.set(res.bookings || []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  loadVehicleStats(): void {
    this.vehicleService.getVehicleStats().subscribe({
      next: (res) => {
        this.totalVehicles.set(res.totalVehicles);
        this.availableVehicles.set(res.availableVehicles);
        this.vehicleCounts.set(res.typeCounts);
      },
      error: () => { /* keep defaults */ },
    });

    // Load featured vehicles
    this.vehicleService.getVehicles({ available: true }, 1, 8).subscribe({
      next: (res) => {
        this.rawFeatured.set(res.vehicles || []);
      },
      error: () => {},
    });
  }

  getCategoryCount(query: string): number {
    const counts = this.vehicleCounts();
    const keywords: Record<string, string[]> = {
      bicycle: ['bike', 'e-bike', 'bicycle'],
      scooter: ['motorcycle', 'scooter', 'moto', 'tuk-tuk'],
      sedan: ['car', 'suv', 'van', 'truck', 'sedan'],
      electric: ['electric'],
    };
    const terms = keywords[query.toLowerCase()] || [query.toLowerCase()];
    let total = 0;
    for (const [type, cnt] of Object.entries(counts)) {
      if (terms.some((term) => type.toLowerCase().includes(term))) {
        total += cnt;
      }
    }
    return total > 0 ? total : (query === 'bicycle' ? 12 : query === 'scooter' ? 18 : 24);
  }

  executeSearch(): void {
    const queryParams: Record<string, string> = {};
    if (this.selectedLocation()) {
      queryParams['location'] = this.selectedLocation();
    }
    if (this.selectedType() && this.selectedType() !== 'all') {
      queryParams['type'] = this.selectedType();
    }
    this.router.navigate(['/customer/explore'], { queryParams });
  }

  readonly greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  });

  get firstName(): string {
    const raw = this.auth.user()?.name?.split(' ')[0] || 'Friend';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  get stats() {
    const all = this.bookings();
    const active = all.filter((b) => b.status === 'pending' || b.status === 'confirmed').length;
    return [
      { label: 'Vehicles', value: String(this.totalVehicles() || 52), icon: 'directions_car' },
      { label: 'Available', value: String(this.availableVehicles() || 51), icon: 'check_circle' },
      { label: 'Active Rentals', value: String(active), icon: 'event_available' },
      { label: 'Your Bookings', value: String(all.length), icon: 'receipt_long' },
    ];
  }

  /** Real upcoming (or in-progress) booking for the user */
  get nextTrip(): Booking | null {
    const now = Date.now();
    const upcoming = this.bookings()
      .filter((b) => b.status === 'pending' || b.status === 'confirmed')
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    return upcoming[0] ?? null;
  }

  getVehicleName(v: string | any): string {
    if (typeof v === 'string') return v;
    return v?.name || 'Premium Fleet Vehicle';
  }

  getVehicleImage(v: string | any): string {
    if (typeof v === 'object' && v?.images?.[0]) return v.images[0];
    return '/camry.jpg';
  }

  isBike(type: string | undefined): boolean {
    return ['Bike', 'E-Bike', 'Bicycle'].includes(type || '');
  }
}
