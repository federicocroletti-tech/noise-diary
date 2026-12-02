import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MapContext } from '../../floor-map/map-context.service';
import { Icon } from '../../shared/icon';
import { BuildingAccess } from '../building.access';
import { BUILDING_ICONS } from '../building-icons';
import {
  buildingLabel,
  BuildingRegistry,
  findElement,
  levelLabel,
  OCCUPANCY_STATES,
  parseBuilding,
  shortUnitLabel,
} from '../building.model';
import { HIGHLIGHT_LEGEND, LEGEND_TONES, spaceIcon } from '../building.presentation';
import {
  BuildingFilters,
  buildUnitViews,
  createSkeleton,
  EMPTY_FILTERS,
  generalSpaces,
  levelsOf,
  primaryMineUnit,
  StatusFilter,
  summarizeLinks,
  visibleStaircases,
} from '../building.query';
import { BuildingStore } from '../building.store';
import { BuildingCard } from '../building-card/building-card';
import { BuildingPlan2d } from '../building-plan-2d/building-plan-2d';
import { BuildingScene3d } from '../building-scene-3d/building-scene-3d';
import { BuildingSetup, SetupRequest } from '../building-setup/building-setup';

/** Sotto questa larghezza la scheda diventa un foglio a tutto schermo, come il dettaglio episodio. */
const SHEET_QUERY = '(max-width: 1099.98px)';
const MAX_FILE_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-building-page',
  imports: [BuildingCard, BuildingPlan2d, BuildingScene3d, BuildingSetup, Icon],
  templateUrl: './building-page.html',
  styleUrl: './building-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeCard()' },
})
export class BuildingPage implements OnDestroy {
  private readonly store = inject(BuildingStore);
  private readonly access = inject(BuildingAccess);
  private readonly context = inject(MapContext);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly query = toSignal(this.route.queryParamMap);
  private removeMediaListener: () => void = () => undefined;

  protected readonly caps = this.access.capabilities;
  protected readonly privacyMode = this.access.privacyMode;
  protected readonly registry = this.store.registry;
  protected readonly state = this.store.state;
  protected readonly storeError = this.store.error;
  protected readonly storeNotice = this.store.notice;
  protected readonly inAccount = this.store.inAccount;
  protected readonly encrypted = this.store.encrypted;
  protected readonly label = buildingLabel;
  protected readonly shortUnitLabel = shortUnitLabel;
  protected readonly spaceIcon = spaceIcon;
  protected readonly icons = BUILDING_ICONS;
  protected readonly legendTones = LEGEND_TONES;
  protected readonly highlightLegend = HIGHLIGHT_LEGEND;
  protected readonly suggestedStaircases = ['D', 'E'];

  protected readonly filters = signal<BuildingFilters>(EMPTY_FILTERS);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly setupMode = signal<'create' | 'add' | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly sheet = signal(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(SHEET_QUERY).matches
      : false,
  );

