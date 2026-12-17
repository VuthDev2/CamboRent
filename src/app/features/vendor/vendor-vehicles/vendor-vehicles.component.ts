import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { LanguageService } from '../../../core/services/language.service';
import { VehicleService } from '../../../core/services/vehicle.service';
import { Vehicle } from '../../../models/vehicle.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { StatCardComponent } from '../../../shared/ui/stat-card.component';

const VEHICLE_TYPES = ['Car', 'SUV', 'Van', 'Truck', 'Motorcycle', 'Bike', 'E-Bike', 'Tuk-Tuk'];
const FUEL_TYPES = ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'N/A'];
const LOCATIONS = ['Phnom Penh', 'Siem Reap', 'Sihanoukville', 'Battambang', 'Kampot'];

// Only sorts the API supports. See backend vehicleService.getVehicles.
const SORT_OPTIONS = [
  { value: 'newest', labelKey: 'VENDOR.VEH.SORT_NEWEST' },
  { value: 'price_asc', labelKey: 'VENDOR.VEH.SORT_PRICE_ASC' },
  { value: 'price_desc', labelKey: 'VENDOR.VEH.SORT_PRICE_DESC' },
  { value: 'rating', labelKey: 'VENDOR.VEH.SORT_RATING' },
  { value: 'trips', labelKey: 'VENDOR.VEH.SORT_TRIPS' },
];

// The vehicle model only has an available flag, so only these statuses exist.
const STATUS_OPTIONS = [
  { value: '', labelKey: 'VENDOR.VEH.STATUS_ALL' },
  { value: 'available', labelKey: 'VENDOR.VEH.AVAILABLE' },
  { value: 'rented', labelKey: 'VENDOR.VEH.RENTED' },
];

const PRICING_FIELDS = [
  { key: 'hour', labelKey: 'VENDOR.VEH.PRICE_HOUR' },
  { key: 'day', labelKey: 'VENDOR.VEH.PRICE_DAY' },
  { key: 'week', labelKey: 'VENDOR.VEH.PRICE_WEEK' },
  { key: 'month', labelKey: 'VENDOR.VEH.PRICE_MONTH' },
  { key: 'year', labelKey: 'VENDOR.VEH.PRICE_YEAR' },
];

interface FleetStats {
  totalVehicles: number;
  availableVehicles: number;
  typeCounts: Record<string, number>;
}

