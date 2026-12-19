import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../shared/icon';
import { NativeFileService } from '../services/native-file.service';
import { HomeFloor, HomeRoom } from './home-plan.model';
import { clampRect, roomAreaSquareMeters, roomAt, roomLabelAnchor, snapToGrid } from './home-plan.geometry';
import {
  buildPlanPdf,
  planFileName,
  rasterizeSvg,
  standalonePlanSvg,
} from './plan-export';
import {
  fullViewport,
  MAX_PLAN_ZOOM,
  MIN_PLAN_ZOOM,
  panViewport,
  PlanViewport,
  viewportBox,
  zoomViewport,
} from './plan-viewport';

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
  outline: string | undefined;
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

interface PanState {
  pointerId: number;
  startX: number;
  startY: number;
  start: PlanViewport;
  moved: boolean;
}

interface PinchState {
  distance: number;
  start: PlanViewport;
}

const CHAR_WIDTH_EM = 0.56;
const ZOOM_STEP = 1.5;
const PAN_THRESHOLD_PX = 5;
const EXPORT_LONG_SIDE_PX = 2400;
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
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:fullscreenchange)': 'onFullscreenChange()',
  },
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
  /** Barra con zoom, schermo intero ed esportazione PNG/PDF. */
  readonly tools = input(true);

  readonly pick = output<PlanPick>();
  readonly markerSelect = output<string>();
  readonly roomSelect = output<string | null>();
  readonly roomChange = output<HomeRoom>();

  protected readonly titleId = `home-plan-canvas-${++canvasCount}`;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly files = inject(NativeFileService);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly preview = signal<HomeRoom | null>(null);
  private drag: DragState | null = null;
  private suppressClick = false;
  private pan: PanState | null = null;
  private pinch: PinchState | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();

  private readonly viewport = signal<PlanViewport>(fullViewport(1, 1));
  protected readonly zoom = computed(() => this.viewport().zoom);
  protected readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  protected readonly canZoomIn = computed(() => this.zoom() < MAX_PLAN_ZOOM - 1e-6);
  protected readonly canZoomOut = computed(() => this.zoom() > MIN_PLAN_ZOOM + 1e-6);
  protected readonly showTools = computed(() => this.tools() && !this.compact());
  protected readonly fullscreen = signal(false);
  protected readonly fullscreenAvailable =
    typeof document !== 'undefined' && document.fullscreenEnabled === true;
  protected readonly exporting = signal<'png' | 'pdf' | null>(null);
  protected readonly exportError = signal('');

  protected readonly viewBox = computed(() => {
    const floor = this.floor();
    const box = viewportBox(this.viewport(), floor.width, floor.height);
    return `${box.x} ${box.y} ${box.width} ${box.height}`;
  });

  constructor() {
    effect(() => {
      const floor = this.floor();
      const key = `${floor.id}:${floor.width}x${floor.height}`;
      untracked(() => {
        if (key !== this.viewportKey) {
          this.viewportKey = key;
          this.viewport.set(fullViewport(floor.width, floor.height));
        }
      });
    });
  }

  private viewportKey = '';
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
      const { x: cx, y: cy } = roomLabelAnchor(room);
      const top = cy - ((lines.length - 1) * lineHeight) / 2 - (showArea ? lineHeight * 0.45 : 0);
      const lastLine = top + (lines.length - 1) * lineHeight;
      return {
        room,
        outline: room.outline
          ?.map(({ x, y }) => `${room.x + x * room.width},${room.y + y * room.height}`)
          .join(' '),
        lines: lines.map((text, index) => ({ text, y: top + index * lineHeight })),
        size,
        cx,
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
    if (this.suppressClick) {
      // Click generato alla fine di uno spostamento della vista: non è una scelta di posizione.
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
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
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
    if (this.pointers.has(event.pointerId)) {
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      this.moveViewport(event);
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
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) {
      this.pinch = null;
    }
    if (this.pan?.pointerId === event.pointerId) {
      if (this.pan.moved) {
        this.suppressClick = true;
        this.svg().nativeElement.releasePointerCapture?.(event.pointerId);
      }
      this.pan = null;
    }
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

  /** Inizio di uno spostamento della vista (un dito o mouse) o di un pizzico (due dita). */
  protected onSvgPointerDown(event: PointerEvent): void {
    if (this.drag || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }
    if (event.pointerType === 'mouse') {
      this.pointers.clear();
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pan = null;
      this.pinch = {
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        start: this.viewport(),
      };
      return;
    }
    if (this.pointers.size === 1 && this.zoom() > MIN_PLAN_ZOOM) {
      this.pan = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        start: this.viewport(),
        moved: false,
      };
    }
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (this.svg().nativeElement.hasPointerCapture?.(event.pointerId)) {
      return;
    }
    this.pointers.delete(event.pointerId);
    if (this.pan?.pointerId === event.pointerId) {
      this.pan = null;
    }
    if (this.pointers.size < 2) {
      this.pinch = null;
    }
  }

  protected onWheel(event: WheelEvent): void {
    // Senza Ctrl la rotella scorre la pagina; Ctrl + rotella (o il pizzico del touchpad) ingrandisce.
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    const factor = Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.01);
    this.zoomBy(factor, this.toPlanPoint(event) ?? undefined);
  }

  protected zoomIn(): void {
    this.zoomBy(ZOOM_STEP);
  }

  protected zoomOut(): void {
    this.zoomBy(1 / ZOOM_STEP);
  }

  protected resetZoom(): void {
    const floor = this.floor();
    this.viewport.set(fullViewport(floor.width, floor.height));
  }

  protected onToolsKeydown(event: KeyboardEvent): void {
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      this.zoomIn();
    } else if (event.key === '-') {
      event.preventDefault();
      this.zoomOut();
    } else if (event.key === '0') {
      event.preventDefault();
      this.resetZoom();
    }
  }

  protected async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await this.host.nativeElement.requestFullscreen();
      }
    } catch {
      this.exportError.set('Il browser non ha permesso lo schermo intero.');
    }
  }

  protected onFullscreenChange(): void {
    this.fullscreen.set(document.fullscreenElement === this.host.nativeElement);
  }

  protected async exportPng(): Promise<void> {
    await this.runExport('png', async (svgMarkup, width, height, background) => {
      const blob = await rasterizeSvg(svgMarkup, width, height, 'image/png', background);
      await this.files.saveOrShare(planFileName(this.floor().label, 'png'), blob);
    });
  }

  protected async exportPdf(): Promise<void> {
    await this.runExport('pdf', async (svgMarkup, width, height, background) => {
      const jpeg = await rasterizeSvg(svgMarkup, width, height, 'image/jpeg', background);
      const created = new Date().toLocaleString('it-IT', {
        dateStyle: 'short',
        timeStyle: 'short',
      });
      const pdf = buildPlanPdf({
        title: this.floor().label,
        subtitle: `${this.label()} · esportata il ${created}`,
        jpeg: new Uint8Array(await jpeg.arrayBuffer()),
        imageWidth: width,
        imageHeight: height,
      });
      await this.files.saveOrShare(planFileName(this.floor().label, 'pdf'), pdf);
    });
  }

  private async runExport(
    kind: 'png' | 'pdf',
    save: (svgMarkup: string, width: number, height: number, background: string) => Promise<void>,
  ): Promise<void> {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(kind);
    this.exportError.set('');
    try {
      const floor = this.floor();
      const scale = EXPORT_LONG_SIDE_PX / Math.max(floor.width, floor.height);
      const width = Math.round(floor.width * scale);
      const height = Math.round(floor.height * scale);
      const svg = this.svg().nativeElement;
      const background =
        getComputedStyle(this.host.nativeElement).getPropertyValue('--plan-bg').trim() || '#0b1626';
      await save(standalonePlanSvg(svg, floor, width, height), width, height, background);
    } catch (error) {
      this.exportError.set(
        error instanceof Error ? error.message : 'Impossibile esportare la piantina.',
      );
    } finally {
      this.exporting.set(null);
    }
  }

  private zoomBy(factor: number, anchor?: { x: number; y: number }): void {
    const floor = this.floor();
    this.viewport.set(zoomViewport(this.viewport(), floor.width, floor.height, factor, anchor));
  }

  private moveViewport(event: PointerEvent): void {
    const floor = this.floor();
    const rect = this.svg().nativeElement.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const startZoom = this.pinch.start.zoom;
      const factor = (startZoom * (distance / this.pinch.distance)) / this.viewport().zoom;
      const anchor = this.toPlanPoint({
        clientX: (a.x + b.x) / 2,
        clientY: (a.y + b.y) / 2,
      } as MouseEvent);
      this.zoomBy(factor, anchor ?? undefined);
      this.suppressClick = true;
      return;
    }
    const pan = this.pan;
    if (!pan || pan.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - pan.startX;
    const dy = event.clientY - pan.startY;
    if (!pan.moved) {
      if (Math.hypot(dx, dy) < PAN_THRESHOLD_PX) {
        return;
      }
      pan.moved = true;
      this.svg().nativeElement.setPointerCapture?.(event.pointerId);
    }
    const matrix = this.svg().nativeElement.getScreenCTM?.();
    const unitsPerPixel = matrix?.a ? 1 / matrix.a : floor.width / pan.start.zoom / rect.width;
    this.viewport.set(
      panViewport(
        pan.start,
        floor.width,
        floor.height,
        -dx * unitsPerPixel,
        -dy * unitsPerPixel,
      ),
    );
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