  protected readonly view = computed<'2d' | '3d'>(() =>
    this.query()?.get('vista') === '3d' && this.caps().view3d ? '3d' : '2d',
  );
  private readonly viewContext = computed(() => ({
    personalData: this.caps().personalData,
    diaryLinks: this.caps().diaryLinks,
  }));
  private readonly summaries = computed(() => {
    const registry = this.registry();
    return registry ? summarizeLinks(registry, this.context.events()) : new Map();
  });
  protected readonly views = computed(() => {
    const registry = this.registry();
    return registry
      ? buildUnitViews(registry, this.summaries(), this.filters(), this.viewContext())
      : [];
  });
  /** In 3D scala e piano isolano (il resto resta in trasparenza) invece di nascondere. */
  protected readonly views3d = computed(() => {
    const registry = this.registry();
    return registry && this.view() === '3d'
      ? buildUnitViews(
          registry,
          this.summaries(),
          { ...this.filters(), staircaseId: '', level: null },
          this.viewContext(),
        )
      : [];
  });
  protected readonly staircases = computed(() => {
    const registry = this.registry();
    return registry ? visibleStaircases(registry, this.filters()) : [];
  });
  protected readonly staircaseIds = computed(
    () => this.registry()?.staircases.map((staircase) => staircase.id) ?? [],
  );
  protected readonly allLevels = computed(() => levelsOf(this.staircases()));
  protected readonly levels = computed(() => levelsOf(this.staircases(), this.filters().level));
  protected readonly matchCount = computed(
    () => this.views().filter((view) => view.matches).length,
  );
  protected readonly highlightedCount = computed(
    () => this.views().filter((view) => view.highlight !== null).length,
  );
  protected readonly searchResults = computed(() =>
    this.filters().query.trim()
      ? this.views()
          .filter((view) => view.matches)
          .slice(0, 12)
      : [],
  );
  protected readonly general = computed(() => {
    const registry = this.registry();
    return registry ? generalSpaces(registry, this.filters()) : [];
  });
  protected readonly mineUnit = computed(() => {
    const registry = this.registry();
    return registry ? primaryMineUnit(registry) : null;
  });
  protected readonly selected = computed(() => findElement(this.registry(), this.selectedId()));
  protected readonly statusOptions = computed(() => {
    const caps = this.caps();
    const options: { value: StatusFilter; label: string }[] = [
      { value: 'all', label: 'Tutti' },
      { value: 'mine', label: 'Il mio appartamento' },
      { value: 'to-verify', label: 'Dati da verificare' },
    ];
    if (caps.diaryLinks) {
      options.splice(1, 0, { value: 'linked', label: 'Con episodi collegati' });
    }
    if (caps.personalData) {
      options.push(
        ...OCCUPANCY_STATES.map((state) => ({
          value: state as StatusFilter,
          label: buildingLabel(state, 'Altro uso'),
        })),
      );
    }
    return options;
  });
  protected readonly storageNote = computed(() => {
    if (this.inAccount()) {
      return 'Salvata nel tuo account: visibile solo a te.';
    }
    return this.encrypted() ? 'Cifrata in questo profilo locale.' : 'Salvata in questo browser.';
  });

