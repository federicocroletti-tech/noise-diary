import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { syntheticBuilding } from '../src/app/building/building.testing';
import { createEpisode, isolateFromCloud, openLocalDiary } from './fixtures';

async function openBuilding(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Navigazione principale' })
    .getByRole('link', { name: 'Palazzina' })
    .click();
  await expect(page.getByRole('heading', { name: 'Palazzina', level: 2 })).toBeVisible();
}

async function importSynthetic(page: Page): Promise<void> {
  await page.locator('app-building-page input[type="file"]').setInputFiles({
    name: 'palazzina-sintetica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(syntheticBuilding())),
  });
  await expect(page.getByText('Palazzina importata: 2 scale e 10 unità.')).toBeVisible();
}

function plan(page: Page) {
  return page.getByRole('region', { name: 'Spaccato della palazzina' });
}

async function closeCard(page: Page): Promise<void> {
  await page
    .locator('app-building-card')
    .getByRole('button', { name: /Chiudi scheda|Torna alla palazzina/ })
    .click();
  await expect(page.locator('app-building-card')).toHaveCount(0);
}

test.describe('Palazzina', () => {
  test('crea la struttura guidata, modifica una scheda e la oscura in modalità riservata', async ({
    page,
  }) => {
    await openLocalDiary(page);
    await openBuilding(page);
    await expect(page.getByText('Nessuna palazzina in questo diario')).toBeVisible();

    await page.getByRole('button', { name: 'Crea la struttura passo per passo' }).click();
    const rows = page.locator('app-building-setup .row');
    await expect(rows).toHaveCount(2);
    for (const [index, values] of [
      ['0', '2', '2'],
      ['0', '1', '1'],
    ].entries()) {
      await rows.nth(index).getByLabel('Piano più basso').fill(values[0]);
      await rows.nth(index).getByLabel('Piano più alto').fill(values[1]);
      await rows.nth(index).getByLabel('Unità per piano').fill(values[2]);
    }
    await page.getByRole('button', { name: 'Crea struttura' }).click();
    await expect(page.getByText('Struttura creata')).toBeVisible();
    await expect(plan(page).getByRole('columnheader', { name: /Scala D/ })).toBeVisible();
    await expect(plan(page).locator('button.unit')).toHaveCount(8);

    await plan(page)
      .getByRole('button', { name: /^Interno da verificare, Scala D, 2° piano/ })
      .first()
      .click();
    const card = page.locator('app-building-card');
    await expect(card.getByRole('heading', { name: 'Interno da verificare' })).toBeFocused();
    await card.getByRole('button', { name: 'Modifica dati' }).click();
    await card.getByLabel('Interno', { exact: true }).fill('12');
    await card.getByLabel(/^Proprietari/).fill('Proprietaria Sintetica (P/I)');
    await card.getByLabel('Stato di occupazione').selectOption('rented');
    await card.getByLabel('Verifica', { exact: true }).selectOption('declared');
    await card.getByRole('button', { name: 'Salva dati' }).click();
    await expect(card.getByText('Dati salvati.')).toBeVisible();
    await expect(card.getByRole('heading', { name: 'Interno 12' })).toBeVisible();
    await expect(card).toContainText('Proprietaria Sintetica (P/I)');
    await expect(card).toContainText('In locazione');
    await closeCard(page);
    await expect(plan(page).getByRole('button', { name: /Interno 12/ })).toBeFocused();

    await page.getByLabel('Cerca interno o proprietario').fill('sintetica');
    await expect(page.locator('.count')).toContainText('1 unità corrisponde su 8');
    await expect(page.getByRole('list', { name: 'Risultati della ricerca' })).toContainText(
      'D · Int. 12',
    );

    const reserved = page.getByRole('button', { name: 'Modalità riservata' });
    await reserved.click();
    await expect(reserved).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Cerca interno', { exact: true })).toBeVisible();
    await plan(page)
      .getByRole('button', { name: /Interno 12/ })
      .click();
    await expect(card.getByRole('button', { name: 'Modifica dati' })).toHaveCount(0);
    await expect(card).toContainText('Modalità riservata');
    expect(await page.content()).not.toContain('Proprietaria Sintetica');

    await closeCard(page);
    await reserved.click();
    await expect(reserved).toHaveAttribute('aria-pressed', 'false');
    await plan(page)
      .getByRole('button', { name: /Interno 12/ })
      .click();
    await expect(card).toContainText('Proprietaria Sintetica (P/I)');
  });

  test('importa la palazzina, evidenzia gli episodi e collega un’ipotesi di provenienza', async ({
    page,
  }) => {
    page.on('dialog', (dialog) => void dialog.accept());
    await openLocalDiary(page);
    await createEpisode(page, { location: 'Luogo sintetico palazzina' });
    await openBuilding(page);
    await importSynthetic(page);

    const mine = plan(page).locator('button.unit.mine');
    await expect(mine).toHaveAttribute('data-highlight', 'listening');
    await expect(mine).toHaveAccessibleName(/1 episodio collegato.*il tuo appartamento/);

    await page.getByLabel('Piano', { exact: true }).selectOption({ label: '2° piano' });
    await expect(plan(page).getByRole('row')).toHaveCount(2);
    await page.getByRole('button', { name: 'Piano inferiore' }).click();
    await expect(page.getByLabel('Piano', { exact: true })).toHaveValue('1');
    await page.getByRole('button', { name: 'Azzera filtri' }).click();

    await plan(page)
      .getByRole('button', { name: /^Interno 14,.*Scala E, 2° piano/ })
      .click();
    const card = page.locator('app-building-card');
    await expect(card).toContainText('Viola Sintetica (P/I)');
    await expect(card.getByRole('button', { name: 'E · Int. 13' })).toBeVisible();
    await card.getByLabel('Episodio da collegare').selectOption({ index: 1 });
    await card.getByLabel('Relazione').selectOption('suspected-source');
    await card.getByRole('button', { name: 'Collega episodio' }).click();
    await expect(card.getByText('Episodio collegato.')).toBeVisible();
    await expect(card).toContainText('Ipotesi di provenienza (non accertata)');
    await expect(plan(page).getByRole('button', { name: /Interno 14/ })).toHaveAttribute(
      'data-highlight',
      'suspected',
    );

    await page
      .getByRole('search', { name: 'Filtri della palazzina' })
      .getByLabel('Stato')
      .selectOption('linked');
    await expect(page.locator('.count')).toContainText('2 unità corrispondono');

    await card.getByRole('button', { name: 'Apri nel diario' }).click();
    await expect(page.locator('.event-detail')).toContainText('Luogo sintetico palazzina');
  });

  test('non è raggiungibile senza sessione e si chiude quando il diario si blocca', async ({
    page,
  }) => {
    await isolateFromCloud(page);
    await page.goto('/#/palazzina');
    await expect(page.getByRole('heading', { name: 'Accedi al tuo diario' })).toBeVisible();
    await expect(page).toHaveURL(/#\/$/);

    await openLocalDiary(page);
    await openBuilding(page);
    await importSynthetic(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('app-building-page')).toHaveCount(0);
    await expect(page.getByText('Rossi Sintetico')).toHaveCount(0);
  });

  test('resta usabile da tastiera e senza scorrimento orizzontale su ogni schermo', async ({
    page,
  }) => {
    await openLocalDiary(page);
    await openBuilding(page);
    await importSynthetic(page);

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(plan(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        await page.evaluate(() => document.documentElement.clientWidth),
      );
    }

    const tile = plan(page).getByRole('button', { name: /^Interno 1,.*Scala D, Piano terra/ });
    await tile.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Interno 1' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Interno 1' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(tile).toBeFocused();
  });

  test('passa alla vista 3D conservando filtri e selezione, ruota e isola un piano', async ({
    page,
  }, testInfo) => {
    await openLocalDiary(page);
    await createEpisode(page, { location: 'Luogo sintetico 3D' });
    await openBuilding(page);
    await importSynthetic(page);

    await page.getByRole('button', { name: 'Vista 3D' }).click();
    await expect(page).toHaveURL(/vista=3d/);
    const scene = page.getByRole('group', { name: 'Palazzina in 3D' });
    await expect(scene).toBeVisible();
    await expect(scene.getByRole('button', { name: /^Interno / })).toHaveCount(10);
    await expect(scene.locator('.unit.mine')).toHaveAttribute('data-highlight', 'listening');

    const camera = scene.locator('.camera');
    const initial = await camera.getAttribute('style');
    await scene.focus();
    await page.keyboard.press('ArrowRight');
    await expect(camera).not.toHaveAttribute('style', initial ?? '');
    await page.getByRole('button', { name: 'Ingrandisci' }).click();
    await page.getByRole('button', { name: 'Ripristina vista' }).click();

    await page.getByLabel('Piano', { exact: true }).selectOption({ label: '1° piano' });
    await expect(scene.getByRole('button', { name: /^Interno / })).toHaveCount(4);
    await expect(scene.locator('.unit')).toHaveCount(10);
    await page.getByRole('button', { name: 'Nascondi il resto' }).click();
    await expect(scene.locator('.unit')).toHaveCount(4);

    await scene.getByRole('button', { name: /^Interno 13,/ }).click();
    const card = page.locator('app-building-card');
    await expect(card.getByRole('heading', { name: 'Interno 13' })).toBeVisible();
    if (testInfo.project.name === 'mobile') {
      await closeCard(page);
    }

    await page.getByRole('button', { name: 'Vista 2D' }).click();
    await expect(page).not.toHaveURL(/vista=3d/);
    await expect(page.getByLabel('Piano', { exact: true })).toHaveValue('1');
    await expect(plan(page).locator('button.unit')).toHaveCount(4);
    if (testInfo.project.name !== 'mobile') {
      await expect(card.getByRole('heading', { name: 'Interno 13' })).toBeVisible();
    }
  });

  test('non presenta violazioni di accessibilità gravi (WCAG 2.1 A/AA)', async ({ page }) => {
    // Due scansioni axe complete (2D e 3D): più lente del limite predefinito.
    test.setTimeout(90_000);
    await openLocalDiary(page);
    await createEpisode(page, { location: 'Luogo sintetico accessibilità' });
    await openBuilding(page);
    await importSynthetic(page);
    await plan(page)
      .getByRole('button', { name: /^Interno 13,.*Scala E, 1° piano/ })
      .click();
    await expect(page.locator('app-building-card')).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);

    await closeCard(page);
    await page.getByRole('button', { name: 'Vista 3D' }).click();
    await expect(page.getByRole('group', { name: 'Palazzina in 3D' })).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
  });
});

async function blockingViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .include('app-building-page')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.html.slice(0, 160)).join(' | ')}`,
    );
}
