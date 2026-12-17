import { AfterViewInit, Component, ElementRef, PLATFORM_ID, ViewChild, inject, signal, OnInit } from '@angular/core';
import { DatePipe, isPlatformBrowser, SlicePipe, TitleCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Chart } from 'chart.js/auto';
import { ReportService } from '../../../core/services/report.service';
import { BookingService } from '../../../core/services/booking.service';
import { Booking } from '../../../models/booking.model';

@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, SlicePipe, TitleCasePipe, RouterLink],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css',
})
export class AdminDashboardComponent implements OnInit, AfterViewInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly reportService = inject(ReportService);
  private readonly bookingService = inject(BookingService);

  readonly today = new Date();

  @ViewChild('revenueChart') revenueChart?: ElementRef<HTMLCanvasElement>;
  private chartInstance?: Chart;

  @ViewChild('popularChart') popularChart?: ElementRef<HTMLCanvasElement>;
  private popularChartInstance?: Chart;

  readonly statCards = signal<any[]>([]);
  readonly vehicles = signal<any[]>([]);
  readonly recentBookings = signal<Booking[]>([]);
  readonly fleetUtilizationPercent = signal(0);

  readonly bookingStatuses = signal<{ label: string; count: number; color: string; borderColor: string }[]>([]);

  readonly tableHeaders = ['Booking ID', 'Customer', 'Vehicle', 'Date', 'Amount', 'Status'];

  readonly statusStyles: Record<string, string> = {
    confirmed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    active: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
    completed: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    pending_approval: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    cancelled: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  };

  readonly quickActions = [
    { label: 'Add Vehicle', icon: 'add', route: '/admin/vehicles', iconBg: '#2d5a3d' },
    { label: 'Manage Users', icon: 'group', route: '/admin/users', iconBg: '#3b82f6' },
    { label: 'View Reports', icon: 'analytics', route: '/admin/reports', iconBg: '#8b5cf6' },
    { label: 'Promotions', icon: 'local_offer', route: '/admin/promotions', iconBg: '#f59e0b' },
  ];

  ngOnInit(): void {
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.reportService.getDashboard().subscribe({
      next: (res) => {
        const stats = [
          { label: 'Total Vehicles', value: res.summary.totalVehicles.toString(), change: '+0%', positive: true, icon: 'directions_car', iconBg: '#2d5a3d' },
          { label: 'Total Users', value: res.summary.totalUsers.toString(), change: '+0%', positive: true, icon: 'group', iconBg: '#3b82f6' },
          { label: 'Active Bookings', value: res.kpi.activeRentals.toString(), change: '+0%', positive: true, icon: 'event_available', iconBg: '#8b5cf6' },
          { label: 'Monthly Revenue', value: '$' + res.revenueBreakdown.thisMonth.toLocaleString(), change: '+0%', positive: true, icon: 'credit_card', iconBg: '#f59e0b' },
        ];
        this.statCards.set(stats);

        // Fleet Utilization
        if (res.fleetUtilization) {
          this.fleetUtilizationPercent.set(res.fleetUtilization.overallPercent || 0);
        }

        // Booking Status Breakdown
        const statusMap: Record<string, { color: string; borderColor: string }> = {
          pending: { color: '#f59e0b', borderColor: '#fde68a' },
          pending_approval: { color: '#f97316', borderColor: '#fed7aa' },
          confirmed: { color: '#10b981', borderColor: '#a7f3d0' },
          active: { color: '#3b82f6', borderColor: '#bfdbfe' },
          completed: { color: '#64748b', borderColor: '#cbd5e1' },
          cancelled: { color: '#ef4444', borderColor: '#fecaca' },
        };
        const statuses = (res.summary.bookingsByStatus || []).map((s: { _id: string; count: number }) => ({
          label: s._id.replace('_', ' '),
          count: s.count,
          color: statusMap[s._id]?.color || '#94a3b8',
          borderColor: statusMap[s._id]?.borderColor || '#e2e8f0',
        }));
        this.bookingStatuses.set(statuses);
      },
      error: () => {}
    });

    this.reportService.getPopularVehicles().subscribe({
      next: (res) => {
        const mappedVehicles = res.vehicles.slice(0, 5).map(v => ({
          name: v.name,
          type: v.type,
          bookings: v.count,
          trend: 0
        }));
        this.vehicles.set(mappedVehicles);
        
        if (isPlatformBrowser(this.platformId)) {
          setTimeout(() => this.updatePopularChart(res.vehicles), 100);
        }
      },
      error: () => {}
    });

    this.bookingService.getBookings(undefined, 1, 6).subscribe({
      next: (res) => {
        this.recentBookings.set(res.bookings);
      },
      error: () => {}
    });
    
    if (isPlatformBrowser(this.platformId)) {
        this.reportService.getRevenue(6).subscribe({
          next: (res) => {
            this.updateChart(res.revenue);
          },
          error: () => {}
        });
    }
  }

  updateChart(revenueData: any[]): void {
    if (!this.revenueChart || !isPlatformBrowser(this.platformId)) return;

    const sortedData = [...revenueData].sort((a, b) => {
        if (a._id.year !== b._id.year) return a._id.year - b._id.year;
        return a._id.month - b._id.month;
    });

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const labels = sortedData.map(d => monthNames[d._id.month - 1]);
    const data = sortedData.map(d => d.total);

    const canvas = this.revenueChart.nativeElement;
    const ctx = canvas.getContext('2d');
    
    let fill: string | CanvasGradient = 'rgba(45,90,61,0.12)';
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 0, 240);
      gradient.addColorStop(0, 'rgba(45,90,61,0.22)');
      gradient.addColorStop(1, 'rgba(45,90,61,0.01)');
      fill = gradient;
    }

    if (this.chartInstance) {
        this.chartInstance.destroy();
    }

    this.chartInstance = new Chart(canvas, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Revenue',
            data: data,
            borderColor: '#2d5a3d',
            borderWidth: 2.5,
            backgroundColor: fill,
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#2d5a3d',
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            pointHoverRadius: 6,
            pointHoverBorderWidth: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          intersect: false,
          mode: 'index',
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            titleFont: { weight: 'bold' as const, size: 12 },
            bodyFont: { size: 12 },
            cornerRadius: 8,
            padding: 12,
            callbacks: {
              label: (c) => ' $' + Number(c.parsed.y).toLocaleString(),
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: '#94a3b8', font: { size: 11, weight: 'bold' as const } },
          },
          y: {
            grid: { color: '#f1f5f9' },
            border: { display: false },
            ticks: {
              color: '#94a3b8',
              font: { size: 11 },
              callback: (v) => '$' + (Number(v) / 1000).toFixed(0) + 'k',
            },
          },
        },
      },
    });
  }

  updatePopularChart(vehicles: any[]): void {
    if (!this.popularChart || !isPlatformBrowser(this.platformId)) return;

    const canvas = this.popularChart.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const top5 = vehicles.slice(0, 5);
    const labels = top5.map(v => v.name);
    const data = top5.map(v => v.count);

    if (this.popularChartInstance) {
        this.popularChartInstance.destroy();
    }

    this.popularChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: ['#2d5a3d', '#10b981', '#3b82f6', '#f59e0b', '#ec4899'],
          borderWidth: 3,
          borderColor: '#ffffff',
          hoverOffset: 6,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              borderRadius: 3,
              padding: 12,
              font: { size: 11, weight: 'bold' as const },
              color: '#475569',
            }
          },
          tooltip: {
            backgroundColor: '#0f172a',
            cornerRadius: 8,
            padding: 10,
          },
        }
      }
    });
  }
  
  ngAfterViewInit(): void {
      // The chart will be initialized after the data is loaded in updateChart.
  }

  // Helpers for template formatting
  getBookingCustomer(booking: Booking): string {
    const u = booking.userId;
    return typeof u === 'object' && u !== null ? u.name : 'Walk-in';
  }

  getBookingVehicle(booking: Booking): string {
    const v = booking.vehicleId;
    return typeof v === 'object' && v !== null ? v.name : 'Unknown';
  }
}
