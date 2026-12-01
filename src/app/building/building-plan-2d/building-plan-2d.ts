import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Icon } from '../../shared/icon';
import { BUILDING_ICONS } from '../building-icons';
import {
  buildingLabel,
  BuildingRegistry,
  CommonSpace,
  levelLabel,
  Staircase,
} from '../building.model';
import { spaceIcon, TONE_SYMBOLS } from '../building.presentation';
import { UnitView } from '../building.query';

function cellKey(staircaseId: string, level: number): string {
  return `${staircaseId}|${level}`;
}

/** Spaccato schematico: scale in colonna, piani in riga. Le posizioni non sono planimetriche. */
@Component({
  selector: 'app-building-plan-2d',
  imports: [Icon],
  templateUrl: './building-plan-2d.html',
  styleUrl: './building-plan-2d.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingPlan2d {
  readonly registry = input.required<BuildingRegistry>();
  readonly views = input.required<readonly UnitView[]>();
  readonly staircases = input.required<readonly Staircase[]>();
  readonly levels = input.required<readonly number[]>();
  readonly selectedId = input<string | null>(null);
  readonly personalData = input(false);
  readonly select = output<string>();

  protected readonly toneSymbols = TONE_SYMBOLS;
  protected readonly spaceIcon = spaceIcon;
  protected readonly icons = BUILDING_ICONS;
  protected readonly label = buildingLabel;

  private readonly units = computed(() => {
    const cells = new Map<string, UnitView[]>();
    for (const view of this.views()) {
      const key = cellKey(view.unit.staircaseId, view.unit.level);
      cells.set(key, [...(cells.get(key) ?? []), view]);
    }
    return cells;
  });

  private readonly spaces = computed(() => {
    const cells = new Map<string, CommonSpace[]>();
    for (const space of this.registry().spaces) {
      if (space.staircaseId !== null) {
        const key =
          space.level === null ? space.staircaseId : cellKey(space.staircaseId, space.level);
        cells.set(key, [...(cells.get(key) ?? []), space]);
      }
    }
    return cells;
  });

  protected levelName(level: number): string {
    return levelLabel(level, this.registry().levelNames);
  }

  protected unitsAt(staircaseId: string, level: number): UnitView[] {
    return this.units().get(cellKey(staircaseId, level)) ?? [];
  }

  protected spacesAt(staircaseId: string, level: number): CommonSpace[] {
    return this.spaces().get(cellKey(staircaseId, level)) ?? [];
  }

  protected staircaseSpaces(staircaseId: string): CommonSpace[] {
    return this.spaces().get(staircaseId) ?? [];
  }

  protected served(staircase: Staircase, level: number): boolean {
    return level >= staircase.minLevel && level <= staircase.maxLevel;
  }

  protected spaceLabel(space: CommonSpace): string {
    const references = space.references.length;
    const suffix =
      this.personalData() && references
        ? `, ${references === 1 ? '1 riferimento' : `${references} riferimenti`}`
        : '';
    return `${space.label}, ${buildingLabel(space.kind, 'Spazio comune')}${suffix}`;
  }
}
