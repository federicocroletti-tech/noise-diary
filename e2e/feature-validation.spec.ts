import { expect, test, type Page } from '@playwright/test';
import { createEpisode, isolateFromCloud, openLocalDiary } from './fixtures';

const LOCAL_PASSWORD = 'e2e-password-sintetica';

async function reopenProfile(page: Page): Promise<void> {
  await page.reload();
  await page.getByRole('button', { name: 'Apri diario salvato in questo browser' }).click();
  await page.getByLabel('Password del profilo').fill(LOCAL_PASSWORD);
  await page.getByRole('button', { name: 'Sblocca diario' }).click();
  await expect(page.locator('main.layout')).toBeVisible();
}

async function setIntensity(page: Page, value: number): Promise<void> {
  await page.locator('form.event-form input[type="range"]').evaluate((element, intensity) => {
    const input = element as HTMLInputElement;
    input.value = String(intensity);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

function syntheticWav(): Buffer {
  const sampleRate = 8_000;
  const sampleCount = 800;
  const dataSize = sampleCount;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  wav.fill(128, 44);
  return wav;
}

test.describe('Verifica funzionale con dati sintetici', () => {
  test('crea, corregge, ricarica e cancella un episodio locale', async ({ page }) => {
    await openLocalDiary(page);
    await createEpisode(page, {
      location: 'Luogo sintetico da correggere',
      description: 'Descrizione di prova.',
    });

    let item = page.locator('.event-table tbody tr:not(.event-detail-row)').filter({ hasText: 'Luogo sintetico da correggere' });
    await item.getByRole('button').click();
    await page.locator('.detail-panel').getByRole('button', { name: 'Modifica episodio' }).click();
    const form = page.locator('form.event-form');
    await form.getByLabel('Luogo').fill('Luogo sintetico corretto');
    await form.locator('textarea').last().fill('Correzione di prova, senza dati personali.');
    await form.getByRole('button', { name: 'Salva correzione' }).click();

    item = page.locator('.event-table tbody tr:not(.event-detail-row)').filter({ hasText: 'Luogo sintetico corretto' });
    await expect(item).toBeVisible();
    await expect(page.locator('.detail-panel').getByText('Luogo sintetico da correggere')).toHaveCount(0);
    await page.locator('summary').filter({ hasText: 'Cronologia delle correzioni' }).evaluate((element) =>
      (element as HTMLElement).click(),
    );
    await expect(page.locator('.detail-panel')).toContainText('Correzione di prova, senza dati personali.');

    await reopenProfile(page);
    item = page.locator('.event-table tbody tr:not(.event-detail-row)').filter({ hasText: 'Luogo sintetico corretto' });
    await expect(item).toBeVisible();
    await item.getByRole('button', { name: /dettaglio episodio/ }).click();
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('.detail-panel').getByRole('button', { name: 'Elimina episodio' }).click();
    await expect(page.getByText('Nessun episodio nel diario')).toBeVisible();
    await expect(page.locator('.event-table tbody tr:not(.event-detail-row)')).toHaveCount(0);
  });

  test('cerca, ordina e aggiorna le statistiche del diario', async ({ page }) => {
    await openLocalDiary(page);
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    await page.locator('form.event-form').getByLabel('Luogo').fill('Luogo sintetico C');
    await page.locator('form.event-form').getByLabel('Stanza (se applicabile)').fill('Studio');
    await page.locator('form.event-form').getByLabel('Note').fill('NotaFiltroUnivoca');
    await setIntensity(page, 5);
    await page.locator('form.event-form').getByRole('button', { name: 'Salva evento' }).click();

    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    await page.locator('form.event-form').getByLabel('Luogo').fill('Luogo sintetico A');
    await page.locator('form.event-form').getByLabel('Stanza (se applicabile)').fill('Camera');
    await setIntensity(page, 1);
    await page.locator('form.event-form').getByRole('button', { name: 'Salva evento' }).click();
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
    await page.locator('form.event-form').getByLabel('Luogo').fill('Luogo sintetico B');
    await page.locator('form.event-form').getByLabel('Stanza (se applicabile)').fill('Soggiorno');
    await setIntensity(page, 3);
    await page.locator('form.event-form').getByRole('button', { name: 'Salva evento' }).click();

    const search = page.getByRole('searchbox', { name: 'Cerca evento' });
    await search.fill('NotaFiltroUnivoca');
    await expect(page.locator('.event-table tbody tr:not(.event-detail-row)')).toHaveCount(1);
    await expect(page.locator('.event-table tbody tr:not(.event-detail-row)')).toContainText('Luogo sintetico C');
    await search.fill('');

    const sort = page.getByRole('combobox', { name: 'Ordina episodi' });
    await sort.selectOption('intensity');
    await expect(page.locator('.event-table tbody tr:not(.event-detail-row) td[data-label="Luogo"] strong')).toHaveText([
      'Luogo sintetico C',
      'Luogo sintetico B',
      'Luogo sintetico A',
    ]);
    await sort.selectOption('room');
    await expect(page.locator('.event-table tbody tr:not(.event-detail-row) td[data-label="Luogo"] strong')).toHaveText([
      'Luogo sintetico A',
      'Luogo sintetico B',
      'Luogo sintetico C',
    ]);

    const cards = page.locator('.overview .stat-card');
    await expect(cards.nth(0)).toContainText('3');
    await expect(cards.nth(1)).toContainText('3');
    await expect(cards.nth(2)).not.toContainText('Nessuno');
    await expect(cards.nth(3)).toContainText('3.0 /5');
  });

  test('allega audio sintetico e scarica un backup cifrato', async ({ page }) => {
    await openLocalDiary(page);
    await createEpisode(page, { location: 'Evento audio sintetico' });

    await page.locator('input[type="file"][accept*="audio"]').setInputFiles({
      name: 'campione-sintetico.wav',
      mimeType: 'audio/wav',
      buffer: syntheticWav(),
    });
    await expect(page.locator('.audio-list li')).toHaveCount(1);
    await expect(page.locator('.audio-list')).toContainText('audio/wav');
    await expect(page.locator('.audio-list')).toContainText('file audio allegato dall’utente');
    const audio = page.locator('.audio-list audio');
    await expect(audio).toHaveAttribute('src', /blob:/);
    await audio.evaluate((element) => (element as HTMLAudioElement).load());
    await expect
      .poll(() => audio.evaluate((element) => (element as HTMLAudioElement).duration))
      .toBeCloseTo(0.1, 1);

    page.once('dialog', (dialog) => dialog.accept(LOCAL_PASSWORD));
    const downloadPromise = page.waitForEvent('download');
    await page.getByText('Backup', { exact: true }).click();
    await page.getByRole('button', { name: 'Esporta backup cifrato' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('diario-rumore-backup.ndbackup');
    expect(await download.failure()).toBeNull();
    await expect(page.locator('section.import-message[role="status"]')).toContainText(
      'Backup cifrato creato con 1 episodi e 1 registrazioni audio.',
    );

    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('.audio-list').getByRole('button', { name: 'Elimina' }).click();
    await expect(
      page.getByText('Nessuna registrazione associata a questo episodio.'),
    ).toBeVisible();
  });

  test('crea profili separati e riapre quello originario', async ({ page }) => {
    await isolateFromCloud(page);
    await openLocalDiary(page, 'Profilo sintetico A');
    await createEpisode(page, { location: 'Solo nel profilo A' });

    await page.getByText('Profilo', { exact: true }).click();
    await page.getByRole('button', { name: 'Cambia profilo' }).click();
    await page.getByLabel('Crea un nuovo profilo').fill('Profilo sintetico B');
    await page.getByRole('button', { name: 'Crea profilo' }).click();
    await page.getByLabel('Crea una password (almeno 12 caratteri)').fill(LOCAL_PASSWORD);
    await page.getByLabel('Conferma password').fill(LOCAL_PASSWORD);
    await page.getByRole('button', { name: 'Crea password e sblocca' }).click();
    await page.getByLabel('Ho conservato la chiave in un luogo sicuro separato').check();
    await page.getByRole('button', { name: 'Ho salvato la chiave, continua' }).click();
    await expect(page.getByText('Nessun episodio nel diario')).toBeVisible();

    await page.getByText('Profilo', { exact: true }).click();
    await page.getByRole('button', { name: 'Cambia profilo' }).click();
    await page.getByRole('button', { name: 'Profilo sintetico A', exact: true }).click();
    await page.getByLabel('Password del profilo').fill(LOCAL_PASSWORD);
    await page.getByRole('button', { name: 'Sblocca diario' }).click();
    const savedEpisode = page.locator('.event-table tbody tr:not(.event-detail-row)');
    await expect(savedEpisode).toContainText('Solo nel profilo A');
    await expect(savedEpisode).toHaveCount(1);
  });
});
