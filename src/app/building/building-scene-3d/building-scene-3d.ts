import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import { BUILDING_ICONS } from '../building-icons';
import { BuildingRegistry } from '../building.model';
import { UnitView } from '../building.query';
import { Box3d, CoreBox, layoutScene } from './building-3d.layout';

const MIN_TILT = 18;
const MAX_TILT = 80;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.6;
const DEFAULT_VIEW = { azimuth: -28, tilt: 58, zoom: 1 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Vista 3D schematica: stessi dati, filtri e selezione della vista 2D. */
@Component({
  selector: 'app-building-scene-3d',
  imports: [Icon],
  templateUrl: './building-scene-3d.html',
  styleUrl: './building-scene-3d.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingScene3d {
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');

  readonly registry = input.required<BuildingRegistry>();
  /** Tutte le unità: scala e piano dei filtri isolano senza nascondere il contesto. */
  readonly views = input.required<readonly UnitView[]>();
  readonly staircaseId = input('');
  readonly level = input<number | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly personalData = input(false);
  readonly select = output<string>();

  protected readonly icons = BUILDING_ICONS;
  protected readonly supported =
    typeof CSS === 'undefined' || typeof CSS.supports !== 'function'
      ? true
      : CSS.supports('transform-style', 'preserve-3d');
  protected readonly azimuth = signal(DEFAULT_VIEW.azimuth);
  protected readonly tilt = signal(DEFAULT_VIEW.tilt);
  protected readonly zoom = signal(DEFAULT_VIEW.zoom);
  protected readonly exploded = signal(false);
  protected readonly hideOthers = signal(false);
  private readonly size = signal({ width: 800, height: 520 });

  protected readonly isolating = computed(() => !!this.staircaseId() || this.level() !== null);
  protected readonly scene = computed(() =>
    layoutScene(this.registry(), this.views(), {
      staircaseId: this.staircaseId(),
      level: this.level(),
      exploded: this.exploded(),
      personalData: this.personalData(),
    }),
  );
  protected readonly units = computed(() =>
    this.hideOthers() ? this.scene().units.filter((box) => box.isolated) : this.scene().units,
  );
  protected readonly cores = computed(() =>
    this.hideOthers() ? this.scene().cores.filter((box) => box.isolated) : this.scene().cores,
  );
  /** Scala che fa entrare la proiezione dell'edificio (etichette comprese) nella vista. */
  private readonly fit = computed(() => {
    const scene = this.scene();
    const { width, height } = this.size();
    const azimuth = (this.azimuth() * Math.PI) / 180;
    const tilt = (this.tilt() * Math.PI) / 180;
    const ground =
      scene.width * Math.abs(Math.sin(azimuth)) + scene.depth * Math.abs(Math.cos(azimuth));
    const projectedWidth =
      scene.width * Math.abs(Math.cos(azimuth)) + scene.depth * Math.abs(Math.sin(azimuth)) + 140;
    const projectedHeight = scene.height * Math.sin(tilt) + ground * Math.cos(tilt) + 90;
    return clamp(
      Math.min((width - 24) / projectedWidth, (height - 24) / projectedHeight),
      0.25,
      1.8,
    );
  });
  protected readonly camera = computed(() => {
    const scale = this.fit() * this.zoom();
    return `rotateX(${this.tilt()}deg) rotateZ(${this.azimuth()}deg) scale3d(${scale}, ${scale}, ${scale})`;
  });
  protected readonly world = computed(() => {
    const scene = this.scene();
    return `translate3d(${-scene.width / 2}px, ${-scene.depth / 2}px, ${-scene.height / 2}px)`;
  });
  /** Ruota un'etichetta in senso opposto alla camera: resta sempre leggibile. */
  protected readonly facing = computed(
    () => `rotateZ(${-this.azimuth()}deg) rotateX(${-this.tilt()}deg)`,
  );

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: { id: number; x: number; y: number; azimuth: number; tilt: number } | null = null;
  private dragged = false;
  private pinch: { distance: number; zoom: number } | null = null;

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

  protected place(box: Box3d): string {
    return `translate3d(${box.x}px, ${box.y}px, ${box.z}px)`;
  }

  protected billboard(x: number, y: number, z: number): string {
    return `translate3d(${x}px, ${y}px, ${z}px) ${this.facing()}`;
  }

  protected pick(id: string | null, enabled: boolean): void {
    if (id && enabled && !this.dragged) {
      this.select.emit(id);
    }
  }

  protected rotate(degrees: number): void {
    this.azimuth.update((value) => value + degrees);
  }

  protected incline(degrees: number): void {
    this.tilt.update((value) => clamp(value + degrees, MIN_TILT, MAX_TILT));
  }

  protected scale(factor: number): void {
    this.zoom.update((value) => clamp(value * factor, MIN_ZOOM, MAX_ZOOM));
  }

  protected reset(): void {
    this.azimuth.set(DEFAULT_VIEW.azimuth);
    this.tilt.set(DEFAULT_VIEW.tilt);
    this.zoom.set(DEFAULT_VIEW.zoom);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.rotate(-15),
      ArrowRight: () => this.rotate(15),
      ArrowUp: () => this.incline(-8),
      ArrowDown: () => this.incline(8),
      '+': () => this.scale(1.2),
      '=': () => this.scale(1.2),
      '-': () => this.scale(1 / 1.2),
      '0': () => this.reset(),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.dragged = false;
    if (this.pointers.size === 1) {
      this.drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        azimuth: this.azimuth(),
        tilt: this.tilt(),
      };
    } else if (this.pointers.size === 2) {
      this.drag = null;
      this.pinch = { distance: this.pointerDistance(), zoom: this.zoom() };
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) {
      return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const distance = this.pointerDistance();
      if (this.pinch.distance > 0) {
        this.zoom.set(
          clamp((this.pinch.zoom * distance) / this.pinch.distance, MIN_ZOOM, MAX_ZOOM),
        );
      }
      this.dragged = true;
      return;
    }
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!this.dragged && Math.hypot(dx, dy) > 5) {
      // La cattura parte solo da trascinamento avviato: un semplice tocco resta un clic sull'unità.
      this.dragged = true;
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }
    if (this.dragged) {
      this.azimuth.set(drag.azimuth + dx * 0.4);
      if (event.pointerType === 'mouse') {
        this.tilt.set(clamp(drag.tilt - dy * 0.3, MIN_TILT, MAX_TILT));
      }
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) {
      this.pinch = null;
    }
    if (this.pointers.size === 0) {
      this.drag = null;
      // Il clic che segue un trascinamento non deve aprire la scheda.
      setTimeout(() => (this.dragged = false));
    }
  }

  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.zoom.update((value) =>
      clamp(value * Math.exp(-event.deltaY * 0.0015), MIN_ZOOM, MAX_ZOOM),
    );
  }

  protected coreLabel(core: CoreBox): string {
    const flagged = core.highlighted ? ', con segnalazioni o interventi registrati' : '';
    return `Vano scala e parti comuni ${core.staircase.label}${flagged}`;
  }

  private pointerDistance(): number {
    const [first, second] = [...this.pointers.values()];
    return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
  }
}