@Component({
  selector: 'app-vendor-vehicles',
  standalone: true,
  imports: [
    NgClass,
    ReactiveFormsModule,
    FormsModule,
    TranslatePipe,
    PageHeaderComponent,
    StatCardComponent,
    EmptyStateComponent,
  ],
  templateUrl: './vendor-vehicles.component.html',
  styleUrl: './vendor-vehicles.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendorVehiclesComponent implements OnInit {
  private readonly vehicleService = inject(VehicleService);
  private readonly fb = inject(FormBuilder);
  private readonly lang = inject(LanguageService);
  private readonly searchSubject = new Subject<string>();

  readonly Math = Math;

  readonly vehicles = signal<Vehicle[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly fleetStats = signal<FleetStats | null>(null);
  readonly showModal = signal(false);
  readonly editingVehicleId = signal<string | null>(null);
  readonly searchQuery = signal('');
  readonly searchInput = signal('');
  readonly selectedType = signal('');
  readonly selectedAvailability = signal('');
  readonly selectedSort = signal('newest');
  readonly currentPage = signal(1);
  readonly totalPages = signal(0);
  readonly totalVehicles = signal(0);
  readonly selectedVehicles = signal<Set<string>>(new Set());
  readonly showDeleteConfirm = signal<Vehicle | null>(null);
  readonly showQuickMenu = signal<string | null>(null);
  readonly uploadingImage = signal(false);

  readonly vehicleTypes = VEHICLE_TYPES;
  readonly fuelTypes = FUEL_TYPES;
  readonly locations = LOCATIONS;
  readonly sortOptions = SORT_OPTIONS;
  readonly statusOptions = STATUS_OPTIONS;
  readonly pricingFields = PRICING_FIELDS;

  readonly hasFilters = computed(
    () =>
      !!this.searchQuery() ||
      !!this.selectedType() ||
      !!this.selectedAvailability() ||
      this.selectedSort() !== 'newest'
  );

  // Fleet totals come from the stats endpoint, which counts the same
  // fleet the list shows. Fall back to the list total while it loads.
  readonly stats = computed(() => {
    const s = this.fleetStats();
    const total = s?.totalVehicles ?? this.totalVehicles();
    const available = s?.availableVehicles ?? this.vehicles().filter((v) => v.available).length;
    return {
      total,
      available,
      rented: Math.max(0, total - available),
      types: s ? Object.keys(s.typeCounts).length : 0,
    };
  });

  readonly form = this.fb.group({
    name: ['', Validators.required],
    brand: ['', Validators.required],
    model: ['', Validators.required],
    year: [new Date().getFullYear(), [Validators.required, Validators.min(1900)]],
    seats: [5, [Validators.required, Validators.min(1)]],
    type: ['Car', Validators.required],
    fuel: ['Petrol', Validators.required],
    transmission: ['Automatic', Validators.required],
    location: ['Phnom Penh', Validators.required],
    imageUrl: [''],
    description: [''],
    pricing: this.fb.group({
      hour: [5],
      day: [45],
      week: [250],
      month: [800],
      year: [8000],
    }),
  });

  constructor() {
    this.searchSubject
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe((query) => {
        this.searchQuery.set(query);
        this.currentPage.set(1);
        this.loadVehicles();
      });
  }

  ngOnInit() {
    this.loadVehicles();
    this.loadStats();
  }

  get paginationPages(): (number | string)[] {
    const total = this.totalPages();
    const current = this.currentPage();
    const pages: (number | string)[] = [];

    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
      return pages;
    }

    pages.push(1);
    if (current > 3) pages.push('...');

    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);

    if (current < total - 2) pages.push('...');
    pages.push(total);

    return pages;
  }

  onSearch(query: string) {
    this.searchSubject.next(query);
  }

  onFilterChange() {
    this.currentPage.set(1);
    this.loadVehicles();
  }

  resetFilters() {
    this.searchQuery.set('');
    this.searchInput.set('');
    this.selectedType.set('');
    this.selectedAvailability.set('');
    this.selectedSort.set('newest');
    this.currentPage.set(1);
    this.loadVehicles();
  }

  loadStats() {
    this.vehicleService.getVehicleStats().subscribe({
      next: (res) => this.fleetStats.set(res),
      error: () => this.fleetStats.set(null),
    });
  }

  loadVehicles() {
    this.loading.set(true);
    this.error.set(false);
    const filter: { sort: string; query?: string; type?: string; available?: boolean } = {
      sort: this.selectedSort(),
    };
    const q = this.searchQuery();
    if (q) filter.query = q;
    const type = this.selectedType();
    if (type) filter.type = type;
    const avail = this.selectedAvailability();
    if (avail === 'available') filter.available = true;
    else if (avail === 'rented') filter.available = false;

    this.vehicleService.getVehicles(filter, this.currentPage(), 12).subscribe({
      next: (res) => {
        this.vehicles.set(res.vehicles);
        this.totalPages.set(res.totalPages);
        this.totalVehicles.set(res.total);
        this.loading.set(false);
        this.selectedVehicles.set(new Set());
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  isSelected(id: string): boolean {
    return this.selectedVehicles().has(id);
  }

  toggleSelect(id: string) {
    const set = new Set(this.selectedVehicles());
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.selectedVehicles.set(set);
  }

  deselectAll() {
    this.selectedVehicles.set(new Set());
  }

  toggleAvailability(vehicle: Vehicle) {
    this.vehicleService
      .updateVehicle(vehicle._id, { available: !vehicle.available } as Partial<Vehicle>)
      .subscribe(() => this.loadVehicles());
  }

  openDeleteConfirm(vehicle: Vehicle) {
    this.showDeleteConfirm.set(vehicle);
  }

  confirmDelete() {
    const target = this.showDeleteConfirm();
    if (!target) return;
    this.vehicleService.deleteVehicle(target._id).subscribe(() => {
      this.showDeleteConfirm.set(null);
      this.loadVehicles();
      this.loadStats();
    });
  }

  deleteSelected() {
    const ids = Array.from(this.selectedVehicles());
    if (ids.length === 0) return;
    const msg = this.lang
      .instant('VENDOR.VEH.DELETE_SELECTED_CONFIRM')
      .replace('{{count}}', String(ids.length));
    if (!confirm(msg)) return;
    let completed = 0;
    ids.forEach((id) => {
      this.vehicleService.deleteVehicle(id).subscribe(() => {
        completed++;
        if (completed === ids.length) {
          this.loadVehicles();
          this.loadStats();
        }
      });
    });
  }

  toggleQuickMenu(id: string) {
    this.showQuickMenu.set(this.showQuickMenu() === id ? null : id);
  }

  closeQuickMenu() {
    this.showQuickMenu.set(null);
  }

  goToPage(page: string | number) {
    page = typeof page === 'string' ? parseInt(page, 10) : page;
    if (page < 1 || page > this.totalPages()) return;
    this.currentPage.set(page);
    this.loadVehicles();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  imageSrc(vehicle: Vehicle): string {
    return vehicle.images?.[0] || '';
  }

  vehicleIcon(vehicle: Vehicle): string {
    const t = (vehicle.type || '').toLowerCase();
    if (t.includes('motorcycle') || t.includes('tuk')) return 'motorcycle';
    if (t.includes('bike')) return 'pedal_bike';
    return 'directions_car';
  }

  openAddModal() {
    this.editingVehicleId.set(null);
    this.form.reset({
      name: '',
      brand: '',
      model: '',
      year: new Date().getFullYear(),
      seats: 5,
      type: 'Car',
      fuel: 'Petrol',
      transmission: 'Automatic',
      location: 'Phnom Penh',
      imageUrl: '',
      description: '',
      pricing: { hour: 5, day: 45, week: 250, month: 800, year: 8000 },
    });
    this.showModal.set(true);
  }

  openEditModal(vehicle: Vehicle) {
    this.editingVehicleId.set(vehicle._id);
    this.form.patchValue({
      name: vehicle.name,
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      seats: vehicle.seats,
      type: vehicle.type,
      fuel: vehicle.fuel,
      transmission: vehicle.transmission,
      location: vehicle.location,
      imageUrl: vehicle.images[0] || '',
      description: vehicle.description,
      pricing: vehicle.pricing,
    });
    this.showModal.set(true);
  }

  onSubmit() {
    if (this.form.invalid) return;
    const val = this.form.value;
    const vehicleData: Partial<Vehicle> = {
      name: val.name!,
      brand: val.brand!,
      model: val.model!,
      year: val.year!,
      seats: val.seats!,
      type: val.type!,
      fuel: val.fuel as Vehicle['fuel'],
      transmission: val.transmission as Vehicle['transmission'],
      location: val.location!,
      images: val.imageUrl ? [val.imageUrl] : [],
      description: val.description || '',
      pricing: val.pricing as Vehicle['pricing'],
      available: true,
    };

    const id = this.editingVehicleId();
    (id
      ? this.vehicleService.updateVehicle(id, vehicleData)
      : this.vehicleService.createVehicle(vehicleData)
    ).subscribe(() => {
      this.showModal.set(false);
      this.loadVehicles();
      this.loadStats();
    });
  }

  /** Reads the chosen photo, compresses it to a data URL, and stores it on the form. */
  async onImageSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert(this.lang.instant('VENDOR.VEH.IMAGE_TYPE_ERROR'));
      input.value = '';
      return;
    }
    this.uploadingImage.set(true);
    try {
      const dataUrl = await this.compressImage(file);
      this.form.patchValue({ imageUrl: dataUrl });
    } catch {
      alert(this.lang.instant('VENDOR.VEH.IMAGE_ERROR'));
    } finally {
      this.uploadingImage.set(false);
      input.value = ''; // allow re-picking the same file
    }
  }

  removeImage() {
    this.form.patchValue({ imageUrl: '' });
  }

  /** Downscales to max 1200px and re-encodes as JPEG so the stored image stays small. */
  private compressImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined') {
        reject();
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject();
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject();
        img.onload = () => {
          const MAX = 1200;
          let { width, height } = img;
          if (width > MAX || height > MAX) {
            const scale = MAX / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(reader.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }
}
