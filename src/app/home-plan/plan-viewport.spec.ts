import { buildPlanPdf, planFileName } from './plan-export';
import { MAX_PLAN_ZOOM, panViewport, viewportBox, zoomViewport } from './plan-viewport';

const W = 1000;
const H = 1265;

describe('plan viewport', () => {
  it('keeps the anchor point fixed while zooming and stays inside the plan', () => {
    const anchor = { x: 200, y: 300 };
    const zoomed = zoomViewport({ zoom: 1, cx: W / 2, cy: H / 2 }, W, H, 2, anchor);
    const box = viewportBox(zoomed, W, H);

    expect(box.width).toBe(W / 2);
    expect((anchor.x - box.x) / box.width).toBeCloseTo(anchor.x / W);
    expect((anchor.y - box.y) / box.height).toBeCloseTo(anchor.y / H);

    const corner = viewportBox(
      zoomViewport({ zoom: 1, cx: W / 2, cy: H / 2 }, W, H, 4, { x: 0, y: 0 }),
      W,
      H,
    );
    expect(corner.x).toBe(0);
    expect(corner.y).toBe(0);
  });

  it('clamps zoom and panning to the plan edges', () => {
    const max = zoomViewport({ zoom: 1, cx: W / 2, cy: H / 2 }, W, H, 100);
    expect(max.zoom).toBe(MAX_PLAN_ZOOM);

    const panned = viewportBox(panViewport({ zoom: 2, cx: W / 2, cy: H / 2 }, W, H, 5000, -5000), W, H);
    expect(panned.x + panned.width).toBe(W);
    expect(panned.y).toBe(0);

    expect(viewportBox(panViewport({ zoom: 1, cx: W / 2, cy: H / 2 }, W, H, 300, 300), W, H)).toEqual(
      { x: 0, y: 0, width: W, height: H },
    );
  });
});

describe('plan export', () => {
  it('writes a PDF whose cross-reference table points at every object', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = buildPlanPdf({
      title: 'Appartamento · 3° piano (prova)',
      subtitle: 'Piantina – episodi',
      jpeg,
      imageWidth: 1000,
      imageHeight: 1265,
    });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');

    expect(blob.type).toBe('application/pdf');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]');
    // Titolo in WinAnsi: "·" = 0xB7, "°" = 0xB0, parentesi con escape.
    expect(text).toContain('(Appartamento \xb7 3\xb0 piano \\(prova\\)) Tj');
    expect(text).toContain('(Piantina \x96 episodi) Tj');

    const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(text)?.[1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const entries = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    );
    expect(entries.length).toBe(7);
    entries.forEach((offset, index) => {
      expect(text.slice(offset, offset + 8)).toBe(`${index + 1} 0 obj\n`.slice(0, 8));
    });

    const streamLength = Number(/\/Length (\d+) >>\nstream\n/.exec(text)?.[1]);
    const contentStart = text.indexOf('stream\n') + 'stream\n'.length;
    expect(text.slice(contentStart + streamLength, contentStart + streamLength + 10)).toBe(
      '\nendstream',
    );
  });

  it('uses landscape pages for wide plans and safe file names', () => {
    return buildPlanPdf({
      title: 'x',
      jpeg: new Uint8Array([0]),
      imageWidth: 2000,
      imageHeight: 1000,
    })
      .text()
      .then((text) => {
        expect(text).toContain('/MediaBox [0 0 841.89 595.28]');
        expect(planFileName('Appartamento · 3° piano', 'png', new Date(2026, 11, 3))).toBe(
          'piantina-appartamento-3-piano-2026-12-03.png',
        );
      });
  });
});
