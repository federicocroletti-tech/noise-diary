import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DiaryRole, MapContext, SessionState } from '../floor-map/map-context.service';

export interface BuildingCapabilities {
  /** Accesso alla sezione e alla struttura (scale, piani, interni). */
  open: boolean;
  view3d: boolean;
  /** Nominativi, occupazione, note e riferimenti. */
  personalData: boolean;
  /** Collegamenti con gli episodi del diario ed evidenziazioni. */
  diaryLinks: boolean;
  edit: boolean;
}

export const NO_BUILDING_ACCESS: BuildingCapabilities = {
  open: false,
  view3d: false,
  personalData: false,
  diaryLinks: false,
  edit: false,
};

/**
 * Unica regola di accesso alla palazzina. Per scelta del titolare la sezione resta solo sua: gli
 * account visualizzatori futuri (`viewer`) non la vedono.
 */
export function buildingCapabilities(
  session: SessionState,
  role: DiaryRole,
  privacyMode: boolean,
): BuildingCapabilities {
  if (session !== 'open' || role !== 'owner') {
    return NO_BUILDING_ACCESS;
  }
  return {
    open: true,
    view3d: true,
    personalData: !privacyMode,
    diaryLinks: !privacyMode,
    edit: !privacyMode,
  };
}

@Injectable({ providedIn: 'root' })
export class BuildingAccess {
  private readonly context = inject(MapContext);

  /** Modalità riservata: per mostrare lo schermo ad altri senza dati personali né modifiche. */
  readonly privacyMode = signal(false);
  readonly capabilities = computed(() =>
    buildingCapabilities(this.context.sessionState(), this.context.role(), this.privacyMode()),
  );

  constructor() {
    effect(() => {
      if (this.context.sessionState() !== 'open') {
        untracked(() => this.privacyMode.set(false));
      }
    });
  }
}
