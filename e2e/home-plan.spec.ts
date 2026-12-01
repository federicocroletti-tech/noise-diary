import { expect, test } from '@playwright/test';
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
});
