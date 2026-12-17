import { environment } from '../../../environments/environment';

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { User } from '../../models/user.model';

const API = environment.apiUrl;

export interface UserListResponse {
  users: User[];
  total: number;
  page: number;
  totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);

  getUsers(query?: string, role?: string, page = 1, limit = 20) {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (query) params = params.set('query', query);
    if (role) params = params.set('role', role);
    return this.http.get<UserListResponse>(`${API}/users`, { params });
  }

  createUser(data: { name: string; email: string; password?: string; phone?: string; role?: string; isActive?: boolean }) {
    return this.http.post<{ user: User }>(`${API}/users`, data);
  }

  getUser(id: string) {
    return this.http.get<{ user: User }>(`${API}/users/${id}`);
  }

  updateUser(id: string, data: Partial<User>) {
    return this.http.put<{ user: User }>(`${API}/users/${id}`, data);
  }

  deleteUser(id: string) {
    return this.http.delete<{ message: string }>(`${API}/users/${id}`);
  }

  uploadIdDocument(file: File, idType: string = 'national_id') {
    const formData = new FormData();
    formData.append('idDocument', file);
    formData.append('idType', idType);
    return this.http.post<{ message: string, user: User }>(`${API}/users/upload-id`, formData);
  }

  getPendingKycList() {
    return this.http.get<{ users: User[], total: number }>(`${API}/users/kyc/pending`);
  }

  reviewUserKyc(userId: string, action: 'approve' | 'reject', reason?: string) {
    return this.http.put<{ message: string, user: User }>(`${API}/users/${userId}/kyc-review`, { action, reason });
  }
}
