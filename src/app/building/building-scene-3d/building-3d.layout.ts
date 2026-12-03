import {
  BuildingGeometry,
  BuildingRegistry,
  BuildingUnit,
  CommonSpace,
  FootprintBlock,
  levelLabel,
  Staircase,
} from '../building.model';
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
  /** Profondità a cui collocare l'etichetta. */
  y: number;
  /** Quota della sommità della scala, per collocarne l'etichetta. */
  top: number;
}

/** Volume senza schede (scale non censite, piani senza unità registrate). */
export interface MassBox extends Box3d {
  key: string;
  isolated: boolean;
}

export interface NorthMark {
  x: number;
  y: number;
  angle: number;
}

export interface Scene3d {
  units: UnitBox[];
  cores: CoreBox[];
  slabs: SlabBox[];
  masses: MassBox[];
  levels: LevelMark[];
  staircases: StaircaseMark[];
  /** Presente solo con la forma reale. */
  north: NorthMark | null;
  /** Forma ricavata dalla geometria registrata invece dello schema a blocchi. */
  realShape: boolean;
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

/** Pixel per metro della forma reale. */
export const METER = 8;
const ROOF_H = 16;

type Isolation = (staircaseId: string, level: number | null) => boolean;

function isolation(options: SceneOptions): Isolation {
  return (staircaseId, level) =>
    (!options.staircaseId || options.staircaseId === staircaseId) &&
    (options.level === null || level === null || options.level === level);
}

function commonParts(
  registry: BuildingRegistry,
  staircaseId: string,
  personalData: boolean,
): { spaceId: string | null; highlighted: boolean; roof: CommonSpace | null; roofFlag: boolean } {
  const spaces = registry.spaces.filter((space) => space.staircaseId === staircaseId);
  const hasReferences = (items: readonly CommonSpace[]) =>
    personalData && items.some((space) => space.references.length > 0);
  const core = spaces.filter((space) => space.kind !== 'roof');
  const roof = spaces.find((space) => space.kind === 'roof') ?? null;
  return {
    spaceId: core.find((space) => space.kind === 'stairwell')?.id ?? core[0]?.id ?? null,
    highlighted: hasReferences(core),
    roof,
    roofFlag: roof ? hasReferences([roof]) : false,
  };
}

/** La forma reale si usa solo se ogni unità trova un corpo della sua scala al suo piano. */
function usableGeometry(registry: BuildingRegistry): BuildingGeometry | null {
  const geometry = registry.geometry;
  if (!geometry) {
    return null;
  }
  const covered = (unit: BuildingUnit) =>
    geometry.blocks.some(
      (block) =>
        block.kind === 'units' &&
        block.staircaseId === unit.staircaseId &&
        unit.level >= block.minLevel &&
        unit.level <= block.maxLevel,
    );
  return registry.units.every(covered) ? geometry : null;
}

/**
 * Unità di un piano ripartite fra i corpi della scala: prima quelle collocate dalla
 * planimetria, poi le altre in ordine di pianerottolo, in proporzione alla superficie.
 */
function distribute(
  blocks: readonly FootprintBlock[],
  views: readonly UnitView[],
): Map<string, UnitView[]> {
  const result = new Map(blocks.map((block) => [block.id, [] as UnitView[]]));
  const placed = new Set<string>();
  for (const block of blocks) {
    for (const id of block.unitIds) {
      const view = views.find((item) => item.unit.id === id);
      if (view) {
        result.get(block.id)!.push(view);
        placed.add(id);
      }
    }
  }
  const rest = views
    .filter((view) => !placed.has(view.unit.id))
    .sort((a, b) => a.unit.order - b.unit.order);
  const total = blocks.reduce((sum, block) => sum + block.w * block.d, 0);
  const quotas = blocks.map((block) => (rest.length * block.w * block.d) / total);
  const shares = quotas.map(Math.floor);
  const byRemainder = quotas
    .map((quota, index) => ({ index, remainder: quota - Math.floor(quota) }))
    .sort((a, b) => b.remainder - a.remainder);
  const missing = rest.length - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < missing; i += 1) {
    shares[byRemainder[i].index] += 1;
  }
  let cursor = 0;
  blocks.forEach((block, index) => {
    result.get(block.id)!.push(...rest.slice(cursor, cursor + shares[index]));
    cursor += shares[index];
  });
  return result;
}

