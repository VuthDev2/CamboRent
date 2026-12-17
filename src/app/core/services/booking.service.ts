import { environment } from '../../../environments/environment';

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Booking, BookingStatus } from '../../models/booking.model';

const API = environment.apiUrl;

export interface BookingListResponse {
  bookings: Booking[];
  total: number;
  page: number;
  totalPages: number;
}

export interface CreateBookingPayload {
  vehicleId: string;
  startDate: string;
  endDate: string;
  rentalType: string;
  durationUnits?: number;
  quantity: number;
  notes?: string;
  promoCode?: string;
  paymentMethod?: 'online' | 'pay_at_store';
  deliveryType?: 'pickup_at_store' | 'hotel_delivery' | 'airport_pickup';
  deliveryDetails?: {
    hotelName?: string;
    roomNumber?: string;
    flightNumber?: string;
    arrivalTime?: string;
    notes?: string;
  };
  depositMethod?: 'cash_at_store' | 'original_passport' | 'online_khqr';
}

@Injectable({ providedIn: 'root' })
export class BookingService {
  private readonly http = inject(HttpClient);

  getBookings(status?: string, page = 1, limit = 20) {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (status) params = params.set('status', status);
    return this.http.get<BookingListResponse>(`${API}/bookings`, { params });
  }

  getBooking(id: string) {
    return this.http.get<{ booking: Booking }>(`${API}/bookings/${id}`);
  }

  createBooking(payload: CreateBookingPayload) {
    return this.http.post<{ booking: Booking }>(`${API}/bookings`, payload);
  }

  cancelBooking(id: string) {
    return this.http.patch<{ booking: Booking }>(`${API}/bookings/${id}/cancel`, {});
  }

  updateBookingStatus(id: string, status: BookingStatus) {
    return this.http.patch<{ booking: Booking }>(`${API}/bookings/${id}/status`, { status });
  }

  markBalancePaid(id: string) {
    return this.http.patch<{ booking: Booking }>(`${API}/bookings/${id}/mark-balance-paid`, {});
  }

  uploadBookingDocuments(id: string, files: File[]) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('documents', file);
    }
    return this.http.post<{ booking: Booking, message: string }>(`${API}/bookings/${id}/documents`, formData);
  }

  getAgreementUrl(id: string): string {
    return `${API}/bookings/${id}/agreement`;
  }
}
