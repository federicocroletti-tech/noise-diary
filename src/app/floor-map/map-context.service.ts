import { Injectable, signal } from '@angular/core';
import { AudioClip } from '../audio/models/audio-clip.model';
import { NoiseEvent } from '../domain/noise-event.model';
import { PlanScope } from './plan-store';

export type SessionState = 'loading' | 'open' | 'closed';

@Injectable({ providedIn: 'root' })
export class MapContext {
  readonly events = signal<NoiseEvent[]>([]);
  /** Stato della sessione (account o profilo locale sbloccato): la mappa è accessibile solo a sessione aperta. */
  readonly sessionState = signal<SessionState>('loading');
  /** Diario aperto: ogni account o profilo locale ha la propria planimetria PDF. */
  readonly planScope = signal<PlanScope | null>(null);
  /** Origine percepita (planX/planY/planId). */
  placeEvent: (id: string, x: number | null, y: number | null, planId?: string) => Promise<void> =
    async () => undefined;
  /** Posizione di ascolto (listenX/listenY/listenPlanId); la stanza si compila solo se vuota. */
  placeListening: (
    id: string,
    x: number | null,
    y: number | null,
    planId?: string,
    roomName?: string,
  ) => Promise<void> = async () => undefined;
  /** Torna al diario e apre il dettaglio dell'episodio. */
  openInDiary: (id: string) => Promise<void> = async () => undefined;
  /** Registrazioni del diario aperto (account o profilo locale), mai di altri utenti. */
  loadClips: (ids: string[]) => Promise<AudioClip[]> = async () => [];
}
