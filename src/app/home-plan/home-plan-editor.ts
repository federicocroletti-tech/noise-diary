import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { HomePlanCanvas } from './home-plan-canvas';
import {
  HOME_AREA_KINDS,
  HOME_ROOM_KINDS,
  HomeArea,
  HomeAreaKind,
  HomeFloor,
  HomePlan,
  HomeRoom,
  HomeRoomKind,
  isCeilingHeight,
  MAX_CEILING_HEIGHT_CM,
  MIN_CEILING_HEIGHT_CM,
} from './home-plan.model';
import {
  clampRect,
  createArea,
  createFloor,
  createId,
  createRoom,
  HOME_AREA_KIND_LABELS,
  HOME_ROOM_KIND_LABELS,
  roomAreaSquareMeters,
} from './home-plan.geometry';
import { Icon } from '../shared/icon';

type Selection = { type: 'room' | 'area'; id: string } | null;
type RectField = 'x' | 'y' | 'width' | 'height';

function clonePlan(plan: HomePlan): HomePlan {
  return JSON.parse(JSON.stringify(plan)) as HomePlan;
}

@Component({
  selector: 'app-home-plan-editor',
  imports: [HomePlanCanvas, Icon],
  templateUrl: './home-plan-editor.html',
  styleUrl: './home-plan-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePlanEditor {
  readonly plan = input.required<HomePlan>();
  readonly initialFloorId = input('');
  /** Numero di episodi con posizione per piano: avvisa prima di modifiche che spostano i punti. */
  readonly usageByFloor = input<Readonly<Record<string, number>>>({});
  readonly busy = input(false);

  readonly save = output<HomePlan>();
  readonly cancel = output<void>();

  protected readonly roomKinds = HOME_ROOM_KINDS;
  protected readonly roomKindLabels = HOME_ROOM_KIND_LABELS;
  protected readonly areaKinds = HOME_AREA_KINDS;
  protected readonly areaKindLabels = HOME_AREA_KIND_LABELS;
  protected readonly areaOf = roomAreaSquareMeters;
  protected readonly minCeilingHeight = MIN_CEILING_HEIGHT_CM;
  protected readonly maxCeilingHeight = MAX_CEILING_HEIGHT_CM;
  protected readonly ceilingError = signal('');

  protected readonly draft = linkedSignal(() => clonePlan(this.plan()));
  protected readonly floorId = linkedSignal(() => this.initialFloorId() || this.plan().floors[0]?.id || '');
  protected readonly selection = signal<Selection>(null);
  protected readonly newRoomKind = signal<HomeRoomKind>('bedroom');
  protected readonly dirty = signal(false);

  protected readonly floor = computed<HomeFloor | null>(
    () =>
      this.draft().floors.find((floor) => floor.id === this.floorId()) ??
      this.draft().floors[0] ??
      null,
  );
  protected readonly selectedRoom = computed(() => {
    const selection = this.selection();
    return selection?.type === 'room'
      ? (this.floor()?.rooms.find((room) => room.id === selection.id) ?? null)
      : null;
  });
  protected readonly selectedArea = computed(() => {
    const selection = this.selection();
    return selection?.type === 'area'
      ? (this.floor()?.areas.find((area) => area.id === selection.id) ?? null)
      : null;
  });
  protected readonly totalArea = computed(() =>
    (this.floor()?.rooms ?? [])
      .filter((room) => room.kind !== 'balcony')
      .reduce((sum, room) => sum + roomAreaSquareMeters(room), 0)
      .toLocaleString('it-IT', { maximumFractionDigits: 1 }),
  );

  protected selectFloor(id: string): void {
    this.floorId.set(id);
    this.selection.set(null);
  }

  protected selectRoom(id: string | null): void {
    this.selection.set(id ? { type: 'room', id } : null);
  }

  protected selectArea(id: string): void {
    this.selection.set({ type: 'area', id });
  }

  protected renamePlan(name: string): void {
    this.updatePlan((plan) => ({ ...plan, name: name.slice(0, 80) }));
  }

  protected renameFloor(label: string): void {
    if (label.trim()) {
      this.updateCurrentFloor((current) => ({ ...current, label: label.slice(0, 80) }));
    }
  }

  protected setNeighbor(side: 'above' | 'below', value: string): void {
    const text = value.trim().slice(0, 80);
    this.updateCurrentFloor((current) => {
      const next: HomeFloor = { ...current };
      if (text) {
        next[side] = text;
      } else {
        delete next[side];
      }
      return next;
    });
  }

  protected resizeFloor(field: 'width' | 'height', value: number, element: HTMLInputElement): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    if (
      !Number.isFinite(value) ||
      ((this.usageByFloor()[floor.id] ?? 0) > 0 &&
        !confirm(
          'Cambiare le dimensioni del piano sposta in proporzione i punti già segnati negli episodi. Continuare?',
        ))
    ) {
      element.value = String(floor[field]);
      return;
    }
    const size = Math.min(Math.max(100, Math.round(value)), 10_000);
    element.value = String(size);
    this.updateCurrentFloor((current) => ({ ...current, [field]: size }));
  }

  protected addFloor(): void {
    const label = prompt('Nome del nuovo piano (es. Cantina, Mansarda):', 'Nuovo piano');
    if (label === null) {
      return;
    }
    const floor = createFloor(label);
    this.updatePlan((plan) => ({ ...plan, floors: [...plan.floors, floor] }));
    this.selectFloor(floor.id);
  }

  protected removeFloor(): void {
    const floor = this.floor();
    if (!floor || this.draft().floors.length <= 1) {
      return;
    }
    const used = this.usageByFloor()[floor.id] ?? 0;
    const warning = used
      ? ` ${used} episodi hanno una posizione su questo piano e non la mostreranno più.`
      : '';
    if (!confirm(`Eliminare il piano "${floor.label}"?${warning}`)) {
      return;
    }
    this.updatePlan((plan) => ({
      ...plan,
      floors: plan.floors.filter((item) => item.id !== floor.id),
    }));
    this.selectFloor(this.draft().floors[0]?.id ?? '');
  }

  protected addRoom(): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    const room = createRoom(floor, this.newRoomKind());
    this.updateCurrentFloor((current) => ({ ...current, rooms: [...current.rooms, room] }));
    this.selectRoom(room.id);
  }

  protected addArea(): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    const area = createArea(floor);
    this.updateCurrentFloor((current) => ({ ...current, areas: [...current.areas, area] }));
    this.selectArea(area.id);
  }

  protected duplicateRoom(room: HomeRoom): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    const copy = clampRect(
      {
        ...room,
        id: createId('stanza'),
        name: `${room.name} (copia)`,
        x: room.x + 40,
        y: room.y + 40,
      },
      floor,
    );
    this.updateCurrentFloor((current) => ({ ...current, rooms: [...current.rooms, copy] }));
    this.selectRoom(copy.id);
  }

  protected removeRoom(room: HomeRoom): void {
    if (!confirm(`Eliminare la stanza "${room.name}" dalla piantina?`)) {
      return;
    }
    this.updateCurrentFloor((current) => ({
      ...current,
      rooms: current.rooms.filter((item) => item.id !== room.id),
    }));
    this.selection.set(null);
  }

  protected removeArea(area: HomeArea): void {
    this.updateCurrentFloor((current) => ({
      ...current,
      areas: current.areas.filter((item) => item.id !== area.id),
    }));
    this.selection.set(null);
  }

  protected onRoomChange(room: HomeRoom): void {
    this.replaceRoom(room);
  }

  protected setRoomName(room: HomeRoom, name: string): void {
    if (name.trim()) {
      this.replaceRoom({ ...room, name: name.slice(0, 80) });
    }
  }

  protected setRoomKind(room: HomeRoom, kind: HomeRoomKind): void {
    this.replaceRoom({ ...room, kind });
  }

  protected setCeilingHeight(input: HTMLInputElement, room?: HomeRoom): void {
    const floor = this.floor();
    if (!floor) {
      return;
    }
    const target = room ?? floor;
    const value = input.valueAsNumber;
    const empty = input.value === '' && !input.validity.badInput;
    if (!empty && !isCeilingHeight(value)) {
      this.ceilingError.set(
        `Inserisci un’altezza intera tra ${this.minCeilingHeight} e ${this.maxCeilingHeight} cm.`,
      );
      input.value = target.ceilingHeightCm?.toString() ?? '';
      return;
    }
    this.ceilingError.set('');
    const withHeight = <T extends HomeFloor | HomeRoom>(item: T): T => {
      const next = { ...item };
      if (empty) {
        delete next.ceilingHeightCm;
      } else {
        next.ceilingHeightCm = value;
      }
      return next;
    };
    if (room) {
      this.replaceRoom(withHeight(room));
    } else {
      this.updateCurrentFloor(withHeight);
    }
  }

  protected setRoomRect(room: HomeRoom, field: RectField, value: number): void {
    if (Number.isFinite(value)) {
      this.replaceRoom(clampRect({ ...room, [field]: Math.round(value) }, this.floor()!));
    }
  }

  protected setAreaLabel(area: HomeArea, label: string): void {
    this.replaceArea({ ...area, label: label.slice(0, 80) });
  }

  protected setAreaKind(area: HomeArea, kind: HomeAreaKind): void {
    this.replaceArea({ ...area, kind });
  }

  protected setAreaRect(area: HomeArea, field: RectField, value: number): void {
    if (Number.isFinite(value)) {
      this.replaceArea(clampRect({ ...area, [field]: Math.round(value) }, this.floor()!));
    }
  }

  protected submit(): void {
    this.save.emit(this.draft());
  }

  protected requestCancel(): void {
    if (this.dirty() && !confirm('Abbandonare le modifiche non salvate alla piantina?')) {
      return;
    }
    this.cancel.emit();
  }

  private replaceRoom(room: HomeRoom): void {
    this.updateCurrentFloor((current) => ({
      ...current,
      rooms: current.rooms.map((item) => (item.id === room.id ? room : item)),
    }));
  }

  private replaceArea(area: HomeArea): void {
    this.updateCurrentFloor((current) => ({
      ...current,
      areas: current.areas.map((item) => (item.id === area.id ? area : item)),
    }));
  }

  private updateCurrentFloor(change: (floor: HomeFloor) => HomeFloor): void {
    const id = this.floor()?.id;
    this.updatePlan((plan) => ({
      ...plan,
      floors: plan.floors.map((floor) => (floor.id === id ? change(floor) : floor)),
    }));
  }

  private updatePlan(change: (plan: HomePlan) => HomePlan): void {
    this.draft.update(change);
    this.dirty.set(true);
  }
}
