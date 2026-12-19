import { expect, type Locator, type Page } from '@playwright/test';

const LOCAL_PASSWORD = 'e2e-password-sintetica';

/** Blocks every Neon request so the suite never touches the real cloud backend. */
export async function isolateFromCloud(page: Page): Promise<void> {
  await page.route(/neon\.tech/, (route) => route.abort());
}

/** Opens a fresh local profile and unlocks its encrypted diary. */
export async function openLocalDiary(page: Page, profileName = 'Profilo e2e'): Promise<void> {
  await isolateFromCloud(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Apri diario salvato in questo browser' }).click();
  await page.getByLabel('Crea un nuovo profilo').fill(profileName);
  await page.getByRole('button', { name: 'Crea profilo' }).click();
  await page.getByLabel('Crea una password (almeno 12 caratteri)').fill(LOCAL_PASSWORD);
  await page.getByLabel('Conferma password').fill(LOCAL_PASSWORD);
  await page.getByRole('button', { name: 'Crea password e sblocca' }).click();
  await page.getByLabel('Ho conservato la chiave in un luogo sicuro separato').check();
  await page.getByRole('button', { name: 'Ho salvato la chiave, continua' }).click();
  await expect(page.locator('main.layout')).toBeVisible();
  await expect(page.getByText('Nessun episodio nel diario')).toBeVisible();
}

export async function dragViewport(
  page: Page,
  viewport: Locator,
  dx: number,
  dy: number,
  touch: boolean,
): Promise<void> {
  await viewport.scrollIntoViewIfNeeded();
  const { x, y } = await viewport.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.round((Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2),
      y: Math.round((Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2),
    };
  });
  if (!touch) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 4; step += 1) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * step) / 4, y: y + (dy * step) / 4 }],
      });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}

export interface EpisodeInput {
  location: string;
  room?: string;
  description?: string;
}

/** Righe della tabella episodi (una per episodio, anche nella vista a schede su mobile). */
export function eventRows(page: Page): Locator {
  return page.locator('.event-table tbody tr');
}

/** Chiude il dettaglio (pannello laterale su desktop, foglio a tutto schermo su mobile). */
export async function closeDetail(page: Page): Promise<void> {
  await page
    .locator('.event-detail')
    .getByRole('button', { name: /Chiudi dettaglio|Torna all’elenco/ })
    .click();
  await expect(page.locator('.event-detail')).toHaveCount(0);
}

export async function openEpisode(page: Page, text: string): Promise<Locator> {
  await eventRows(page)
    .filter({ hasText: text })
    .getByRole('button', { name: /Apri dettaglio episodio/ })
    .click();
  const detail = page.locator('.event-detail');
  await expect(detail).toBeVisible();
  return detail;
}

/** Salva il modulo aperto: il dettaglio del nuovo episodio si apre e viene richiuso. */
export async function saveFormAndCloseDetail(page: Page, location: string): Promise<void> {
  await page.locator('form.event-form').getByRole('button', { name: 'Salva evento' }).click();
  await expect(page.locator('.event-detail')).toBeVisible();
  await closeDetail(page);
  await expect(eventRows(page).filter({ hasText: location })).toHaveCount(1);
}

export async function createEpisode(page: Page, episode: EpisodeInput): Promise<void> {
  const form = page.locator('form.event-form');
  if (!(await form.isVisible())) {
    await page.getByRole('button', { name: 'Nuovo episodio' }).click();
  }
  await form.getByLabel('Luogo').fill(episode.location);
  if (episode.room) {
    await form.getByLabel('Stanza').fill(episode.room);
  }
  if (episode.description) {
    await form.getByLabel('Descrizione').fill(episode.description);
  }
  await saveFormAndCloseDetail(page, episode.location);
}
