import { Injectable, signal } from '@angular/core';
import { AudioClip } from '../audio/models/audio-clip.model';
import { NoiseEvent } from '../domain/noise-event.model';
import { PlanScope } from './plan-store';

export type SessionState = 'loading' | 'open' | 'closed';

/**
 * Ruolo di chi usa il diario aperto. Oggi esiste solo il titolare (`owner`); `viewer` è riservato
 * agli account a cui il titolare darà accesso in futuro.
 */
export type DiaryRole = 'owner' | 'viewer';

/** Archivio privato del diario aperto: profilo locale cifrato oppure account online. */
export interface DiaryScope {
  /** `local:<profilo>` oppure `account:<utente>`. */
  id: string;
  encrypted: boolean;
  remote?: boolean;
}

@Injectable({ providedIn: 'root' })
export class MapContext {
  readonly events = signal<NoiseEvent[]>([]);
  /** Stato della sessione (account o profilo locale sbloccato): la mappa è accessibile solo a sessione aperta. */
  readonly sessionState = signal<SessionState>('loading');
  /** Diario aperto: ogni account o profilo locale ha la propria planimetria PDF. */
  readonly planScope = signal<PlanScope | null>(null);
  /** Archivio del diario aperto, per le sezioni caricate a richiesta (es. palazzina); `null` a diario chiuso. */
  readonly diaryScope = signal<DiaryScope | null>(null);
  readonly role = signal<DiaryRole>('owner');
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
