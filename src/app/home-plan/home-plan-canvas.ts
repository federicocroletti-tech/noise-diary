import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { HomeFloor, HomeRoom } from './home-plan.model';
import { clampRect, roomAreaSquareMeters, roomAt, snapToGrid } from './home-plan.geometry';

export type PlanMarkerKind = 'listen' | 'origin' | 'event';
export type PlanCanvasMode = 'view' | 'pick' | 'edit';

export interface PlanMarker {
  id: string;
  /** Coordinate in frazioni (0–1) di larghezza e altezza del piano. */
  x: number;
  y: number;
  kind: PlanMarkerKind;
  label: string;
  color?: string;
  active?: boolean;
}

export interface PlanPick {
  x: number;
  y: number;
  room: HomeRoom | null;
}

interface RoomView {
  room: HomeRoom;
  lines: { text: string; y: number }[];
  size: number;
  cx: number;
  area: { text: string; y: number } | null;
  badge: number;
}

interface DragState {
  room: HomeRoom;
  startX: number;
  startY: number;
  resize: boolean;
  pointerId: number;
  moved: boolean;
}

const CHAR_WIDTH_EM = 0.56;
let canvasCount = 0;

function splitLabel(name: string): string[] {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) {
    return [name.trim()];
  }
  let best: string[] = [name.trim()];
  let bestLength = Infinity;
  for (let index = 1; index < words.length; index += 1) {
    const lines = [words.slice(0, index).join(' '), words.slice(index).join(' ')];
    const longest = Math.max(...lines.map((line) => line.length));
    if (longest < bestLength) {
      best = lines;
      bestLength = longest;
    }
  }
  return best;
}

