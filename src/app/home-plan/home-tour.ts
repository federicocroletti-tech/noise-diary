import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { roomCeiling } from './home-plan-3d.geometry';
import { roomAt } from './home-plan.geometry';
import { HomeFloor, HomePoint } from './home-plan.model';
import {
  advanceTour,
  buildTour,
  findTourPath,
  tourBearing,
  TourLayout,
  TourStop,
} from './home-tour-path';
import { HomeTourScene, TourPose } from './home-tour-scene';
import { PlanViewFullscreen } from './plan-view-fullscreen';

const WALK_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
const EYE_HEIGHT = 163;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.4;

@Component({
  selector: 'app-home-tour',
  imports: [PlanViewFullscreen],
  templateUrl: './home-tour.html',
  styleUrl: './home-tour.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeTour {
  readonly floor = input.required<HomeFloor>();
  private readonly viewport = viewChild<ElementRef<HTMLCanvasElement>>('viewport');
  protected readonly tour = computed(() => buildTour(this.floor()));
  protected readonly renderError = signal('');
  protected readonly feedback = signal('');
  protected readonly room = signal('');
  protected readonly currentRoomId = signal('');
  protected readonly destination = signal('');
  protected readonly guided = signal(false);
  protected readonly zoomLevel = signal(1);
  protected readonly zoomPercent = computed(() => Math.round(100 * this.zoomLevel()));
  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;
  private readonly keys = new Set<string>();
  private layout: TourLayout | null = null;
  private renderer: HomeTourScene | null = null;
  private pose: TourPose | null = null;
  private path: HomePoint[] = [];
  private queue: TourStop[] = [];
  private pause = 0;
  private frame = 0;
  private lastFrame = 0;
  private pointer: { id: number; x: number; y: number; dragged: boolean } | null = null;

  constructor() {
    effect((onCleanup) => {
      const canvas = this.viewport()?.nativeElement;
      const layout = this.tour();
      if (!canvas || !layout.start) return;
      this.renderError.set('');
      this.feedback.set('');
      let renderer: HomeTourScene;
      try {
        renderer = new HomeTourScene(canvas, layout);
      } catch {
        this.renderError.set(
          'Il motore 3D non si è avviato. Verifica che WebGL sia attivo o torna allo spaccato.',
        );
        return;
      }
      this.renderer = renderer;
      this.layout = layout;
      const resize = () => {
        renderer.resize(canvas.clientWidth, canvas.clientHeight);
        this.draw();
      };
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
      observer?.observe(canvas);
      const lost = (event: Event) => {
        event.preventDefault();
        this.stop();
        this.renderer = null;
        this.renderError.set(
          'La grafica 3D è stata interrotta. Torna allo spaccato e riapri la visita.',
        );
      };
      canvas.addEventListener('webglcontextlost', lost);
      this.reset();
      resize();
      onCleanup(() => {
        this.stop();
        observer?.disconnect();
        canvas.removeEventListener('webglcontextlost', lost);
        this.renderer = null;
        this.layout = null;
        this.pose = null;
        this.pointer = null;
        renderer.dispose();
      });
    });
  }

  protected reset(): void {
    const start = this.layout?.start;
    if (!start) return;
    this.stop();
    this.feedback.set('');
    this.pose = { ...start.point, yaw: start.yaw, eye: EYE_HEIGHT, pitch: 0 };
    this.resetZoom();
  }

  protected visit(stop: TourStop): void {
    this.stop();
    this.goTo(stop);
  }

  protected startGuide(): void {
    if (!this.layout?.start) return;
    this.reset();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.feedback.set('Con movimento ridotto attivo, scegli una stanza alla volta.');
      return;
    }
    this.queue = [...this.layout.stops];
    this.guided.set(true);
    this.nextStop();
  }

  private nextStop(): void {
    const next = this.queue.shift();
    if (!next || !this.goTo(next)) this.stop();
  }

  private goTo(stop: TourStop): boolean {
    const { layout, pose } = this;
    if (!layout || !pose || !this.renderer) return false;
    const path = findTourPath(layout, pose, stop.point);
    if (!path) {
      this.feedback.set(
        `Non c’è un passaggio percorribile verso ${stop.room.name} nella piantina.`,
      );
      return false;
    }
    this.feedback.set('');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const previous = path.at(-2) ?? pose;
      if (previous.x !== stop.point.x || previous.y !== stop.point.y) {
        pose.yaw = tourBearing(previous, stop.point);
      }
      Object.assign(pose, stop.point, { pitch: 0 });
      this.draw();
      return true;
    }
    this.path = path;
    this.destination.set(stop.room.name);
    this.schedule();
    return true;
  }

  protected step(forward: number, sideways: number): void {
    this.stop();
    this.feedback.set('');
    if (!this.move(forward * 30, sideways * 30)) {
      this.feedback.set('Il passaggio è bloccato. Cerca una porta o cambia direzione.');
    }
    this.draw();
  }

  protected turn(yaw: number, pitch = 0): void {
    this.stop();
    if (this.pose) {
      this.pose.yaw += yaw;
      this.pose.pitch = Math.min(1.08, Math.max(-1.08, this.pose.pitch + pitch));
      this.draw();
    }
  }

  protected zoom(factor: number): void {
    this.setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoomLevel() * factor)));
  }

  protected resetZoom(): void {
    this.setZoom(1);
  }

  protected onWheel(event: WheelEvent): void {
    if ((!event.ctrlKey && !event.metaKey) || event.deltaY === 0) return;
    event.preventDefault();
    this.zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }

  private setZoom(level: number): void {
    this.zoomLevel.set(level);
    this.renderer?.setZoom(level);
    this.draw();
  }

  protected keyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === '+' || key === '=' || key === '-' || key === '0') {
      event.preventDefault();
      if (key === '0') this.resetZoom();
      else this.zoom(key === '-' ? 1 / 1.2 : 1.2);
      return;
    }
    if (!WALK_KEYS.has(key)) return;
    event.preventDefault();
    if (this.path.length || this.guided()) this.stop();
    this.keys.add(key);
    this.feedback.set('');
    this.schedule();
  }

  protected keyUp(event: KeyboardEvent): void {
    this.keys.delete(event.key.toLowerCase());
  }

  protected clearKeys(): void {
    this.keys.clear();
  }

  protected pointerDown(event: PointerEvent, canvas: HTMLCanvasElement): void {
    if (event.button !== 0 || !event.isPrimary) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
  }

  protected pointerMove(event: PointerEvent): void {
    const { pointer, pose } = this;
    if (!pointer || pointer.id !== event.pointerId || !pose) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragged) {
      if (Math.hypot(dx, dy) < 5) return;
      pointer.dragged = true;
      this.stop();
    }
    pose.yaw -= dx * 0.0055;
    pose.pitch = Math.min(1.08, Math.max(-1.08, pose.pitch - dy * 0.0055));
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    this.draw();
  }

  protected pointerEnd(event: PointerEvent): void {
    if (event.pointerId === this.pointer?.id) this.pointer = null;
  }

  protected stop(): void {
    this.path = [];
    this.queue = [];
    clearTimeout(this.pause);
    this.guided.set(false);
    this.destination.set('');
    this.keys.clear();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastFrame = 0;
  }

  private schedule(): void {
    if (!this.frame) this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  private tick(time: number): void {
    this.frame = 0;
    const elapsed = this.lastFrame ? Math.min(0.05, (time - this.lastFrame) / 1000) : 1 / 60;
    this.lastFrame = time;
    const { pose } = this;
    if (!pose || !this.renderer) return;
    const next = this.path[0];
    if (next) {
      const distance = Math.hypot(next.x - pose.x, next.y - pose.y);
      if (distance > 0.1) {
        const difference = tourBearing(pose, next) - pose.yaw;
        pose.yaw +=
          Math.atan2(Math.sin(difference), Math.cos(difference)) * Math.min(1, elapsed * 7);
        pose.pitch *= 1 - Math.min(1, elapsed * 4);
        const progress = Math.min(1, (elapsed * 120) / distance);
        pose.x += (next.x - pose.x) * progress;
        pose.y += (next.y - pose.y) * progress;
      }
      if (distance <= elapsed * 120 || distance <= 0.1) {
        this.path.shift();
        if (!this.path.length) {
          const lastGuidedStop = this.guided() && !this.queue.length;
          this.feedback.set(
            lastGuidedStop ? 'Visita guidata completata.' : `Arrivo: ${this.destination()}.`,
          );
          this.destination.set('');
          if (lastGuidedStop) this.guided.set(false);
          else if (this.guided()) this.pause = window.setTimeout(() => this.nextStop(), 1100);
        }
      }
    } else if (this.keys.size) {
      const pressed = (...keys: string[]) => Number(keys.some((key) => this.keys.has(key)));
      pose.yaw += (pressed('arrowleft') - pressed('arrowright')) * elapsed * 1.65;
      const forward = pressed('arrowup', 'w') - pressed('arrowdown', 's');
      const sideways = pressed('d') - pressed('a');
      const stride = (elapsed * 105) / Math.max(Math.hypot(forward, sideways), 1);
      this.move(forward * stride, sideways * stride);
    }
    this.draw();
    if (this.path.length || this.keys.size) this.schedule();
    else this.lastFrame = 0;
  }

  private move(forward: number, sideways: number): boolean {
    const { layout, pose } = this;
    if (!layout || !pose || (forward === 0 && sideways === 0)) return false;
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    const next = advanceTour(layout, pose, {
      x: pose.x + sin * forward - cos * sideways,
      y: pose.y + cos * forward + sin * sideways,
    });
    if (next === pose) return false;
    Object.assign(pose, next);
    return true;
  }

  private draw(): void {
    const { layout, pose } = this;
    if (!layout || !pose || !this.renderer) return;
    const room = roomAt(layout.floor, pose.x, pose.y);
    const ceiling = room ? roomCeiling(room, layout.floor) : null;
    pose.eye = Math.min(EYE_HEIGHT, ceiling ? ceiling.height * 0.82 : EYE_HEIGHT);
    this.room.set(room?.name ?? 'Sulla soglia');
    this.currentRoomId.set(room?.id ?? '');
    this.renderer.render(pose);
  }
}
