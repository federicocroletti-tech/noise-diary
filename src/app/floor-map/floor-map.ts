import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  isDevMode,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { NoiseEvent } from '../domain/noise-event.model';
import { eventTitle, intensityLabel, labelFor } from '../domain/noise-labels';
import { HomePlan3d } from '../home-plan/home-plan-3d';
import { HomePlanCanvas, PlanMarker, PlanPick } from '../home-plan/home-plan-canvas';
import { HomePlanEditor } from '../home-plan/home-plan-editor';
import { HomeTour } from '../home-plan/home-tour';
import {
  floorIdFromPlanId,
  HOME_PLAN_FORMAT,
  HOME_PLAN_VERSION,
  HomePlan,
  parseHomePlan,
  planIdForFloor,
} from '../home-plan/home-plan.model';
import {
  createFloor,
  createStarterPlan,
  describePoint,
  roomAtFraction,
} from '../home-plan/home-plan.geometry';
import { HomePlanStore } from '../home-plan/home-plan.store';
import { NativeFileService } from '../services/native-file.service';
import { Icon } from '../shared/icon';
import { MapContext } from './map-context.service';
import { PlanCropper } from './plan-cropper';
import { analyzePlanPdf, cropPlanRoom } from './plan-analyzer';
import { PlanCrop, PlanRoom, PlanScope, PlanStore } from './plan-store';

const DEV_PLAN_URL = 'dev-local/planimetria-dev.pdf';
const INTENSITY_COLORS = ['#94a3b8', '#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444'];

type MapTab = 'piantina' | 'casa-3d' | 'pdf';

function intensityColor(event: NoiseEvent): string {
  return INTENSITY_COLORS[event.perceivedIntensity ?? 0] ?? INTENSITY_COLORS[0];
}

