import { expect, type Page, test } from '@playwright/test';
import { dragViewport, openLocalDiary } from './fixtures';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

type CameraCapture = Window & { homeTourModelViewMatrix?: number[] };

async function captureCamera(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Tour meshes only translate, so their model-view rotations show the real camera axes.
    const gl = WebGL2RenderingContext.prototype;
    const getLocation = gl.getUniformLocation;
    const upload = gl.uniformMatrix4fv;
    const views = new WeakSet<WebGLUniformLocation>();
    gl.getUniformLocation = function (program, name) {
      const location = getLocation.call(this, program, name);
      if (location && name === 'modelViewMatrix') views.add(location);
      return location;
    };
    gl.uniformMatrix4fv = function (location, transpose, data, offset = 0, length = 0) {
      if (location && views.has(location)) {
        (window as CameraCapture).homeTourModelViewMatrix = Array.from(data).slice(offset, offset + 16);
      }
      upload.call(this, location, transpose, data, offset, length);
    };
  });
}

function cameraOrientation(page: Page) {
  return page.evaluate(() => {
    const matrix = (window as CameraCapture).homeTourModelViewMatrix;
    if (!matrix) throw new Error('La visita non ha inviato una matrice di vista a WebGL.');
    const view = new DOMMatrix(matrix).inverse();
    return {
      yaw: Math.atan2(-view.m31, -view.m33),
      pitch: Math.asin(-view.m32 / Math.hypot(view.m31, view.m32, view.m33)),
    };
  });
}

test('visita le stanze e verifica assi, zoom e schermo intero', async ({ page, isMobile }) => {
  test.slow();
  await captureCamera(page);
  await openLocalDiary(page);
  await page.getByRole('link', { name: 'Mappa', exact: true }).click();
  await page.locator('input[accept=".json,application/json"]').setInputFiles({
    name: 'piantina-test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'noise-diary-home-plan',
        version: 1,
        name: 'Piantina sintetica',
        floors: [
          {
            id: 'piano',
            label: 'Piano',
            width: 605,
            height: 325,
            ceilingHeightCm: 270,
            rooms: [
              { id: 'atrio', name: 'Atrio', kind: 'hall', x: 0, y: 0, width: 300, height: 325 },
              {
                id: 'camera',
                name: 'Camera',
                kind: 'bedroom',
                x: 305,
                y: 0,
                width: 300,
                height: 325,
              },
            ],
            openings: [{ id: 'passaggio', kind: 'door', x1: 302, y1: 103, x2: 302, y2: 208 }],
          },
        ],
      }),
    ),
  });
  await expect(page.getByText(/Piantina .Piantina sintetica. importata/)).toBeVisible();
  await page.getByRole('button', { name: 'Casa 3D', exact: true }).click();
  await page.getByRole('button', { name: 'Visita', exact: true }).click();
  const viewport = page.getByLabel('Visita in prima persona');
  await expect(viewport).toBeVisible();
  await expect(page.locator('.tour-indicator')).toContainText('Atrio');
  const initial = await cameraOrientation(page);
  await dragViewport(page, viewport, 40, 0, isMobile);
  const horizontal = await cameraOrientation(page);
  const turn = horizontal.yaw - initial.yaw;
  expect(Math.atan2(Math.sin(turn), Math.cos(turn))).toBeCloseTo(-0.22, 2);
  expect(horizontal.pitch).toBeCloseTo(initial.pitch, 3);
  await dragViewport(page, viewport, 0, -40, isMobile);
  const vertical = await cameraOrientation(page);
  expect(vertical.yaw).toBeCloseTo(horizontal.yaw, 3);
  expect(vertical.pitch - horizontal.pitch).toBeCloseTo(0.22, 2);
  await dragViewport(page, viewport, 0, 40, isMobile);
  const lowered = await cameraOrientation(page);
  expect(lowered.yaw).toBeCloseTo(horizontal.yaw, 3);
  expect(lowered.pitch).toBeCloseTo(initial.pitch, 3);
  await page.getByRole('button', { name: 'Ingrandisci la visita' }).click();
  await expect(page.getByLabel('Zoom visita')).toHaveText('120%');
  await page.getByRole('button', { name: 'Riduci la visita' }).click();
  await expect(page.getByLabel('Zoom visita')).toHaveText('100%');
  await page.getByRole('button', { name: 'Schermo intero', exact: true }).click();
  await expect(page.locator('.tour')).toHaveClass(/plan-view-expanded/);
  await page.getByRole('button', { name: 'Esci da schermo intero' }).click();
  await expect(page.locator('.tour')).not.toHaveClass(/plan-view-expanded/);
  const tour = page.getByRole('complementary', { name: 'Esplora gli ambienti' });
  await tour.getByRole('button', { name: 'Avvia visita guidata' }).click();
  await expect(tour.getByRole('status')).toHaveText('Visita guidata completata.', {
    timeout: 12_000,
  });
  await expect(tour.getByRole('button', { name: 'Camera' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await page.getByRole('button', { name: 'Torna all’inizio' }).click();
  await expect(page.locator('.tour-indicator')).toContainText('Atrio');
});