  constructor() {
    effect(() => {
      const scope = this.context.diaryScope();
      untracked(() => (scope ? this.store.openScope(scope) : this.store.close()));
    });
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const query = window.matchMedia(SHEET_QUERY);
      const listener = (change: MediaQueryListEvent) => this.sheet.set(change.matches);
      query.addEventListener?.('change', listener);
      this.removeMediaListener = () => query.removeEventListener?.('change', listener);
    }
    effect(() => {
      document.body.classList.toggle('has-modal-sheet', this.sheet() && !!this.selected());
    });
    effect(() => {
      // Senza permesso sui dati personali non restano filtri che li rivelerebbero.
      const caps = this.caps();
      const status = this.filters().status;
      if (
        (!caps.diaryLinks && status === 'linked') ||
        (!caps.personalData && (OCCUPANCY_STATES as readonly string[]).includes(status))
      ) {
        this.filters.update((filters) => ({ ...filters, status: 'all' }));
      }
    });
  }

  ngOnDestroy(): void {
    this.removeMediaListener();
    document.body.classList.remove('has-modal-sheet');
    // I dati di terzi restano in memoria solo mentre la sezione è aperta.
    this.store.close();
  }

  protected levelName(level: number): string {
    return levelLabel(level, this.registry()?.levelNames ?? []);
  }

  protected setFilters(patch: Partial<BuildingFilters>): void {
    const next = { ...this.filters(), ...patch };
    const registry = this.registry();
    if (
      registry &&
      next.level !== null &&
      !levelsOf(visibleStaircases(registry, next)).includes(next.level)
    ) {
      next.level = null;
    }
    this.filters.set(next);
  }

  protected setLevel(value: string): void {
    this.setFilters({ level: value === '' ? null : Number(value) });
  }

  /** Piano su/giù tra quelli delle scale visibili; da "tutti" parte dal piano dell'unità scelta. */
  protected stepLevel(direction: 1 | -1): void {
    const levels = this.allLevels();
    const current = this.filters().level;
    if (!levels.length) {
      return;
    }
    if (current === null) {
      const selected = this.selected();
      const start = selected?.type === 'unit' ? selected.unit.level : this.mineUnit()?.level;
      this.setFilters({ level: start !== undefined && levels.includes(start) ? start : levels[0] });
      return;
    }
    const next = levels[levels.indexOf(current) - direction];
    if (next !== undefined) {
      this.setFilters({ level: next });
    }
  }

  protected canStep(direction: 1 | -1): boolean {
    const current = this.filters().level;
    if (current === null) {
      return this.allLevels().length > 0;
    }
    const levels = this.allLevels();
    return levels[levels.indexOf(current) - direction] !== undefined;
  }

  protected showMine(): void {
    const mine = this.mineUnit();
    if (mine) {
      this.setFilters({ staircaseId: '', level: mine.level, query: '', status: 'all' });
      this.select(mine.id);
    }
  }

  protected resetFilters(): void {
    this.filters.set(EMPTY_FILTERS);
  }

  protected select(id: string): void {
    this.selectedId.set(id);
  }

  protected closeCard(): void {
    const id = this.selectedId();
    if (!id) {
      return;
    }
    this.selectedId.set(null);
    queueMicrotask(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>(`[data-element-id="${CSS.escape(id)}"]`)
        ?.focus(),
    );
  }

  protected setView(view: '2d' | '3d'): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { vista: view === '3d' ? '3d' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected togglePrivacy(): void {
    const reserved = !this.privacyMode();
    this.privacyMode.set(reserved);
    this.message.set(
      reserved
        ? 'Modalità riservata attiva: nominativi, stati e collegamenti al diario sono nascosti e le modifiche bloccate.'
        : 'Modalità riservata disattivata.',
    );
  }

  protected async onSetup(request: SetupRequest): Promise<void> {
    const current = this.registry();
    const skeleton = createSkeleton(request.name, request.staircases);
    const next: BuildingRegistry =
      this.setupMode() === 'add' && current
        ? {
            ...current,
            staircases: [...current.staircases, ...skeleton.staircases],
            units: [...current.units, ...skeleton.units],
          }
        : skeleton;
    const done =
      this.setupMode() === 'add'
        ? 'Scala aggiunta: completa interni e dati nelle schede.'
        : 'Struttura creata: completa interni e dati nelle schede degli appartamenti.';
    if (await this.persist(next, done)) {
      this.setupMode.set(null);
    }
  }

  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.caps().edit) {
      return;
    }
    try {
      if (file.size > MAX_FILE_BYTES) {
        throw new Error('Il file della palazzina supera 2 MB.');
      }
      const registry = parseBuilding(await file.text());
      if (
        this.registry() &&
        !confirm(
          'Sostituire la palazzina attuale con quella del file? I dati attuali verranno sovrascritti.',
        )
      ) {
        return;
      }
      if (
        await this.persist(
          registry,
          `Palazzina importata: ${registry.staircases.length} scale e ${registry.units.length} unità.`,
        )
      ) {
        this.selectedId.set(null);
        this.setupMode.set(null);
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossibile importare il file.');
    }
  }

  protected async removeBuilding(): Promise<void> {
    if (
      !this.caps().edit ||
      !confirm(
        'Eliminare la palazzina da questo diario? Gli episodi restano nel diario, ma perderai struttura, nominativi, riferimenti e collegamenti.',
      )
    ) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.store.remove();
      this.selectedId.set(null);
      this.message.set('Palazzina eliminata da questo diario.');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Impossibile eliminare la palazzina.',
      );
    } finally {
      this.busy.set(false);
    }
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
