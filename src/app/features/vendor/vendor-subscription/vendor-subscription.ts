import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-vendor-subscription',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './vendor-subscription.html',
  styleUrls: ['./vendor-subscription.css']
})
export class VendorSubscriptionComponent {
  private http = inject(HttpClient);
  private router = inject(Router);

  isProcessing = false;

  selectPlan(plan: 'pro' | 'premium') {
    if (confirm(`Are you sure you want to upgrade to the ${plan.toUpperCase()} plan?`)) {
      this.isProcessing = true;
      this.http.post<{ message: string }>(`${environment.apiUrl}/vendor/subscribe`, { plan })
        .subscribe({
          next: (res) => {
            alert(res.message);
            this.router.navigate(['/vendor/dashboard']);
          },
          error: (err) => {
            alert(err.error?.message || 'Failed to upgrade plan.');
            this.isProcessing = false;
          }
        });
    }
  }
}
