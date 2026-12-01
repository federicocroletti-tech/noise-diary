import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NoiseEvent } from '../../domain/noise-event.model';
import { NOISE_ACTION_DISCLAIMER, suggestNoiseAction } from '../../domain/noise-action-suggestions';
import {
  eventTitle,
  formatDurationSeconds,
  intensityLabel,
  isNightTime,
  labelFor,
  sourceWithoutHypothesis,
  statusTone,
} from '../../domain/noise-labels';
import { HomePlanCanvas, PlanMarker } from '../../home-plan/home-plan-canvas';
import { findFloor } from '../../home-plan/home-plan.model';
import { describePoint } from '../../home-plan/home-plan.geometry';
import { HomePlanStore } from '../../home-plan/home-plan.store';
import { Icon } from '../../shared/icon';
import { splitTextLinks } from '../../shared/text-links';

@Component({
  selector: 'app-event-detail',
  imports: [DatePipe, RouterLink, Icon, HomePlanCanvas],
  templateUrl: './event-detail.html',
  styleUrl: './event-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventDetail {
  private readonly homePlans = inject(HomePlanStore);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly event = input.required<NoiseEvent>();
  readonly position = input(0);
  readonly total = input(0);
  /** Durante una registrazione non si cambia episodio né si apre la modifica. */
  readonly locked = input(false);
  readonly modal = input(false);

  readonly closed = output<void>();
  readonly edit = output<NoiseEvent>();
  readonly remove = output<NoiseEvent>();
  readonly previous = output<void>();
  readonly next = output<void>();

  protected readonly levels = [1, 2, 3, 4, 5] as const;
  protected readonly labelFor = labelFor;
  protected readonly actionDisclaimer = NOISE_ACTION_DISCLAIMER;

  protected readonly title = computed(() => eventTitle(this.event()));
  protected readonly tone = computed(() => statusTone(this.event().status));
  protected readonly night = computed(() => isNightTime(this.event().startedAt));
  protected readonly duration = computed(() => formatDurationSeconds(this.event().duration));
  protected readonly intensityText = computed(() => {
    const value = this.event().perceivedIntensity;
    return value === null ? 'Non indicata' : `${value}/5 · ${intensityLabel(value)}`;
  });
  protected readonly source = computed(() => sourceWithoutHypothesis(this.event().suspectedSource));
  protected readonly descriptionParts = computed(() => splitTextLinks(this.event().description));
  protected readonly noteParts = computed(() => splitTextLinks(this.event().notes));
  protected readonly suggestion = computed(() => suggestNoiseAction(this.event().eventType));

  protected readonly listenFloor = computed(() =>
    findFloor(this.homePlans.plan(), this.event().listenPlanId),
  );
  protected readonly originFloor = computed(() =>
    findFloor(this.homePlans.plan(), this.event().planId),
  );
  protected readonly mapFloor = computed(() => this.listenFloor() ?? this.originFloor());

  protected readonly listenRoom = computed(() => {
    const floor = this.listenFloor();
    const event = this.event();
    return floor && event.listenX !== undefined && event.listenY !== undefined
      ? describePoint(floor, event.listenX, event.listenY)
      : '';
  });

  protected readonly originRoom = computed(() => {
    const floor = this.originFloor();
    const event = this.event();
    return floor && event.planX !== undefined && event.planY !== undefined
      ? describePoint(floor, event.planX, event.planY)
      : '';
  });

  /** Punto salvato su una planimetria PDF (funzione precedente alla piantina). */
  protected readonly pdfPoint = computed(
    () => this.event().planX !== undefined && !this.originFloor(),
  );

  protected readonly markers = computed<PlanMarker[]>(() => {
    const floor = this.mapFloor();
    const event = this.event();
    if (!floor) {
      return [];
    }
    const markers: PlanMarker[] = [];
    if (
      this.listenFloor()?.id === floor.id &&
      event.listenX !== undefined &&
      event.listenY !== undefined
    ) {
      markers.push({
        id: 'listen',
        kind: 'listen',
        x: event.listenX,
        y: event.listenY,
        label: `Posizione di ascolto: ${this.listenRoom()}`,
      });
    }
    if (
      this.originFloor()?.id === floor.id &&
      event.planX !== undefined &&
      event.planY !== undefined
    ) {
      markers.push({
        id: 'origin',
        kind: 'origin',
        x: event.planX,
        y: event.planY,
        label: `Origine percepita (ipotesi): ${this.originRoom()}`,
      });
    }
    return markers;
  });

  focusHeading(): void {
    this.heading()?.nativeElement.focus();
  }

  constructor() {
    // Al primo rendering (anche se caricato in differita) il focus va al titolo del dettaglio.
    afterNextRender(() => this.focusHeading());
  }
}