/** Forma reale: corpi rettangolari in metri, unità in celle lungo il lato lungo del corpo. */
function layoutGeometry(
  registry: BuildingRegistry,
  geometry: BuildingGeometry,
  views: readonly UnitView[],
  options: SceneOptions,
): Scene3d {
  const inIsolation = isolation(options);
  const blocks = geometry.blocks;
  const levels = [
    ...registry.staircases.flatMap((staircase) => [staircase.minLevel, staircase.maxLevel]),
    ...blocks.flatMap((block) => [block.minLevel, block.maxLevel]),
  ];
  const minLevel = Math.min(...levels);
  const maxLevel = Math.max(...levels);
  const storey = Math.round(geometry.floorHeight * METER);
  const unitH = storey - 3;
  const floorHeight = storey + (options.exploded ? EXPLODED_GAP : 0);
  const zOf = (level: number) => (level - minLevel) * floorHeight;
  const originX = Math.min(...blocks.map((block) => block.x));
  const originY = Math.min(...blocks.map((block) => block.y));
  const px = (block: FootprintBlock) => ({
    x: (block.x - originX) * METER,
    y: (block.y - originY) * METER,
    w: block.w * METER,
    d: block.d * METER,
  });

  const scene: Scene3d = {
    units: [],
    cores: [],
    slabs: [],
    masses: [],
    levels: [],
    staircases: [],
    north: null,
    realShape: true,
    width: Math.max(...blocks.map((block) => px(block).x + px(block).w)),
    depth: Math.max(...blocks.map((block) => px(block).y + px(block).d)),
    height: zOf(maxLevel) + storey,
  };
  const mass = (key: string, block: FootprintBlock, from: number, to: number) => {
    scene.masses.push({
      key,
      ...px(block),
      z: zOf(from),
      h: zOf(to) - zOf(from) + unitH,
      isolated: inIsolation(block.staircaseId ?? '', from === to ? from : null),
    });
  };

  const unitBlocks = blocks.filter((block) => block.kind === 'units' && block.staircaseId);
  for (let level = minLevel; level <= maxLevel; level += 1) {
    for (const staircase of registry.staircases) {
      const covering = unitBlocks.filter(
        (block) =>
          block.staircaseId === staircase.id && level >= block.minLevel && level <= block.maxLevel,
      );
      const atLevel = views.filter(
        (view) => view.unit.staircaseId === staircase.id && view.unit.level === level,
      );
      const cells = distribute(covering, atLevel);
      for (const block of covering) {
        const items = cells.get(block.id)!;
        const area = px(block);
        if (items.length === 0) {
          mass(`${block.id}|${level}`, block, level, level);
          continue;
        }
        const alongX = block.split === 'auto' ? area.w >= area.d : block.split === 'x';
        const step = (alongX ? area.w : area.d) / items.length;
        items.forEach((view, index) => {
          scene.units.push({
            view,
            x: alongX ? area.x + index * step : area.x,
            y: alongX ? area.y : area.y + index * step,
            z: zOf(level),
            w: alongX ? step - 2 : area.w,
            d: alongX ? area.d : step - 2,
            h: unitH,
            isolated: inIsolation(staircase.id, level),
          });
        });
      }
    }
  }

  const withCore = new Set<string>();
  for (const block of blocks) {
    const staircase = registry.staircases.find((item) => item.id === block.staircaseId);
    if (block.kind === 'units' && staircase) {
      continue;
    }
    if (block.kind !== 'core' || !staircase || withCore.has(staircase.id)) {
      mass(block.id, block, block.minLevel, block.maxLevel);
      continue;
    }
    withCore.add(staircase.id);
    const area = px(block);
    const parts = commonParts(registry, staircase.id, options.personalData);
    const top = zOf(block.maxLevel) + unitH;
    scene.cores.push({
      staircase,
      spaceId: parts.spaceId,
      highlighted: parts.highlighted,
      isolated: inIsolation(staircase.id, null),
      ...area,
      z: zOf(block.minLevel),
      h: top - zOf(block.minLevel),
      roof: parts.roof
        ? {
            space: parts.roof,
            highlighted: parts.roofFlag,
            x: area.x,
            y: area.y + area.d / 4,
            z: top,
            w: area.w,
            d: area.d / 2,
            h: ROOF_H,
          }
        : null,
    });
    scene.staircases.push({
      id: staircase.id,
      label: staircase.label,
      x: area.x,
      w: area.w,
      y: area.y + area.d / 2,
      top: parts.roof ? top + ROOF_H : top,
    });
  }
  for (const staircase of registry.staircases) {
    if (withCore.has(staircase.id)) {
      continue;
    }
    // Senza vano disegnato l'etichetta va sopra il corpo più alto della scala.
    const own = unitBlocks.filter((block) => block.staircaseId === staircase.id);
    const tallest = own.reduce((a, b) => (b.maxLevel > a.maxLevel ? b : a));
    const area = px(tallest);
    scene.staircases.push({
      id: staircase.id,
      label: staircase.label,
      x: area.x,
      w: area.w,
      y: area.y + area.d / 2,
      top: zOf(tallest.maxLevel) + unitH,
    });
  }
  for (let level = maxLevel; level >= minLevel; level -= 1) {
    scene.levels.push({ level, label: levelLabel(level, registry.levelNames), z: zOf(level) });
  }
  scene.north = { x: -40, y: -40, angle: geometry.northAngle };
  return scene;
}

/**
 * Con la geometria registrata la scena segue la forma reale; altrimenti è uno schema: ogni scala è
 * un blocco con il vano a sinistra e le unità affiancate per piano, nell'ordine del pianerottolo.
 */
export function layoutScene(
  registry: BuildingRegistry,
  views: readonly UnitView[],
  options: SceneOptions,
): Scene3d {
  const geometry = usableGeometry(registry);
  if (geometry) {
    return layoutGeometry(registry, geometry, views, options);
  }
  const floorHeight = UNIT_H + (options.exploded ? EXPLODED_GAP : FLOOR_GAP);
  const minLevel = Math.min(...registry.staircases.map((staircase) => staircase.minLevel));
  const maxLevel = Math.max(...registry.staircases.map((staircase) => staircase.maxLevel));
  const zOf = (level: number) => (level - minLevel) * floorHeight;
  const inIsolation = isolation(options);

  const scene: Scene3d = {
    units: [],
    cores: [],
    slabs: [],
    masses: [],
    levels: [],
    staircases: [],
    north: null,
    realShape: false,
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
      y: UNIT_D / 2,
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
