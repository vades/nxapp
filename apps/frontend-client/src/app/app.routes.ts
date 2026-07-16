import { Routes } from '@angular/router';

export const appRoutes: Routes = [
  {
    path: '',
    loadChildren: () =>
      import('@fe/modules/modules.routes').then((m) => m.MODULES_ROUTES),
  },
];
