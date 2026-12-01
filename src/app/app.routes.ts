import { Routes } from '@angular/router';
import { sessionGuard } from './floor-map/session.guard';

export const routes: Routes = [
  {
    path: 'guida',
    title: 'Guida all’uso | Diario Rumore',
    loadComponent: () => import('./user-guide/user-guide').then(({ UserGuide }) => UserGuide),
  },
  {
    path: 'mappa',
    title: 'Mappa della casa | Diario Rumore',
    canActivate: [sessionGuard],
    loadComponent: () => import('./floor-map/floor-map').then(({ FloorMap }) => FloorMap),
  },
  {
    path: 'perizia',
    title: 'Perizia acustica | Diario Rumore',
    canActivate: [sessionGuard],
    loadComponent: () => import('./perizia/perizia-page').then(({ PeriziaPage }) => PeriziaPage),
  },
  {
    path: 'fascicolo',
    title: 'Fascicolo | Diario Rumore',
    canActivate: [sessionGuard],
    loadComponent: () => import('./dossier/dossier-page').then(({ DossierPage }) => DossierPage),
  },
  {
    path: 'condivisi',
    title: 'Condivisi con me | Diario Rumore',
    canActivate: [sessionGuard],
    loadComponent: () =>
      import('./dossier/shared-dossiers-page').then(({ SharedDossiersPage }) => SharedDossiersPage),
  },
  {
    path: 'palazzina',
    loadChildren: () =>
      import('./building/building.routes').then(({ BUILDING_ROUTES }) => BUILDING_ROUTES),
  },
  { path: '', pathMatch: 'full', children: [], title: 'Diario Rumore' },
];
