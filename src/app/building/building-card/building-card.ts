import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NoiseEvent } from '../../domain/noise-event.model';
import { eventTitle } from '../../domain/noise-labels';
import { MapContext } from '../../floor-map/map-context.service';
import { Icon } from '../../shared/icon';
import { BuildingAccess } from '../building.access';
import { BUILDING_ICONS } from '../building-icons';
import {
  BuildingReference,
  buildingLabel,
  BuildingRegistry,
  EVENT_LINK_RELATIONS,
  EventLinkRelation,
  findElement,
  levelLabel,
  NOT_AVAILABLE,
  Occupancy,
  OCCUPANCY_STATES,
  REFERENCE_KINDS,
  ReferenceKind,
  shortUnitLabel,
  SPACE_KINDS,
  SpaceKind,
  UNIT_KINDS,
  UnitKind,
  unitTitle,
  Verification,
  VERIFICATION_STATES,
} from '../building.model';
import {
  formatPeople,
  linkedEvents,
  parsePeople,
  relationsOf,
  withEventLink,
  withoutEventLink,
  withSpace,
  withUnit,
} from '../building.query';
import { BuildingStore } from '../building.store';

interface Draft {
  interno: string;
  label: string;
  kind: string;
  owners: string;
  occupants: string;
  occupancy: Occupancy;
  mine: boolean;
  notes: string;
  verification: Verification;
  source: string;
}

const EMPTY_REFERENCE = {
  kind: 'report' as ReferenceKind,
  title: '',
  date: '',
  note: '',
  source: '',
};
const VISIBLE_EVENTS = 12;

