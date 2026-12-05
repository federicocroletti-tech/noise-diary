import { expect, test, type Page } from '@playwright/test';
import { closeDetail, createEpisode, openEpisode, openLocalDiary } from './fixtures';

/** WAV PCM a 16 bit con un ronzio sintetico a 100 Hz e armonica a 150 Hz. */
function humWav(amplitude: number, seconds = 3): Buffer {
  const sampleRate = 16_000;
  const samples = sampleRate * seconds;
  const dataSize = samples * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    const value =
      amplitude * (Math.sin(2 * Math.PI * 100 * t) + 0.5 * Math.sin(2 * Math.PI * 150 * t));
    wav.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  return wav;
}

async function episodeWithAudio(page: Page, location: string, room: string, amplitude: number) {
  await createEpisode(page, { location, room });
  await openEpisode(page, location);
  await page.locator('input[type="file"][accept*="audio"]').setInputFiles({
    name: `${room}.wav`,
    mimeType: 'audio/wav',
    buffer: humWav(amplitude),
  });
  await expect(page.locator('.audio-list li')).toHaveCount(1);
  await closeDetail(page);
}

test('la perizia classifica le registrazioni e indica il punto di ascolto più forte', async ({
  page,
}) => {
  await openLocalDiary(page);
  await episodeWithAudio(page, 'Ronzio sintetico vicino', 'Camera', 0.4);
  await episodeWithAudio(page, 'Ronzio sintetico lontano', 'Soggiorno', 0.05);

  await page.getByRole('link', { name: 'Perizia' }).click();
  const perizia = page.locator('.perizia-page');
  await expect(perizia).toContainText('non una perizia fonometrica');
  await perizia.getByRole('button', { name: /Analizza le registrazioni del diario/ }).click();

  await expect(perizia.locator('.clip')).toHaveCount(2);
  await expect(perizia.locator('.clip .type-name').first()).toHaveText('Ronzio continuo');
  await expect(perizia.locator('.ranking li')).toHaveCount(1);
  const score = Number(
    (await perizia.locator('.ranking .rank-head strong').textContent())?.split('/')[0],
  );
  expect(score).toBeGreaterThanOrEqual(70);
  await expect(perizia.locator('tr.closest')).toContainText('Camera');

  await perizia.locator('.clip').first().getByText('Spettrogramma', { exact: true }).click();
  const canvas = perizia.locator('app-spectrogram canvas');
  await expect(canvas).toBeVisible();
  const distinctColors = await canvas.evaluate((element: HTMLCanvasElement) => {
    const { data } = element.getContext('2d')!.getImageData(0, 0, element.width, element.height);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    }
    return colors.size;
  });
  expect(distinctColors).toBeGreaterThan(5);
});
