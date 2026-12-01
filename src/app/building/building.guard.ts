import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { MapContext } from '../floor-map/map-context.service';
import { BuildingAccess } from './building.access';

/** La palazzina contiene dati di terzi: solo il titolare, a diario aperto, può entrarci. */
export const buildingGuard: CanActivateFn = () => {
  const router = inject(Router);
  const access = inject(BuildingAccess);
  return toObservable(inject(MapContext).sessionState).pipe(
    filter((state) => state !== 'loading'),
    take(1),
    map(() => (access.capabilities().open ? true : router.parseUrl('/'))),
  );
};