@Component({
  selector: 'app-building-card',
  imports: [DatePipe, Icon],
  templateUrl: './building-card.html',
  styleUrl: './building-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingCard {
  private readonly store = inject(BuildingStore);
  private readonly context = inject(MapContext);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly elementId = input.required<string>();
  readonly modal = input(false);
  readonly close = output<void>();
  readonly selectElement = output<string>();

  protected readonly caps = inject(BuildingAccess).capabilities;
  protected readonly label = buildingLabel;
  protected readonly notAvailable = NOT_AVAILABLE;
  protected readonly unitKinds = UNIT_KINDS;
  protected readonly spaceKinds = SPACE_KINDS;
  protected readonly occupancyStates = OCCUPANCY_STATES;
  protected readonly verificationStates = VERIFICATION_STATES;
  protected readonly linkRelations = EVENT_LINK_RELATIONS;
  protected readonly referenceKinds = REFERENCE_KINDS;
  protected readonly eventTitle = eventTitle;
  protected readonly shortUnitLabel = shortUnitLabel;
  protected readonly icons = BUILDING_ICONS;

  private readonly registry = this.store.registry;
  protected readonly element = computed(() => findElement(this.registry(), this.elementId()));
  protected readonly unit = computed(() => {
    const element = this.element();
    return element?.type === 'unit' ? element.unit : null;
  });
  protected readonly space = computed(() => {
    const element = this.element();
    return element?.type === 'space' ? element.space : null;
  });
  protected readonly staircase = computed(() => {
    const id = this.unit()?.staircaseId ?? this.space()?.staircaseId;
    return this.registry()?.staircases.find((item) => item.id === id) ?? null;
  });

  protected readonly title = computed(() => {
    const unit = this.unit();
    return unit ? unitTitle(unit) : (this.space()?.label ?? '');
  });

  protected readonly kicker = computed(() => {
    const unit = this.unit();
    const names = this.registry()?.levelNames ?? [];
    if (unit) {
      return `${this.staircase()?.label ?? ''} · ${levelLabel(unit.level, names)}`;
    }
    const space = this.space();
    const where = this.staircase()?.label ?? 'Intero edificio';
    return space && space.level !== null ? `${where} · ${levelLabel(space.level, names)}` : where;
  });

  protected readonly verification = computed(
    () => this.unit()?.verification ?? this.space()?.verification ?? 'to-verify',
  );

  protected readonly levelName = computed(() => {
    const level = this.unit()?.level ?? this.space()?.level ?? null;
    return level === null ? '' : levelLabel(level, this.registry()?.levelNames ?? []);
  });

  protected readonly relations = computed(() => {
    const registry = this.registry();
    return registry ? relationsOf(registry, this.elementId()) : [];
  });

  protected readonly linked = computed(() => {
    const registry = this.registry();
    return registry && this.caps().diaryLinks
      ? linkedEvents(registry, this.context.events(), this.elementId())
      : [];
  });
  protected readonly showAllEvents = signal(false);
  protected readonly visibleLinked = computed(() =>
    this.showAllEvents() ? this.linked() : this.linked().slice(0, VISIBLE_EVENTS),
  );

  protected readonly references = computed(
    () => this.unit()?.references ?? this.space()?.references ?? [],
  );

  protected readonly linkableEvents = computed(() =>
    this.context
      .events()
      .filter((event) => !event.deletedAt)
      .sort((first, second) => Date.parse(second.startedAt) - Date.parse(first.startedAt)),
  );

  protected readonly editing = linkedSignal<string, boolean>({
    source: this.elementId,
    computation: () => false,
  });
  protected readonly draft = signal<Draft | null>(null);
  protected readonly linkDraft = signal({
    eventId: '',
    relation: 'listening' as EventLinkRelation,
    note: '',
  });
  protected readonly referenceDraft = signal({ ...EMPTY_REFERENCE });
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      this.elementId();
      untracked(() => {
        this.message.set('');
        this.error.set('');
        this.showAllEvents.set(false);
        queueMicrotask(() => this.heading()?.nativeElement.focus());
      });
    });
    effect(() => {
      if (!this.caps().edit) {
        untracked(() => this.editing.set(false));
      }
    });
  }

  protected people(list: readonly { name: string; role: string }[]): string {
    return formatPeople(list).replace(/\n/g, ', ');
  }

  protected startEdit(): void {
    const unit = this.unit();
    const space = this.space();
    if (!this.caps().edit || (!unit && !space)) {
      return;
    }
    this.draft.set(
      unit
        ? {
            interno: unit.interno,
            label: unit.label,
            kind: unit.kind,
            owners: formatPeople(unit.owners),
            occupants: formatPeople(unit.occupants),
            occupancy: unit.occupancy,
            mine: unit.mine,
            notes: unit.notes,
            verification: unit.verification,
            source: unit.source,
          }
        : {
            interno: '',
            label: space!.label,
            kind: space!.kind,
            owners: '',
            occupants: '',
            occupancy: 'unknown',
            mine: false,
            notes: space!.notes,
            verification: space!.verification,
            source: space!.source,
          },
    );
    this.message.set('');
    this.error.set('');
    this.editing.set(true);
  }

  protected patchDraft(patch: Partial<Draft>): void {
    this.draft.update((draft) => (draft ? { ...draft, ...patch } : draft));
  }

  protected async saveDraft(): Promise<void> {
    const draft = this.draft();
    const registry = this.registry();
    const unit = this.unit();
    const space = this.space();
    if (!draft || !registry) {
      return;
    }
    let updated: BuildingRegistry;
    if (unit) {
      updated = withUnit(registry, {
        ...unit,
        interno: draft.interno.trim(),
        label: draft.label.trim(),
        kind: draft.kind as UnitKind,
        owners: parsePeople(draft.owners),
        occupants: parsePeople(draft.occupants),
        occupancy: draft.occupancy,
        mine: draft.mine,
        notes: draft.notes.trim(),
        verification: draft.verification,
        source: draft.source.trim(),
      });
    } else if (space) {
      if (!draft.label.trim()) {
        this.error.set('Indica un nome per lo spazio comune.');
        return;
      }
      updated = withSpace(registry, {
        ...space,
        label: draft.label.trim(),
        kind: draft.kind as SpaceKind,
        notes: draft.notes.trim(),
        verification: draft.verification,
        source: draft.source.trim(),
      });
    } else {
      return;
    }
    if (await this.persist(updated, 'Dati salvati.')) {
      this.editing.set(false);
    }
  }

  protected async addLink(): Promise<void> {
    const registry = this.registry();
    const draft = this.linkDraft();
    if (!registry || !draft.eventId) {
      this.error.set('Scegli un episodio da collegare.');
      return;
    }
    try {
      const updated = withEventLink(registry, {
        eventId: draft.eventId,
        targetId: this.elementId(),
        relation: draft.relation,
        note: draft.note.trim().slice(0, 2000),
        linkedAt: new Date().toISOString(),
      });
      if (await this.persist(updated, 'Episodio collegato.')) {
        this.linkDraft.set({ eventId: '', relation: 'listening', note: '' });
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Collegamento non riuscito.');
    }
  }

  protected async removeLink(event: NoiseEvent, relation: EventLinkRelation): Promise<void> {
    const registry = this.registry();
    if (
      !registry ||
      !confirm('Rimuovere il collegamento con questo episodio? L’episodio resta nel diario.')
    ) {
      return;
    }
    await this.persist(
      withoutEventLink(registry, { eventId: event.id, targetId: this.elementId(), relation }),
      'Collegamento rimosso.',
    );
  }

  protected async addReference(): Promise<void> {
    const draft = this.referenceDraft();
    const registry = this.registry();
    if (!registry || !draft.title.trim()) {
      this.error.set('Indica almeno il titolo del riferimento.');
      return;
    }
    const reference: BuildingReference = {
      id: `rif-${Date.now().toString(36)}`,
      kind: draft.kind,
      title: draft.title.trim().slice(0, 200),
      date: draft.date,
      note: draft.note.trim().slice(0, 2000),
      source: draft.source.trim().slice(0, 300),
    };
    if (
      await this.persist(
        this.withReferences([...this.references(), reference]),
        'Riferimento aggiunto.',
      )
    ) {
      this.referenceDraft.set({ ...EMPTY_REFERENCE });
    }
  }

  protected async removeReference(id: string): Promise<void> {
    if (!confirm('Rimuovere questo riferimento?')) {
      return;
    }
    await this.persist(
      this.withReferences(this.references().filter((reference) => reference.id !== id)),
      'Riferimento rimosso.',
    );
  }

  protected openEvent(id: string): void {
    void this.context.openInDiary(id);
  }

  private withReferences(references: BuildingReference[]): BuildingRegistry {
    const registry = this.registry() as BuildingRegistry;
    const unit = this.unit();
    const space = this.space();
    if (unit) {
      return withUnit(registry, { ...unit, references });
    }
    return space ? withSpace(registry, { ...space, references }) : registry;
  }

  private async persist(registry: BuildingRegistry, done: string): Promise<boolean> {
    if (!this.caps().edit) {
      this.error.set('Modifica non consentita in questa modalità.');
      return false;
    }
    this.busy.set(true);
    this.message.set('');
    this.error.set('');
    try {
      await this.store.save(registry);
      this.message.set(done);
      return true;
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Salvataggio non riuscito.');
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