@Component({
  selector: 'app-floor-map',
  imports: [DatePipe, PlanCropper, HomePlan3d, HomePlanCanvas, HomePlanEditor, HomeTour, Icon],
  templateUrl: './floor-map.html',
  styleUrl: './floor-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FloorMap {
  private readonly context = inject(MapContext);
  private readonly homePlans = inject(HomePlanStore);
  private readonly files = inject(NativeFileService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly labelFor = labelFor;
  protected readonly intensityLabel = intensityLabel;
  protected readonly eventTitle = eventTitle;
  protected readonly intensityLegend = [1, 2, 3, 4, 5].map((level) => ({
    level,
    color: INTENSITY_COLORS[level],
  }));

  protected readonly tab = signal<MapTab>('piantina');
  protected readonly houseView = signal<'spaccato' | 'visita'>('spaccato');
  protected readonly plan = this.homePlans.plan;
  protected readonly planState = this.homePlans.state;
  protected readonly planError = this.homePlans.error;
  protected readonly planNotice = this.homePlans.notice;
  protected readonly encrypted = this.homePlans.encrypted;
  protected readonly inAccount = this.homePlans.inAccount;
  /** Piantina in modifica: quella salvata oppure un modello non ancora salvato. */
  protected readonly editorPlan = signal<HomePlan | null>(null);
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');

  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly showOrigins = signal(true);
  protected readonly selectedEventId = linkedSignal<string | null>(
    () => this.query()?.get('episodio') ?? null,
  );
  protected readonly placingId = signal<string | null>(null);
  private editQueryHandled = false;

  protected readonly selectedEvent = computed(
    () => this.context.events().find((event) => event.id === this.selectedEventId()) ?? null,
  );

  protected readonly floorId = linkedSignal(() => {
    const plan = this.plan();
    const event = this.selectedEvent();
    const preferred = floorIdFromPlanId(event?.listenPlanId) ?? floorIdFromPlanId(event?.planId);
    return plan?.floors.find((floor) => floor.id === preferred)?.id ?? plan?.floors[0]?.id ?? '';
  });
  protected readonly floor = computed(
    () => this.plan()?.floors.find((floor) => floor.id === this.floorId()) ?? null,
  );

  protected readonly visible = computed(() => {
    const from = this.dateFrom() ? new Date(`${this.dateFrom()}T00:00:00`).getTime() : -Infinity;
    const to = this.dateTo() ? new Date(`${this.dateTo()}T23:59:59.999`).getTime() : Infinity;
    return this.context
      .events()
      .filter((event) => !event.deletedAt)
      .filter((event) => {
        const time = Date.parse(event.startedAt);
        return time >= from && time <= to;
      })
      .sort((first, second) => Date.parse(second.startedAt) - Date.parse(first.startedAt));
  });

  private readonly floorPlanId = computed(() => {
    const floor = this.floor();
    return floor ? planIdForFloor(floor.id) : '';
  });

  protected readonly markers = computed<PlanMarker[]>(() => {
    const planId = this.floorPlanId();
    const selected = this.selectedEventId();
    const markers: PlanMarker[] = [];
    for (const event of this.visible()) {
      if (
        event.listenPlanId === planId &&
        event.listenX !== undefined &&
        event.listenY !== undefined
      ) {
        markers.push({
          id: event.id,
          kind: 'event',
          x: event.listenX,
          y: event.listenY,
          color: intensityColor(event),
          active: event.id === selected,
          label: `${eventTitle(event)}, ${new Date(event.startedAt).toLocaleString('it-IT', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}, intensità ${intensityLabel(event.perceivedIntensity).toLowerCase()}`,
        });
      }
      if (
        (this.showOrigins() || event.id === selected) &&
        event.planId === planId &&
        event.planX !== undefined &&
        event.planY !== undefined
      ) {
        markers.push({
          id: `origine:${event.id}`,
          kind: 'origin',
          x: event.planX,
          y: event.planY,
          label: `Origine percepita (ipotesi) di ${eventTitle(event)}`,
        });
      }
    }
    return markers;
  });

  /** Episodi del periodo per stanza, in base alla posizione di ascolto. */
  protected readonly roomCounts = computed(() => {
    const floor = this.floor();
    const counts: Record<string, number> = {};
    if (!floor) {
      return counts;
    }
    const planId = planIdForFloor(floor.id);
    for (const event of this.visible()) {
      if (
        event.listenPlanId === planId &&
        event.listenX !== undefined &&
        event.listenY !== undefined
      ) {
        const room = roomAtFraction(floor, event.listenX, event.listenY);
        if (room) {
          counts[room.id] = (counts[room.id] ?? 0) + 1;
        }
      }
    }
    return counts;
  });

  protected readonly roomRanking = computed(() => {
    const counts = this.roomCounts();
    return (this.floor()?.rooms ?? [])
      .filter((room) => counts[room.id])
      .map((room) => ({ name: room.name, count: counts[room.id] }))
      .sort((first, second) => second.count - first.count);
  });

  protected readonly usageByFloor = computed(() => {
    const usage: Record<string, number> = {};
    for (const event of this.context.events()) {
      for (const planId of new Set([event.listenPlanId, event.planId])) {
        const floorId = floorIdFromPlanId(planId);
        if (floorId) {
          usage[floorId] = (usage[floorId] ?? 0) + 1;
        }
      }
    }
    return usage;
  });

  protected readonly unplaced = computed(() =>
    this.visible().filter((event) => event.listenX === undefined || event.listenY === undefined),
  );

  protected readonly placingEvent = computed(
    () => this.context.events().find((event) => event.id === this.placingId()) ?? null,
  );

  protected readonly selectedRoomName = computed(() => {
    const event = this.selectedEvent();
    const floor = this.plan()?.floors.find(
      (item) => item.id === floorIdFromPlanId(event?.listenPlanId),
    );
    return event && floor && event.listenX !== undefined && event.listenY !== undefined
      ? describePoint(floor, event.listenX, event.listenY)
      : '';
  });

  // Planimetria PDF (funzione precedente alla piantina).
  protected readonly rooms = signal<PlanRoom[]>([]);
  protected readonly roomId = signal('');
  protected readonly imageUrl = signal('');
  protected readonly pdfBusy = signal(false);
  protected readonly pdfError = signal('');
  protected readonly pdfPlacingId = signal<string | null>(null);
  protected readonly cropPdf = signal<Blob | null>(null);
  protected readonly room = computed(
    () => this.rooms().find((room) => room.id === this.roomId()) ?? null,
  );
  protected readonly pdfPlaced = computed(() =>
    this.visible().filter(
      (event) =>
        event.planX !== undefined &&
        event.planY !== undefined &&
        !floorIdFromPlanId(event.planId) &&
        (event.planId ?? this.rooms()[0]?.id) === this.roomId(),
    ),
  );

  constructor() {
    effect((onCleanup) => {
      const room = this.room();
      if (!room) {
        this.imageUrl.set('');
        return;
      }
      const url = URL.createObjectURL(room.image);
      this.imageUrl.set(url);
      onCleanup(() => URL.revokeObjectURL(url));
    });
    effect(() => {
      const plan = this.plan();
      if (this.query()?.get('vista') !== 'modifica') {
        this.editQueryHandled = false;
        return;
      }
      // Il collegamento "Modifica la piantina" apre l'editor una sola volta: Annulla e Salva lo chiudono.
      if (plan && !this.editQueryHandled) {
        this.editQueryHandled = true;
        untracked(() => this.editorPlan.set(plan));
      }
    });
    effect(() => {
      const scope = this.context.planScope();
      untracked(() => void this.restorePdf(scope));
    });
  }

  protected selectTab(tab: MapTab): void {
    this.tab.set(tab);
    this.placingId.set(null);
    this.pdfPlacingId.set(null);
  }

  protected startFromTemplate(): void {
    this.editorPlan.set(createStarterPlan());
  }

  protected startFromScratch(): void {
    const floor = { ...createFloor('Appartamento'), width: 1000, height: 800 };
    this.editorPlan.set({
      format: HOME_PLAN_FORMAT,
      version: HOME_PLAN_VERSION,
      name: 'Casa',
      updatedAt: new Date().toISOString(),
      floors: [floor],
    });
  }

  protected editPlan(): void {
    const plan = this.plan();
    if (plan) {
      this.selectTab('piantina');
      this.editorPlan.set(plan);
    }
  }

  protected async savePlan(plan: HomePlan): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      await this.homePlans.save(plan);
      this.editorPlan.set(null);
      this.message.set(
        this.inAccount()
          ? 'Piantina salvata nel tuo account.'
          : 'Piantina salvata e cifrata in questo profilo locale.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile salvare la piantina.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async importPlan(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.error.set('');
    this.message.set('');
    try {
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('Il file della piantina supera 2 MB.');
      }
      const plan = parseHomePlan(await file.text());
      if (this.plan() && !confirm('Sostituire la piantina attuale con quella del file?')) {
        return;
      }
      await this.homePlans.save(plan);
      this.editorPlan.set(null);
      this.message.set(`Piantina “${plan.name}” importata (${plan.floors.length} piani).`);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile importare la piantina.');
    }
  }

  protected async exportPlan(): Promise<void> {
    const plan = this.plan();
    if (!plan) {
      return;
    }
    if (
      !confirm(
        'Il file della piantina non è cifrato e descrive la tua abitazione: conservalo in privato e non pubblicarlo. Continuare?',
      )
    ) {
      return;
    }
    try {
      const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
      await this.files.saveOrShare('piantina-casa.json', blob);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile esportare la piantina.');
    }
  }

  protected async removePlan(): Promise<void> {
    if (
      !confirm(
        'Eliminare la piantina da questo diario? Gli episodi conservano i punti salvati, ma non saranno visibili finché non importi di nuovo la piantina.',
      )
    ) {
      return;
    }
    try {
      await this.homePlans.remove();
      this.message.set(
        this.inAccount()
          ? 'Piantina eliminata dal tuo account.'
          : 'Piantina eliminata da questo dispositivo.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile eliminare la piantina.');
    }
  }

  protected selectMarker(id: string): void {
    const eventId = id.startsWith('origine:') ? id.slice('origine:'.length) : id;
    this.selectedEventId.set(eventId === this.selectedEventId() ? null : eventId);
  }

  protected startPlacing(event: NoiseEvent): void {
    this.selectedEventId.set(event.id);
    this.placingId.set(event.id);
    this.message.set('');
  }

  protected async onPlacePick(pick: PlanPick): Promise<void> {
    const id = this.placingId();
    const floor = this.floor();
    if (!id || !floor) {
      return;
    }
    this.placingId.set(null);
    try {
      await this.context.placeListening(
        id,
        pick.x,
        pick.y,
        planIdForFloor(floor.id),
        pick.room?.name,
      );
      this.message.set(
        pick.room ? `Posizione segnata in ${pick.room.name}.` : 'Posizione segnata sulla piantina.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile salvare la posizione.');
    }
  }

  protected async clearPosition(event: NoiseEvent): Promise<void> {
    try {
      await this.context.placeListening(event.id, null, null);
      this.message.set('Posizione rimossa dall’episodio.');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Impossibile rimuovere la posizione.',
      );
    }
  }

  protected openInDiary(event: NoiseEvent): void {
    void this.context.openInDiary(event.id);
  }

  // --- Planimetria PDF ---

  private requirePlanScope(): PlanScope {
    const scope = this.context.planScope();
    if (!scope) {
      throw new Error('Apri un diario prima di usare la planimetria.');
    }
    return scope;
  }

  private async restorePdf(scope: PlanScope | null): Promise<void> {
    this.setRooms([]);
    this.pdfError.set('');
    if (!scope) {
      return;
    }
    try {
      const stored = await PlanStore.load(scope);
      if (scope !== this.context.planScope()) {
        return;
      }
      if (stored) {
        this.setRooms(stored.rooms);
      } else if (isDevMode() && !navigator.webdriver) {
        await this.loadDevPdf();
      }
    } catch {
      this.pdfError.set('Impossibile leggere la planimetria salvata su questo dispositivo.');
    }
  }

  // Solo sviluppo: simula una planimetria già caricata in passato (il PDF locale non è nella build di produzione).
  private async loadDevPdf(): Promise<void> {
    const response = await fetch(DEV_PLAN_URL);
    if (response.ok && (response.headers.get('content-type') ?? '').includes('pdf')) {
      await this.importPdf(
        new File([await response.blob()], 'planimetria-dev.pdf', { type: 'application/pdf' }),
      );
    }
  }

  private setRooms(rooms: PlanRoom[]): void {
    this.rooms.set(rooms);
    this.roomId.set(rooms[0]?.id ?? '');
  }

  private async importPdf(file: File): Promise<void> {
    this.pdfBusy.set(true);
    this.pdfError.set('');
    try {
      const rooms = await analyzePlanPdf(file);
      await PlanStore.save(this.requirePlanScope(), {
        fileName: file.name,
        savedAt: new Date().toISOString(),
        pdf: file,
        rooms,
      });
      this.setRooms(rooms);
    } catch {
      this.pdfError.set(
        'Non riesco a leggere questo PDF. Controlla che sia una planimetria valida.',
      );
    } finally {
      this.pdfBusy.set(false);
    }
  }

  protected pdfColor(event: NoiseEvent): string {
    return intensityColor(event);
  }

  protected isOnOtherPdfRoom(event: NoiseEvent): boolean {
    return (
      event.planX !== undefined &&
      !floorIdFromPlanId(event.planId) &&
      (event.planId ?? this.rooms()[0]?.id) !== this.roomId()
    );
  }

  protected pdfRoomLabel(planId?: string): string {
    return this.rooms().find((room) => room.id === planId)?.label ?? 'altro locale';
  }

  protected async onPdfClick(mouse: MouseEvent): Promise<void> {
    const id = this.pdfPlacingId();
    if (!id) {
      return;
    }
    const rect = (mouse.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (mouse.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (mouse.clientY - rect.top) / rect.height));
    this.pdfPlacingId.set(null);
    await this.context.placeEvent(id, x, y, this.roomId());
  }

  protected clearPdfPoint(event: NoiseEvent): Promise<void> {
    return this.context.placeEvent(event.id, null, null);
  }

  protected async onPdfFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      await this.importPdf(file);
    }
  }

  protected async removePdf(): Promise<void> {
    if (
      !confirm(
        'Rimuovere la planimetria PDF da questo dispositivo? I punti già salvati negli episodi restano, ma non saranno visibili.',
      )
    ) {
      return;
    }
    await PlanStore.clear(this.requirePlanScope());
    this.setRooms([]);
  }

  protected async startCrop(): Promise<void> {
    const stored = await PlanStore.load(this.requirePlanScope());
    if (stored) {
      this.cropPdf.set(stored.pdf);
    }
  }

  // Il ritaglio manuale sostituisce l'immagine del locale, usando la pagina originale salvata sul dispositivo.
  protected async saveCrop(crop: PlanCrop): Promise<void> {
    const id = this.roomId();
    const scope = this.requirePlanScope();
    const stored = await PlanStore.load(scope);
    this.cropPdf.set(null);
    if (!stored) {
      return;
    }
    this.pdfBusy.set(true);
    this.pdfError.set('');
    try {
      const cropped = await cropPlanRoom(stored.pdf, crop);
      const rooms = stored.rooms.map((room) =>
        room.id === id ? { ...room, crop, ...cropped } : room,
      );
      await PlanStore.save(scope, { ...stored, rooms });
      this.rooms.set(rooms);
    } catch {
      this.pdfError.set('Non riesco a ritagliare il locale da questa planimetria.');
    } finally {
      this.pdfBusy.set(false);
    }
  }
}
