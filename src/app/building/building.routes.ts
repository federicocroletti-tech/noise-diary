import { Routes } from '@angular/router';
import { buildingGuard } from './building.guard';

/** Rotte della palazzina, caricate a richiesta insieme a guard e componenti. */
export const BUILDING_ROUTES: Routes = [
  {
    path: '',
    title: 'Palazzina | Diario Rumore',
    canActivate: [buildingGuard],
    loadComponent: () =>
      import('./building-page/building-page').then(({ BuildingPage }) => BuildingPage),
  },
];
