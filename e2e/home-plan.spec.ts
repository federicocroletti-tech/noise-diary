import { type Download, expect, test } from '@playwright/test';
import { closeDetail, dragViewport, openLocalDiary } from './fixtures';

test.describe('Piantina della casa', () => {
  test('esplora Casa 3D, modifica le quote e passa da un piano all’altro', async ({
    page,
    isMobile,
  }) => {
    await openLocalDiary(page);
    await page.getByRole('link', { name: 'Mappa', exact: true }).click();
    const casa3d = page.getByRole('button', { name: 'Casa 3D', exact: true });
    await casa3d.click();
    await expect(page.getByText('Il PDF da solo non crea un modello 3D.')).toBeVisible();
    await page.getByRole('button', { name: 'Vai alla piantina' }).click();
    await page.getByRole('button', { name: 'Parti da un modello da adattare' }).click();
    const floorHeight = page.getByLabel('Altezza soffitto del piano (cm)');
    await floorHeight.fill('280');
    await floorHeight.press('Tab');
    await page.getByRole('button', { name: /Camera.*m²/ }).click();
    const roomHeight = page.getByLabel('Altezza soffitto della stanza (cm)');
    await roomHeight.fill('225');
    await roomHeight.press('Tab');
    page.once('dialog', (dialog) => dialog.accept('Cantina'));
    await page.getByRole('button', { name: 'Piano', exact: true }).click();
    await page.getByRole('button', { name: 'Stanza', exact: true }).click();
    await page.getByRole('button', { name: 'Salva piantina' }).click();

    await casa3d.click();
    const model = page.getByRole('group', { name: 'Modello tridimensionale' });
    const rooms = page.getByRole('complementary', { name: /Stanze/ });
    const camera = model.locator('.camera');
    await expect(model).toBeVisible();
    const axes = await camera.evaluate((element) => {
      const transform = new DOMMatrix(getComputedStyle(element).transform);
      return {
        width: Math.hypot(transform.m11, transform.m12, transform.m13),
        height: Math.hypot(transform.m31, transform.m32, transform.m33),
      };
    });
    expect(axes.height).toBeCloseTo(axes.width, 4);
    await expect(rooms).toContainText('2,80 m');
    await model.locator('.room-label').getByText('Camera', { exact: true }).click();
    await expect(rooms).toContainText('2,25 m');
    await expect(model.locator('.room.selected')).toHaveAttribute('data-kind', 'bedroom');
    await rooms.getByRole('button', { name: 'Balcone', exact: true }).click();
    await expect(rooms).toContainText('Spazio aperto');

    const startTransform = await camera.getAttribute('style');
    await page.getByRole('button', { name: 'Ruota a destra' }).click();
    await expect(camera).not.toHaveAttribute('style', startTransform ?? '');
    const rotated = await camera.getAttribute('style');
    await page.getByRole('button', { name: 'Ingrandisci la casa' }).click();
    await expect(camera).not.toHaveAttribute('style', rotated ?? '');
    await expect(page.getByLabel('Zoom spaccato')).toHaveText('120%');
    await page.getByRole('button', { name: 'Pareti intere' }).click();
    await expect(page.getByText('Pareti a tutta altezza')).toBeVisible();

    await page.getByRole('button', { name: 'Allinea alla planimetria' }).click();
    const aligned = await camera.evaluate((element) => {
      const t = new DOMMatrix(getComputedStyle(element).transform);
      return { x: t.m11, y: t.m22, offAxis: [t.m12, t.m13, t.m21, t.m23] };
    });
    expect(aligned.x).toBeGreaterThan(0);
    expect(aligned.y).toBeCloseTo(aligned.x, 4);
    expect(aligned.offAxis).toEqual([0, 0, 0, 0]);
    const orientation = () =>
      camera.evaluate((element) => {
        const t = new DOMMatrix(getComputedStyle(element).transform);
        return {
          azimuth: (Math.atan2(-t.m21, t.m11) * 180) / Math.PI,
          tilt: (Math.atan2(-t.m32, t.m33) * 180) / Math.PI,
        };
      });
    await dragViewport(page, model, 40, 0, isMobile);
    const horizontal = await orientation();
    expect(horizontal.azimuth).toBeCloseTo(18, 2);
    expect(horizontal.tilt).toBeCloseTo(0, 2);
    await dragViewport(page, model, 0, 40, isMobile);
    const vertical = await orientation();
    expect(vertical.azimuth).toBeCloseTo(horizontal.azimuth, 2);
    expect(vertical.tilt).toBeCloseTo(14, 2);
    await dragViewport(page, model, 0, -40, isMobile);
    expect((await orientation()).tilt).toBeCloseTo(0, 2);
    await dragViewport(page, model, -40, 0, isMobile);
    expect((await orientation()).azimuth).toBeCloseTo(0, 2);
    await page.getByRole('button', { name: 'Schermo intero', exact: true }).click();
    await expect(page.locator('.house-layout')).toHaveClass(/plan-view-expanded/);
    await page.getByRole('button', { name: 'Esci da schermo intero' }).click();
    await expect(page.locator('.house-layout')).not.toHaveClass(/plan-view-expanded/);

    await page
      .getByRole('combobox', { name: 'Piano', exact: true })
      .selectOption({ label: 'Cantina' });
    await expect(rooms).toHaveAccessibleName('Stanze · Cantina');
    await expect(rooms).toContainText('Stima (altezza non indicata)');
    await page.getByRole('button', { name: 'Modifica piantina e altezze' }).click();
    await expect(page.getByLabel('Nome del piano')).toHaveValue('Cantina');
  });

  test('crea la piantina dal modello e segna dove ti trovi in un episodio', async ({ page }) => {
    await openLocalDiary(page);
    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Mappa' })
      .click();
    await expect(page.getByRole('heading', { name: 'Mappa della casa' })).toBeVisible();

    await page.getByRole('button', { name: 'Parti da un modello da adattare' }).click();
    await page.getByLabel('Piano di sopra').fill('Interno 7');
    await page.getByLabel('Piano di sopra').press('Tab');
    await page.getByRole('button', { name: 'Salva piantina' }).click();
    await expect(
      page.getByText('Piantina salvata e cifrata in questo profilo locale.'),
    ).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Diario' })
      .click();
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    const form = page.locator('form.event-form');
    await form.getByLabel('Luogo').fill('Casa sintetica');
    await expect(form.getByText('Piano di sopra: Interno 7')).toBeVisible();
    await form.getByRole('button', { name: 'Segna la posizione in Camera' }).click();
    await expect(form.getByLabel('Stanza (se applicabile)')).toHaveValue('Camera');
    await expect(form.getByText('Dove sei:')).toContainText('Camera');

    await form.getByRole('button', { name: 'Salva evento' }).click();
    const detail = page.locator('.event-detail');
    await expect(detail).toBeVisible();
    await expect(detail).toContainText('Posizione di ascolto');
    await expect(detail.locator('app-home-plan-canvas')).toBeVisible();
    await closeDetail(page);

    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Mappa' })
      .click();
    await expect(page.getByRole('heading', { name: 'Stanze con più episodi' })).toBeVisible();
    await expect(page.locator('.ranking')).toContainText('Camera');

    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Diario' })
      .click();
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    await page
      .locator('form.event-form')
      .getByRole('link', { name: 'Modifica la piantina' })
      .click();
    await expect(page.getByRole('button', { name: 'Salva piantina' })).toBeVisible();
    await page.getByRole('button', { name: 'Annulla', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Modifica piantina' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salva piantina' })).toHaveCount(0);
  });

  test('ingrandisce la piantina e la esporta in PNG e PDF', async ({ page }) => {
    await openLocalDiary(page);
    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Mappa' })
      .click();
    await page.getByRole('button', { name: 'Parti da un modello da adattare' }).click();
    await page.getByRole('button', { name: 'Salva piantina' }).click();

    const canvas = page.locator('.map-canvas app-home-plan-canvas');
    const svg = canvas.locator('svg.plan-svg');
    const fullViewBox = await svg.getAttribute('viewBox');
    await canvas.getByRole('button', { name: 'Ingrandisci la piantina' }).click();
    await expect(canvas.getByText('150%')).toBeVisible();
    await expect(svg).not.toHaveAttribute('viewBox', fullViewBox ?? '');

    // Trascinando si sposta la vista, senza scegliere posizioni.
    const before = await svg.getAttribute('viewBox');
    await svg.scrollIntoViewIfNeeded();
    const box = (await svg.boundingBox())!;
    const viewport = page.viewportSize()!;
    const startX = box.x + box.width / 2;
    const startY =
      Math.max(box.y, 0) + Math.min(box.height, viewport.height - Math.max(box.y, 0)) / 3;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 60, startY + 60, { steps: 5 });
    await page.mouse.up();
    await expect(svg).not.toHaveAttribute('viewBox', before ?? '');

    await canvas.getByRole('button', { name: 'Mostra tutta la piantina' }).click();
    await expect(svg).toHaveAttribute('viewBox', fullViewBox ?? '');

    const [png] = await Promise.all([
      page.waitForEvent('download'),
      canvas.getByRole('button', { name: 'Esporta la piantina in PNG' }).click(),
    ]);
    expect(png.suggestedFilename()).toMatch(/^piantina-.+\.png$/);
    const pngBytes = await readDownload(png);
    expect(pngBytes.subarray(1, 4).toString()).toBe('PNG');

    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      canvas.getByRole('button', { name: 'Esporta la piantina in PDF' }).click(),
    ]);
    expect(pdf.suggestedFilename()).toMatch(/^piantina-.+\.pdf$/);
    const pdfBytes = await readDownload(pdf);
    expect(pdfBytes.subarray(0, 8).toString()).toBe('%PDF-1.4');
    expect(pdfBytes.length).toBeGreaterThan(20_000);
  });
});

async function readDownload(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}