@Component({
  selector: 'app-home-plan-canvas',
  templateUrl: './home-plan-canvas.html',
  styleUrl: './home-plan-canvas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePlanCanvas {
  readonly floor = input.required<HomeFloor>();
  readonly markers = input<readonly PlanMarker[]>([]);
  readonly mode = input<PlanCanvasMode>('view');
  readonly selectedRoomId = input<string | null>(null);
  readonly highlightRoomId = input<string | null>(null);
  readonly roomBadges = input<Readonly<Record<string, number>>>({});
  readonly showLink = input(false);
  readonly compact = input(false);
  readonly label = input('Piantina');

  readonly pick = output<PlanPick>();
  readonly markerSelect = output<string>();
  readonly roomSelect = output<string | null>();
  readonly roomChange = output<HomeRoom>();

  protected readonly titleId = `home-plan-canvas-${++canvasCount}`;
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly preview = signal<HomeRoom | null>(null);
  private drag: DragState | null = null;
  private suppressClick = false;

  protected readonly viewBox = computed(() => `0 0 ${this.floor().width} ${this.floor().height}`);
  protected readonly aspectRatio = computed(() => `${this.floor().width} / ${this.floor().height}`);
  private readonly unit = computed(() => Math.max(this.floor().width, this.floor().height));
  protected readonly wall = computed(() => Math.min(14, Math.max(4, this.unit() / 130)));
  protected readonly fontSize = computed(() => this.unit() / (this.compact() ? 24 : 40));
  protected readonly markerRadius = computed(() => this.unit() / (this.compact() ? 34 : 60));

  protected readonly roomViews = computed<RoomView[]>(() => {
    const preview = this.preview();
    const base = this.fontSize();
    const badges = this.roomBadges();
    return this.floor().rooms.map((original) => {
      const room = preview?.id === original.id ? preview : original;
      const lines = splitLabel(room.name);
      const longest = Math.max(...lines.map((line) => line.length), 1);
      const showArea = !this.compact();
      const rows = lines.length * 1.2 + (showArea ? 1 : 0) + 0.3;
      const size = Math.max(
        base * 0.42,
        Math.min(base, (room.width * 0.9) / (longest * CHAR_WIDTH_EM), room.height / rows),
      );
      const lineHeight = size * 1.2;
      const cy = room.y + room.height / 2;
      const top = cy - ((lines.length - 1) * lineHeight) / 2 - (showArea ? lineHeight * 0.45 : 0);
      const lastLine = top + (lines.length - 1) * lineHeight;
      return {
        room,
        lines: lines.map((text, index) => ({ text, y: top + index * lineHeight })),
        size,
        cx: room.x + room.width / 2,
        area: showArea
          ? {
              text: `${roomAreaSquareMeters(room).toLocaleString('it-IT')} m²`,
              y: lastLine + lineHeight * 0.95,
            }
          : null,
        badge: badges[room.id] ?? 0,
      };
    });
  });

  protected readonly placedMarkers = computed(() => {
    const floor = this.floor();
    return this.markers().map((marker) => ({
      marker,
      cx: marker.x * floor.width,
      cy: marker.y * floor.height,
    }));
  });

  /** Etichette delle aree di contesto adattate allo spazio disponibile, anche su due righe. */
  protected readonly areaViews = computed(() => {
    const base = this.fontSize() * 0.72;
    return this.floor().areas.map((area) => {
      const lines = area.label ? splitLabel(area.label) : [];
      const longest = Math.max(...lines.map((line) => line.length), 1);
      const size = Math.max(
        base * 0.5,
        Math.min(
          base,
          (area.width * 0.9) / (longest * CHAR_WIDTH_EM),
          area.height / (lines.length * 1.3 + 0.2),
        ),
      );
      const lineHeight = size * 1.2;
      const top = area.y + area.height / 2 - ((lines.length - 1) * lineHeight) / 2;
      return {
        area,
        size,
        cx: area.x + area.width / 2,
        lines: lines.map((text, index) => ({ text, y: top + index * lineHeight })),
      };
    });
  });

  /** Freccia dall'origine percepita alla posizione di ascolto. */
  protected readonly link = computed(() => {
    if (!this.showLink()) {
      return null;
    }
    const points = this.placedMarkers();
    const origin = points.find((point) => point.marker.kind === 'origin');
    const listen = points.find((point) => point.marker.kind === 'listen');
    if (!origin || !listen) {
      return null;
    }
    const radius = this.markerRadius();
    const dx = listen.cx - origin.cx;
    const dy = listen.cy - origin.cy;
    const length = Math.hypot(dx, dy);
    if (length < radius * 3.2) {
      return null;
    }
    const ux = dx / length;
    const uy = dy / length;
    const x1 = origin.cx + ux * radius * 1.3;
    const y1 = origin.cy + uy * radius * 1.3;
    const x2 = listen.cx - ux * radius * 1.35;
    const y2 = listen.cy - uy * radius * 1.35;
    const head = radius * 0.9;
    const arrow = [
      [x2, y2],
      [x2 - ux * head - uy * head * 0.6, y2 - uy * head + ux * head * 0.6],
      [x2 - ux * head + uy * head * 0.6, y2 - uy * head - ux * head * 0.6],
    ]
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
    return { x1, y1, x2: x2 - ux * head * 0.8, y2: y2 - uy * head * 0.8, arrow };
  });

  protected roomAriaLabel(room: HomeRoom): string {
    const area = `${roomAreaSquareMeters(room).toLocaleString('it-IT')} metri quadrati`;
    switch (this.mode()) {
      case 'pick':
        return `Segna la posizione in ${room.name}`;
      case 'edit':
        return `${room.name}, ${area}. Frecce per spostare, Maiusc per passi ampi.`;
      default:
        return `${room.name}, ${area}`;
    }
  }

  protected onSvgClick(event: MouseEvent): void {
    if (this.mode() === 'edit') {
      if (!this.suppressClick && !(event.target as Element | null)?.closest?.('.plan-room')) {
        this.roomSelect.emit(null);
      }
      this.suppressClick = false;
      return;
    }
    if (this.mode() !== 'pick') {
      return;
    }
    const point = this.toPlanPoint(event);
    if (point) {
      this.emitPick(point.x, point.y);
    }
  }

  protected onRoomKeydown(room: HomeRoom, event: KeyboardEvent): void {
    const mode = this.mode();
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (mode === 'pick') {
        // Sotto l'etichetta, così il segnaposto non copre il nome della stanza.
        this.emitPick(room.x + room.width / 2, room.y + room.height * 0.75);
      } else if (mode === 'edit') {
        this.roomSelect.emit(room.id);
      }
      return;
    }
    const step = event.shiftKey ? 50 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (mode === 'edit' && move) {
      event.preventDefault();
      this.roomSelect.emit(room.id);
      this.roomChange.emit(
        clampRect({ ...room, x: room.x + move[0], y: room.y + move[1] }, this.floor()),
      );
    }
  }

  protected onMarkerClick(markerId: string, event: Event): void {
    if (this.mode() === 'view') {
      event.stopPropagation();
      this.markerSelect.emit(markerId);
    }
  }

  protected onMarkerKeydown(markerId: string, event: KeyboardEvent): void {
    if (this.mode() === 'view' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      this.markerSelect.emit(markerId);
    }
  }

  protected onRoomPointerDown(room: HomeRoom, event: PointerEvent, resize = false): void {
    if (this.mode() !== 'edit' || event.button !== 0) {
      return;
    }
    const point = this.toPlanPoint(event);
    if (!point) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    this.roomSelect.emit(room.id);
    this.drag = {
      room,
      startX: point.x,
      startY: point.y,
      resize,
      pointerId: event.pointerId,
      moved: false,
    };
    this.svg().nativeElement.setPointerCapture?.(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }
    const point = this.toPlanPoint(event);
    if (!point) {
      return;
    }
    const dx = snapToGrid(point.x - drag.startX);
    const dy = snapToGrid(point.y - drag.startY);
    if (!drag.moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) {
      return;
    }
    drag.moved = true;
    const floor = this.floor();
    const { room } = drag;
    this.preview.set(
      drag.resize
        ? {
            ...room,
            width: Math.min(Math.max(20, room.width + dx), floor.width - room.x),
            height: Math.min(Math.max(20, room.height + dy), floor.height - room.y),
          }
        : clampRect({ ...room, x: room.x + dx, y: room.y + dy }, floor),
    );
  }

  protected onPointerUp(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }
    this.drag = null;
    this.svg().nativeElement.releasePointerCapture?.(event.pointerId);
    const preview = this.preview();
    this.preview.set(null);
    if (drag.moved && preview) {
      this.suppressClick = true;
      this.roomChange.emit(preview);
    }
  }

  private emitPick(x: number, y: number): void {
    const floor = this.floor();
    const px = Math.min(floor.width, Math.max(0, x));
    const py = Math.min(floor.height, Math.max(0, y));
    this.pick.emit({
      x: Math.round((px / floor.width) * 10_000) / 10_000,
      y: Math.round((py / floor.height) * 10_000) / 10_000,
      room: roomAt(floor, px, py),
    });
  }

  private toPlanPoint(event: MouseEvent): { x: number; y: number } | null {
    const svg = this.svg().nativeElement;
    const matrix = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
    if (matrix && typeof DOMPoint === 'function') {
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return { x: point.x, y: point.y };
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const floor = this.floor();
    return {
      x: ((event.clientX - rect.left) / rect.width) * floor.width,
      y: ((event.clientY - rect.top) / rect.height) * floor.height,
    };
  }
}
