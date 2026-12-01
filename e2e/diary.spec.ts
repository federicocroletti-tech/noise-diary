import { expect, test } from '@playwright/test';
import { createEpisode, eventRows, openEpisode, openLocalDiary } from './fixtures';

test.describe('Diario locale', () => {
  test.beforeEach(async ({ page }) => {
    await openLocalDiary(page);
  });

  test('mostra il diario vuoto dopo lo sblocco', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Diario', exact: true })).toBeVisible();
    await expect(page.getByText('Nessun episodio nel diario')).toBeVisible();
  });

  test('crea un episodio e lo mostra nella tabella e nel dettaglio', async ({ page }) => {
    await createEpisode(page, {
      location: 'Cucina',
      room: 'Soggiorno',
      description: 'Ronzio sintetico per il test.',
    });

    const item = eventRows(page).filter({ hasText: 'Soggiorno' });
    await expect(item).toBeVisible();
    await expect(item).toContainText('Ronzio');
    await expect(item).not.toContainText('HUM');
    const detail = await openEpisode(page, 'Soggiorno');
    await expect(detail.getByRole('heading', { name: 'Ronzio · Soggiorno' })).toBeVisible();
    await expect(detail.getByRole('heading', { name: 'Descrizione e note' })).toBeVisible();
    await expect(detail).toContainText('Ronzio sintetico per il test.');
  });

  test('filtra gli episodi con la ricerca', async ({ page }) => {
    await createEpisode(page, { location: 'Cucina' });
    await expect(eventRows(page)).toHaveCount(1);
    await createEpisode(page, { location: 'Camera da letto' });
    await expect(eventRows(page)).toHaveCount(2);

    await page.getByRole('searchbox', { name: 'Cerca evento' }).fill('camera');
    await expect(eventRows(page)).toHaveCount(1);
    await expect(eventRows(page)).toContainText('Camera da letto');
  });
});
