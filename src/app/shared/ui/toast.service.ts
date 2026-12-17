import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
  actionLabel?: string;
  action?: () => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly items = signal<Toast[]>([]);

  readonly toasts = this.items.asReadonly();

  show(message: string, type: ToastType = 'info', options: { actionLabel?: string; action?: () => void; duration?: number } = {}) {
    const id = this.nextId++;
    this.items.update((list) => [...list, { id, message, type, ...options }]);

    const duration = options.duration ?? (type === 'error' ? 6000 : 4000);
    if (duration > 0 && typeof window !== 'undefined') {
      window.setTimeout(() => this.dismiss(id), duration);
    }
    return id;
  }

  success(message: string, options?: { actionLabel?: string; action?: () => void }) {
    return this.show(message, 'success', options);
  }

  error(message: string, options?: { actionLabel?: string; action?: () => void }) {
    return this.show(message, 'error', options);
  }

  info(message: string, options?: { actionLabel?: string; action?: () => void }) {
    return this.show(message, 'info', options);
  }

  dismiss(id: number) {
    this.items.update((list) => list.filter((toast) => toast.id !== id));
  }
}
