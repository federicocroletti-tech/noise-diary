import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HomePlanCanvas, PlanMarker, PlanPick } from '../home-plan/home-plan-canvas';
import { findFloor, floorIdFromPlanId, planIdForFloor } from '../home-plan/home-plan.model';
import { describePoint } from '../home-plan/home-plan.geometry';
import { HomePlanStore } from '../home-plan/home-plan.store';
import { Icon } from '../shared/icon';
import { MapContext } from './map-context.service';
import { PlanRoom, PlanStore } from './plan-store';

export interface PlanPoint {
  x: number;
  y: number;
  planId?: string;
}

/** Posizione di ascolto con il nome della stanza della piantina, se il punto cade in una stanza. */
export interface ListeningPoint extends PlanPoint {
  roomName?: string;
}

export type PickerTool = 'listen' | 'origin';

@Component({
  selector: 'app-plan-point-picker',
  imports: [RouterLink, HomePlanCanvas, Icon],
  templateUrl: './plan-point-picker.html',
  styleUrl: './plan-point-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanPointPicker implements OnInit {
  private readonly homePlans = inject(HomePlanStore);
  private readonly context = inject(MapContext);

  /** Origine percepita (ipotesi), salvata in planX/planY/planId. */
  readonly initialPoint = input<PlanPoint | null>(null);
  /** Posizione di ascolto, salvata in listenX/listenY/listenPlanId. */
  readonly initialListen = input<PlanPoint | null>(null);

  readonly pointChange = output<PlanPoint | null>();
  readonly listenChange = output<ListeningPoint | null>();

  protected readonly plan = this.homePlans.plan;
  protected readonly planState = this.homePlans.state;
  protected readonly inAccount = this.homePlans.inAccount;
  protected readonly tool = signal<PickerTool>('listen');
  protected readonly point = linkedSignal(() => this.initialPoint());
  protected readonly listen = linkedSignal(() => this.initialListen());

  protected readonly floorId = linkedSignal(() => {
    const plan = this.plan();
    const preferred =
      floorIdFromPlanId(this.initialListen()?.planId) ??
      floorIdFromPlanId(this.initialPoint()?.planId);
    return plan?.floors.find((floor) => floor.id === preferred)?.id ?? plan?.floors[0]?.id ?? '';
  });
  protected readonly floor = computed(
    () => this.plan()?.floors.find((floor) => floor.id === this.floorId()) ?? null,
  );

  protected readonly listenRoom = computed(() => this.describe(this.listen()));
  protected readonly originRoom = computed(() => this.describe(this.point()));
  protected readonly originOnPdf = computed(() => {
    const point = this.point();
    return !!point && !floorIdFromPlanId(point.planId);
  });

  protected readonly markers = computed<PlanMarker[]>(() => {
    const floor = this.floor();
    if (!floor) {
      return [];
    }
    const planId = planIdForFloor(floor.id);
    const markers: PlanMarker[] = [];
    const listen = this.listen();
    if (listen && listen.planId === planId) {
      markers.push({ id: 'listen', kind: 'listen', x: listen.x, y: listen.y, label: 'Dove eri' });
    }
    const origin = this.point();
    if (origin && origin.planId === planId) {
      markers.push({
        id: 'origin',
        kind: 'origin',
        x: origin.x,
        y: origin.y,
        label: 'Origine percepita (ipotesi)',
      });
    }
    return markers;
  });

  // Planimetria PDF: funzione precedente, usata solo se non esiste una piantina.
  protected readonly rooms = signal<PlanRoom[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly imageUrl = signal('');
  protected readonly roomId = linkedSignal(() => {
    const rooms = this.rooms();
    const preferred = this.point()?.planId;
    return rooms.find((room) => room.id === preferred)?.id ?? rooms[0]?.id ?? '';
  });
  protected readonly room = computed(
    () => this.rooms().find((item) => item.id === this.roomId()) ?? null,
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
  }

  async ngOnInit(): Promise<void> {
    try {
      const scope = this.context.planScope();
      const stored = scope ? await PlanStore.load(scope) : undefined;
      this.rooms.set(stored?.rooms ?? []);
    } catch {
      this.error.set('Impossibile leggere la planimetria PDF salvata su questo dispositivo.');
    } finally {
      this.loading.set(false);
    }
  }

  protected onPick(pick: PlanPick): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    const planId = planIdForFloor(floor.id);
    if (this.tool() === 'listen') {
      const point: ListeningPoint = { x: pick.x, y: pick.y, planId };
      this.listen.set(point);
      this.listenChange.emit(pick.room ? { ...point, roomName: pick.room.name } : point);
    } else {
      this.setPoint({ x: pick.x, y: pick.y, planId });
    }
  }

  protected clearListen(): void {
    this.listen.set(null);
    this.listenChange.emit(null);
  }

  protected clearPoint(): void {
    this.setPoint(null);
  }

  protected selectRoom(id: string): void {
    this.roomId.set(id);
  }

  protected selectPdfPoint(event: MouseEvent): void {
    const room = this.room();
    const image = (event.currentTarget as HTMLElement).querySelector('img');
    const rect = image?.getBoundingClientRect();
    if (!room || !rect || rect.width <= 0 || rect.height <= 0) {
      return;
    }
    this.setPoint({
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
      planId: room.id,
    });
  }

  protected onPdfKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const room = this.room();
      if (room) {
        this.setPoint({ x: 0.5, y: 0.5, planId: room.id });
      }
    }
  }

  protected hasPdfPointOnRoom(roomId: string): boolean {
    const point = this.point();
    return !!point && (point.planId ?? this.rooms()[0]?.id) === roomId;
  }

  protected pdfPointRoomLabel(): string {
    const point = this.point();
    const roomId = point?.planId ?? this.rooms()[0]?.id;
    return this.rooms().find((room) => room.id === roomId)?.label ?? 'un altro locale';
  }

  private setPoint(point: PlanPoint | null): void {
    this.point.set(point);
    this.pointChange.emit(point);
  }

  private describe(point: PlanPoint | null): string {
    const floor = findFloor(this.plan(), point?.planId);
    if (!point || !floor) {
      return '';
    }
    const place = describePoint(floor, point.x, point.y);
    const multiple = (this.plan()?.floors.length ?? 0) > 1;
    return multiple && place !== floor.label ? `${place} · ${floor.label}` : place;
  }
}
