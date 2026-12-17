import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { AdminService } from '../../../core/services/admin.service';

@Component({
  selector: 'app-admin-store-details',
  standalone: true,
  imports: [CommonModule, RouterLink, DecimalPipe, DatePipe],
  templateUrl: './store-details.component.html'
})
export class AdminStoreDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly adminService = inject(AdminService);

  readonly store = signal<any | null>(null);
  readonly vehicles = signal<any[]>([]);
  readonly bookings = signal<any[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly successMsg = signal('');

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.loadStoreDetails(id);
      }
    });
  }

  loadStoreDetails(id: string) {
    this.loading.set(true);
    this.error.set('');
    
    this.http.get<{ store: any, vehicles: any[], bookings: any[] }>(`${environment.apiUrl}/admin/stores/${id}`)
      .subscribe({
        next: (res) => {
          this.store.set(res.store);
          this.vehicles.set(res.vehicles || []);
          this.bookings.set(res.bookings || []);
          this.loading.set(false);
        },
        error: (err) => {
          console.error(err);
          this.error.set(err.error?.message || 'Could not load store details.');
          this.loading.set(false);
        }
      });
  }

  approveStore() {
    const s = this.store();
    if (!s) return;
    this.adminService.approveStore(s._id).subscribe({
      next: (res) => {
        this.successMsg.set(res.message);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.loadStoreDetails(s._id);
      },
      error: (err) => this.error.set(err.error?.message || 'Failed to approve store.')
    });
  }

  rejectStore() {
    const s = this.store();
    if (!s) return;
    const reason = prompt('Please enter a reason for rejection:');
    if (reason === null) return;
    this.adminService.rejectStore(s._id, reason).subscribe({
      next: (res) => {
        this.successMsg.set(res.message);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.loadStoreDetails(s._id);
      },
      error: (err) => this.error.set(err.error?.message || 'Failed to reject store.')
    });
  }

  suspendStore() {
    const s = this.store();
    if (!s) return;
    if (!confirm('Are you sure you want to suspend this store?')) return;
    this.adminService.suspendStore(s._id).subscribe({
      next: (res) => {
        this.successMsg.set(res.message);
        setTimeout(() => this.successMsg.set(''), 4000);
        this.loadStoreDetails(s._id);
      },
      error: (err) => this.error.set(err.error?.message || 'Failed to suspend store.')
    });
  }
}
