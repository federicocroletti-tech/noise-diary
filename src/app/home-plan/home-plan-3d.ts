import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from '../shared/icon';
import { roomCeiling, roomWalls, WallPanel } from './home-plan-3d.geometry';
import { roomAreaSquareMeters, roomLabelAnchor } from './home-plan.geometry';
import { HomeFloor } from './home-plan.model';
import { PlanViewFullscreen } from './plan-view-fullscreen';

const DEFAULT_VIEW = { azimuth: 0, tilt: 46, zoom: 1 };
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.4;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

@Component({
  selector: 'app-home-plan-3d',
  imports: [Icon, PlanViewFullscreen],
  templateUrl: './home-plan-3d.html',
  styleUrl: './home-plan-3d.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePlan3d {
  readonly floor = input.required<HomeFloor>();

  protected readonly supported =
    typeof CSS === 'undefined' || typeof CSS.supports !== 'function'
      ? true
      : CSS.supports('transform-style', 'preserve-3d');
  protected readonly view = signal(DEFAULT_VIEW);
  protected readonly zoomPercent = computed(() => Math.round(100 * this.view().zoom));
  protected readonly aligned = computed(() => this.view().azimuth === 0 && this.view().tilt === 0);
  protected readonly fullWalls = signal(false);
  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;
  protected readonly selectedId = linkedSignal(() => this.floor().rooms[0]?.id ?? '');
  protected readonly area = roomAreaSquareMeters;
  protected readonly rooms = computed(() => {
    const floor = this.floor();
    return floor.rooms.map((room) => ({ room, ceiling: roomCeiling(room, floor) }));
  });
  protected readonly selected = computed(
    () => this.rooms().find(({ room }) => room.id === this.selectedId()) ?? null,
  );
  protected readonly scene = computed(() => {
    const floor = this.floor();
    const fullWalls = this.fullWalls();
    return this.rooms().map(({ room, ceiling }) => {
      const panels = ceiling ? roomWalls(room, floor, ceiling.height, fullWalls) : [];
      const top = panels.reduce((max, panel) => Math.max(max, panel.z + panel.height), 0);
      const anchor = roomLabelAnchor(room);
      const clip = room.outline?.map(({ x, y }) => `${x * 100}% ${y * 100}%`).join(', ');
      return {
        room,
        panels,
        top,
        floorClip: clip ? `polygon(${clip})` : null,
        labelTransform: `translate3d(${anchor.x - room.x}px, ${anchor.y - room.y}px, ${top + 5}px)`,
      };
    });
  });
  private readonly bounds = computed(() => {
    const rooms = this.floor().rooms;
    if (!rooms.length) {
      return { x: 0, y: 0, width: 1, depth: 1, height: 0 };
    }
    const x = Math.min(...rooms.map((room) => room.x));
    const y = Math.min(...rooms.map((room) => room.y));
    const width = Math.max(...rooms.map((room) => room.x + room.width)) - x;
    const depth = Math.max(...rooms.map((room) => room.y + room.height)) - y;
    const height = Math.max(0, ...this.scene().map(({ top }) => top));
    return { x, y, width, depth, height };
  });
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly size = signal({ width: 640, height: 420 });
  private readonly fit = computed(() => {
    const { width, depth, height } = this.bounds();
    const size = this.size();
    const view = this.view();
    const azimuth = (view.azimuth * Math.PI) / 180;
    const tilt = (view.tilt * Math.PI) / 180;
    const cos = Math.abs(Math.cos(azimuth));
    const sin = Math.abs(Math.sin(azimuth));
    const projectedWidth = width * cos + depth * sin;
    const projectedDepth = width * sin + depth * cos;
    return Math.min(
      Math.max(1, size.width - 36) / projectedWidth,
      Math.max(1, size.height - 54) / (projectedDepth * Math.cos(tilt) + height * Math.sin(tilt)),
    );
  });
  protected readonly camera = computed(() => {
    const { tilt, azimuth, zoom } = this.view();
    const scale = this.fit() * zoom;
    return `rotateX(${tilt}deg) rotateZ(${azimuth}deg) scale3d(${scale}, ${scale}, ${scale})`;
  });
  protected readonly world = computed(() => {
    const { x, y, width, depth, height } = this.bounds();
    return `translate3d(${-x - width / 2}px, ${-y - depth / 2}px, ${-height / 2}px)`;
  });
  protected readonly facing = computed(() => {
    const { tilt, azimuth } = this.view();
    return `rotateZ(${-azimuth}deg) rotateX(${-tilt}deg) scale(${1 / this.fit()})`;
  });
  private drag: { id: number; x: number; y: number; azimuth: number; tilt: number } | null = null;
  private dragged = false;

  constructor() {
    effect((onCleanup) => {
      const element = this.viewport()?.nativeElement;
      if (!element || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(([entry]) =>
        this.size.set({ width: entry.contentRect.width, height: entry.contentRect.height }),
      );
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  protected placePanel(panel: WallPanel): string {
    const { x, y, z, vertical } = panel;
    return `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${vertical ? 90 : 0}deg) rotateX(90deg)`;
  }

  protected selectFromScene(id: string): void {
    if (!this.dragged) {
      this.selectedId.set(id);
    }
  }

  protected orbit(azimuth: number, tilt = 0): void {
    this.view.update((view) => ({
      ...view,
      azimuth: (view.azimuth + azimuth) % 360,
      tilt: clamp(view.tilt + tilt, 0, 75),
    }));
  }

  protected zoom(factor: number): void {
    this.view.update((view) => ({ ...view, zoom: clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM) }));
  }

  protected resetView(): void {
    this.view.set(DEFAULT_VIEW);
  }

  protected alignToPlan(): void {
    this.view.set({ ...DEFAULT_VIEW, tilt: 0 });
  }

  protected onWheel(event: WheelEvent): void {
    if ((!event.ctrlKey && !event.metaKey) || event.deltaY === 0) return;
    event.preventDefault();
    this.zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.orbit(-15),
      ArrowRight: () => this.orbit(15),
      ArrowUp: () => this.orbit(0, -10),
      ArrowDown: () => this.orbit(0, 10),
      '+': () => this.zoom(1.2),
      '=': () => this.zoom(1.2),
      '-': () => this.zoom(1 / 1.2),
      '0': () => this.resetView(),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }

  protected pointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      return;
    }
    const { azimuth, tilt } = this.view();
    this.dragged = false;
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, azimuth, tilt };
  }

  protected pointerMove(event: PointerEvent, viewport: HTMLElement): void {
    const drag = this.drag;
    if (drag?.id !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!this.dragged) {
      if (Math.hypot(dx, dy) < 6) {
        return;
      }
      this.dragged = true;
      viewport.setPointerCapture(event.pointerId);
    }
    this.view.update((view) => ({
      ...view,
      azimuth: (drag.azimuth + dx * 0.45) % 360,
      tilt: clamp(drag.tilt + dy * 0.35, 0, 75),
    }));
  }

  protected pointerEnd(event: PointerEvent): void {
    // On touch, transferring capture from a room to the viewport bubbles a loss from the room.
    if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return;
    if (this.drag?.id === event.pointerId) {
      this.drag = null;
    }
  }
}
