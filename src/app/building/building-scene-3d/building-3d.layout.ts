import { BuildingRegistry, CommonSpace, levelLabel, Staircase } from '../building.model';
import { UnitView } from '../building.query';

/** Misure in pixel della scena: x = larghezza, y = profondità, z = altezza. */
export const UNIT_W = 64;
export const UNIT_D = 56;
export const UNIT_H = 30;
export const GAP = 6;
export const CORE_W = 28;
export const STAIRCASE_GAP = 56;
const FLOOR_GAP = 6;
const EXPLODED_GAP = 40;

export interface Box3d {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export interface UnitBox extends Box3d {
  view: UnitView;
  /** Dentro la scala e il piano isolati dai filtri. */
  isolated: boolean;
}

export interface CoreBox extends Box3d {
  staircase: Staircase;
  /** Spazio comune da aprire toccando il vano scala (vano o ascensore), se registrato. */
  spaceId: string | null;
  /** Parti comuni della scala con segnalazioni, interventi o documenti registrati. */
  highlighted: boolean;
  isolated: boolean;
  roof: (Box3d & { space: CommonSpace; highlighted: boolean }) | null;
}

export interface SlabBox extends Box3d {
  key: string;
  isolated: boolean;
}

export interface LevelMark {
  level: number;
  label: string;
  z: number;
}

export interface StaircaseMark {
  id: string;
  label: string;
  x: number;
  w: number;
  /** Quota della sommità della scala, per collocarne l'etichetta. */
  top: number;
}

export interface Scene3d {
  units: UnitBox[];
  cores: CoreBox[];
  slabs: SlabBox[];
  levels: LevelMark[];
  staircases: StaircaseMark[];
  width: number;
  depth: number;
  height: number;
}

export interface SceneOptions {
  staircaseId: string;
  level: number | null;
  exploded: boolean;
  personalData: boolean;
}

/**
 * Disposizione schematica: ogni scala è un blocco con il vano a sinistra e le unità affiancate
 * per piano, nell'ordine del pianerottolo. Non è una ricostruzione planimetrica.
 */
export function layoutScene(
  registry: BuildingRegistry,
  views: readonly UnitView[],
  options: SceneOptions,
): Scene3d {
  const floorHeight = UNIT_H + (options.exploded ? EXPLODED_GAP : FLOOR_GAP);
  const minLevel = Math.min(...registry.staircases.map((staircase) => staircase.minLevel));
  const maxLevel = Math.max(...registry.staircases.map((staircase) => staircase.maxLevel));
  const zOf = (level: number) => (level - minLevel) * floorHeight;
  const inIsolation = (staircaseId: string, level: number | null) =>
    (!options.staircaseId || options.staircaseId === staircaseId) &&
    (options.level === null || level === null || options.level === level);

  const scene: Scene3d = {
    units: [],
    cores: [],
    slabs: [],
    levels: [],
    staircases: [],
    width: 0,
    depth: UNIT_D,
    height: zOf(maxLevel) + UNIT_H,
  };
  let offset = 0;
  for (const staircase of registry.staircases) {
    const byLevel = new Map<number, UnitView[]>();
    for (const view of views) {
      if (view.unit.staircaseId === staircase.id) {
        byLevel.set(view.unit.level, [...(byLevel.get(view.unit.level) ?? []), view]);
      }
    }
    const perLevel = Math.max(1, ...[...byLevel.values()].map((items) => items.length));
    const blockWidth = CORE_W + GAP + perLevel * (UNIT_W + GAP);
    for (let level = staircase.minLevel; level <= staircase.maxLevel; level += 1) {
      scene.slabs.push({
        key: `${staircase.id}|${level}`,
        x: offset - 4,
        y: -4,
        z: zOf(level) - 3,
        w: blockWidth + 8,
        d: UNIT_D + 8,
        h: 3,
        isolated: inIsolation(staircase.id, level),
      });
      (byLevel.get(level) ?? []).forEach((view, index) => {
        scene.units.push({
          view,
          x: offset + CORE_W + GAP + index * (UNIT_W + GAP),
          y: 0,
          z: zOf(level),
          w: UNIT_W,
          d: UNIT_D,
          h: UNIT_H,
          isolated: inIsolation(staircase.id, level),
        });
      });
    }
    const spaces = registry.spaces.filter((space) => space.staircaseId === staircase.id);
    const hasReferences = (items: readonly CommonSpace[]) =>
      options.personalData && items.some((space) => space.references.length > 0);
    const core = spaces.filter((space) => space.kind !== 'roof');
    const roof = spaces.find((space) => space.kind === 'roof') ?? null;
    const top = zOf(staircase.maxLevel) + UNIT_H;
    scene.cores.push({
      staircase,
      spaceId: core.find((space) => space.kind === 'stairwell')?.id ?? core[0]?.id ?? null,
      highlighted: hasReferences(core),
      isolated: inIsolation(staircase.id, null),
      x: offset,
      y: 0,
      z: zOf(staircase.minLevel),
      w: CORE_W,
      d: UNIT_D,
      h: top - zOf(staircase.minLevel),
      roof: roof
        ? {
            space: roof,
            highlighted: hasReferences([roof]),
            x: offset,
            y: UNIT_D / 4,
            z: top,
            w: CORE_W,
            d: UNIT_D / 2,
            h: 16,
          }
        : null,
    });
    scene.staircases.push({
      id: staircase.id,
      label: staircase.label,
      x: offset,
      w: blockWidth,
      top: roof ? top + 16 : top,
    });
    offset += blockWidth + STAIRCASE_GAP;
  }
  for (let level = maxLevel; level >= minLevel; level -= 1) {
    scene.levels.push({ level, label: levelLabel(level, registry.levelNames), z: zOf(level) });
  }
  scene.width = Math.max(0, offset - STAIRCASE_GAP);
  return scene;
}
