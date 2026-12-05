import { expect, test } from '@playwright/test';
import { isolateFromCloud, openLocalDiary } from './fixtures';

test('la guida è accessibile senza login anche da un collegamento diretto', async ({ page }) => {
  await isolateFromCloud(page);
  await page.goto('/#/guida');
  await expect(page.getByRole('heading', { name: 'Guida all’uso di Diario Rumore' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Accedi al tuo diario' })).toBeHidden();

  await page
    .getByRole('navigation', { name: 'Indice della guida' })
    .getByRole('link', { name: 'Backup e importazione' })
    .click();
  await expect(page).toHaveURL(/#\/guida#backup$/);
  await expect(
    page.getByRole('heading', { name: '8. Esporta un backup o importa dati' }),
  ).toBeInViewport();

  await page.reload();
  await expect(
    page.getByRole('heading', { name: '8. Esporta un backup o importa dati' }),
  ).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  );

  await page
    .getByRole('navigation', { name: 'Navigazione principale' })
    .getByRole('link', { name: 'Diario' })
    .click();
  await expect(page.getByRole('heading', { name: 'Accedi al tuo diario' })).toBeVisible();
});

test.describe('Intestazione', () => {
  test.beforeEach(async ({ page }) => {
    await openLocalDiary(page);
  });

  test('preserva le destinazioni Diario, Guida e Mappa tra le route esistenti', async ({
    page,
  }) => {
    const navigation = page.getByRole('navigation', { name: 'Navigazione principale' });

    await navigation.getByRole('link', { name: 'Mappa' }).click();
    await expect(page).toHaveURL(/#\/mappa$/);
    await expect(page.getByRole('heading', { name: 'Mappa della casa' })).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'Mappa' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await navigation.getByRole('link', { name: 'Diario' }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('main.layout')).toBeVisible();

    await navigation.getByRole('link', { name: 'Guida' }).click();
    await expect(page).toHaveURL(/#\/guida$/);
    await expect(
      page.getByRole('heading', { name: 'Guida all’uso di Diario Rumore' }),
    ).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'Guida' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await navigation.getByRole('link', { name: 'Diario' }).click();
    await expect(page.locator('main.layout')).toBeVisible();
  });

  test('mostra solo le azioni principali e il titolo su una riga', async ({ page }) => {
    const header = page.locator('header.topbar');
    await header.getByRole('button', { name: 'Nuovo episodio' }).click();
    await expect(header.getByRole('button', { name: 'Nascondi modulo' })).toBeVisible();
    await expect(header.getByText('Backup', { exact: true })).toBeVisible();
    await expect(header.getByText('Profilo', { exact: true })).toBeVisible();
    await expect(header.getByRole('button', { name: /Elimina diario/ })).toBeHidden();
    await expect(header.getByRole('button', { name: 'Esporta backup cifrato' })).toBeHidden();

    const title = header.locator('h1');
    const lineHeight = await title.evaluate((element) =>
      parseFloat(getComputedStyle(element).lineHeight),
    );
    expect((await title.boundingBox())!.height).toBeLessThan(lineHeight * 1.5);
  });

  test('i menu si aprono, restano nello schermo e si chiudono', async ({ page }) => {
    const header = page.locator('header.topbar');
    const viewport = page.viewportSize()!;

    await header.getByText('Backup', { exact: true }).click();
    const exportButton = header.getByRole('button', { name: 'Esporta backup cifrato' });
    await expect(exportButton).toBeVisible();
    const panel = (await header.locator('details.menu[open] .menu-panel').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width);

    await page.keyboard.press('Escape');
    await expect(exportButton).toBeHidden();

    await header.getByText('Profilo', { exact: true }).click();
    await expect(header.getByRole('button', { name: /Elimina diario locale/ })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Elimina diario locale…' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Torna all’account' })).toBeVisible();
    await page.locator('.disclaimer').click();
    await expect(header.getByRole('button', { name: 'Elimina diario locale…' })).toBeHidden();
  });

  test('su schermi molto stretti menu e navigazione restano nello schermo', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const header = page.locator('header.topbar');
    for (const link of await header.locator('.nav-link').all()) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      expect(await link.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    for (const name of ['Backup', 'Profilo']) {
      await header.getByText(name, { exact: true }).click();
      const panel = (await header.locator('details.menu[open] .menu-panel').boundingBox())!;
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(360);
      await page.keyboard.press('Escape');
    }
  });

  test('il pulsante Nuovo episodio apre il modulo con il focus su Luogo', async ({ page }) => {
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();

    await expect(page.locator('form.event-form').getByLabel('Luogo')).toBeFocused();
  });

  test('la guida mantiene il modulo in compilazione e offre il modello importabile', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    const form = page.locator('form.event-form');
    await form.getByLabel('Luogo').fill('Luogo sintetico da conservare');
    await form.getByLabel('Descrizione').fill('Appunti sintetici non ancora salvati.');
    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Guida' })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Guida all’uso di Diario Rumore' }),
    ).toBeFocused();
    await expect(page.locator('main.layout')).toBeHidden();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Scarica il modello JSON compilabile' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('modello-importazione-diario.json');
    expect(await download.failure()).toBeNull();

    await page
      .getByRole('navigation', { name: 'Navigazione principale' })
      .getByRole('link', { name: 'Diario' })
      .click();
    await expect(form.getByLabel('Luogo')).toHaveValue('Luogo sintetico da conservare');
    await expect(form.getByLabel('Descrizione')).toHaveValue(
      'Appunti sintetici non ancora salvati.',
    );
    await form.getByRole('button', { name: 'Salva evento' }).click();
    await expect(
      page
        .locator('.event-table tbody tr:not(.event-detail-row)')
        .filter({ hasText: 'Luogo sintetico da conservare' }),
    ).toBeVisible();
  });
});
