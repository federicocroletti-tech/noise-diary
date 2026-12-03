/** Porzione visibile della piantina: livello di zoom e centro in unità del piano. */
export interface PlanViewport {
  zoom: number;
  cx: number;
  cy: number;
}

export interface PlanBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MIN_PLAN_ZOOM = 1;
export const MAX_PLAN_ZOOM = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function fullViewport(width: number, height: number): PlanViewport {
  return { zoom: MIN_PLAN_ZOOM, cx: width / 2, cy: height / 2 };
}

/** Mantiene la porzione visibile dentro i bordi del piano. */
export function normalizeViewport(
  viewport: PlanViewport,
  width: number,
  height: number,
): PlanViewport {
  const zoom = clamp(viewport.zoom, MIN_PLAN_ZOOM, MAX_PLAN_ZOOM);
  const halfWidth = width / zoom / 2;
  const halfHeight = height / zoom / 2;
  return {
    zoom,
    cx: clamp(viewport.cx, halfWidth, width - halfWidth),
    cy: clamp(viewport.cy, halfHeight, height - halfHeight),
  };
}

export function viewportBox(viewport: PlanViewport, width: number, height: number): PlanBox {
  const { zoom, cx, cy } = normalizeViewport(viewport, width, height);
  const boxWidth = width / zoom;
  const boxHeight = height / zoom;
  return { x: cx - boxWidth / 2, y: cy - boxHeight / 2, width: boxWidth, height: boxHeight };
}

/** Ingrandisce o riduce lasciando fermo il punto `anchor` (per esempio sotto il cursore). */
export function zoomViewport(
  viewport: PlanViewport,
  width: number,
  height: number,
  factor: number,
  anchor?: { x: number; y: number },
): PlanViewport {
  const box = viewportBox(viewport, width, height);
  const zoom = clamp(viewport.zoom * factor, MIN_PLAN_ZOOM, MAX_PLAN_ZOOM);
  const ax = anchor?.x ?? box.x + box.width / 2;
  const ay = anchor?.y ?? box.y + box.height / 2;
  const ratio = viewport.zoom / zoom;
  const x = ax - (ax - box.x) * ratio;
  const y = ay - (ay - box.y) * ratio;
  return normalizeViewport(
    { zoom, cx: x + width / zoom / 2, cy: y + height / zoom / 2 },
    width,
    height,
  );
}

export function panViewport(
  viewport: PlanViewport,
  width: number,
  height: number,
  dx: number,
  dy: number,
): PlanViewport {
  return normalizeViewport(
    { ...viewport, cx: viewport.cx + dx, cy: viewport.cy + dy },
    width,
    height,
  );
}
