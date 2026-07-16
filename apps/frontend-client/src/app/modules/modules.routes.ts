import { Routes } from '@angular/router';

export const MODULES_ROUTES: Routes = [
  {
    path: '',
    loadChildren: () =>
      import('./dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
  },
];
