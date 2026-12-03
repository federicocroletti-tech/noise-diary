import { type Download, expect, test } from '@playwright/test';
import { closeDetail, openLocalDiary } from './fixtures';

test.describe('Piantina della casa', () => {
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
    const startY = Math.max(box.y, 0) + Math.min(box.height, viewport.height - Math.max(box.y, 0)) / 3;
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
