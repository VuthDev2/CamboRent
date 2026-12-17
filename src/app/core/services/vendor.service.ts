import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class VendorService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/vendor`;
  private storeUrl = `${environment.apiUrl}/stores`;

  // --- Store Management ---
  applyForStore(storeData: any): Observable<any> {
    return this.http.post(`${this.storeUrl}/apply`, storeData);
  }

  getMyStore(): Observable<any> {
    return this.http.get(`${this.storeUrl}/my-store`);
  }

  updateMyStore(updates: any): Observable<any> {
    return this.http.put(`${this.storeUrl}/my-store`, updates);
  }

  uploadImage(file: File): Observable<{ success: boolean; url: string; message: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ success: boolean; url: string; message: string }>(`${environment.apiUrl}/upload`, formData);
  }

  // --- Vendor Dashboard Analytics ---
  getAnalytics(): Observable<any> {
    return this.http.get(`${this.apiUrl}/analytics`);
  }

  // --- Vendor Earnings (ledger-backed) ---
  getEarnings(): Observable<any> {
    return this.http.get(`${this.apiUrl}/earnings`);
  }

  // --- Vendor Vehicles ---
  getVehicles(): Observable<any> {
    return this.http.get(`${this.apiUrl}/vehicles`);
  }

  createVehicle(vehicleData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/vehicles`, vehicleData);
  }

  updateVehicle(id: string, updates: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/vehicles/${id}`, updates);
  }

  // --- Vendor Bookings & Customers ---
  getBookings(): Observable<any> {
    return this.http.get(`${this.apiUrl}/bookings`);
  }

  updateBookingStatus(id: string, status: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/bookings/${id}/status`, { status });
  }

  getCustomers(): Observable<any> {
    return this.http.get(`${this.apiUrl}/customers`);
  }
}
