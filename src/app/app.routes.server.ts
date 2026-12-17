import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'vehicles',
    renderMode: RenderMode.Server,
  },
  {
    path: 'vehicles/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'customer/explore/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'customer/vehicles/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'explore/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'customer/checkout/:bookingId',
    renderMode: RenderMode.Server,
  },
  {
    path: 'reset-password',
    renderMode: RenderMode.Server,
  },
  {
    path: 'store/:slug',
    renderMode: RenderMode.Server,
  },
  {
    path: 'admin/stores/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'vendor/settings/:section',
    renderMode: RenderMode.Server,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
