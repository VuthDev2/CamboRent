import { Component, inject, OnInit, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css'
})
export class NotificationsComponent implements OnInit {
  private readonly notificationService = inject(NotificationService);

  readonly notifications = this.notificationService.notifications;
  readonly unreadCount = this.notificationService.unreadCount;

  readonly groupedNotifications = computed(() => {
    const notifs = this.notifications();
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const groups: { title: string; notifications: any[] }[] = [
      { title: 'Today', notifications: [] },
      { title: 'Yesterday', notifications: [] },
      { title: 'Earlier', notifications: [] }
    ];

    notifs.forEach(n => {
      const date = new Date(n.createdAt);
      if (date.toDateString() === today.toDateString()) {
        groups[0].notifications.push(n);
      } else if (date.toDateString() === yesterday.toDateString()) {
        groups[1].notifications.push(n);
      } else {
        groups[2].notifications.push(n);
      }
    });

    return groups.filter(g => g.notifications.length > 0);
  });

  ngOnInit(): void {
    this.notificationService.fetchNotifications();
  }

  markAsRead(id: string): void {
    this.notificationService.markAsRead(id).subscribe();
  }

  markAllAsRead(): void {
    this.notificationService.markAllAsRead().subscribe();
  }

  getIconForType(type: string): string {
    switch (type) {
      case 'booking_confirmed': return 'check_circle';
      case 'booking_cancelled': return 'cancel';
      case 'payment_received': return 'payments';
      case 'rental_reminder': return 'notifications_active';
      case 'system': return 'info';
      default: return 'notifications';
    }
  }

  getIconColorForType(type: string): string {
    switch (type) {
      case 'booking_confirmed': return '#16a34a'; // green
      case 'booking_cancelled': return '#dc2626'; // red
      case 'payment_received': return '#2563eb'; // blue
      case 'rental_reminder': return '#f59e0b'; // amber
      case 'system': return '#64748b'; // slate
      default: return '#0284c7'; // light blue
    }
  }
}
