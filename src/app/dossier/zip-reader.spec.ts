import { describe, expect, it } from 'vitest';
import { isSafeZipPath, readZip } from './zip-reader';
import { buildZip } from './zip-test-fixture';

const text = (value: string) => new TextEncoder().encode(value);

async function deflateRaw(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const reader = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  })
    .pipeThrough(new CompressionStream('deflate-raw'))
    .getReader();
  const parts: number[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return new Uint8Array(parts);
    }
    parts.push(...value);
  }
}

describe('readZip', () => {
  it('reads stored and deflated entries with UTF-8 names', async () => {
    const original = text('Verbale assemblea – piano terzo, scala E. '.repeat(40));
    const archive = buildZip([
      { name: 'fascicolo.json', data: text('{"ok":true}') },
      { name: 'files/città.txt', data: original, deflated: await deflateRaw(original) },
    ]);

    const files = await readZip(archive);

    expect(new TextDecoder().decode(files.get('fascicolo.json'))).toBe('{"ok":true}');
    expect(new TextDecoder().decode(files.get('files/città.txt'))).toBe(new TextDecoder().decode(original));
  });

  it('rejects path traversal and non-zip content', async () => {
    await expect(readZip(buildZip([{ name: '../evil.txt', data: text('x') }]))).rejects.toThrow('percorso non sicuro');
    await expect(readZip(text('not a zip archive at all'))).rejects.toThrow('non è un archivio ZIP');
    expect(isSafeZipPath('files/a.pdf')).toBe(true);
    expect(isSafeZipPath('C:/Windows/a.pdf')).toBe(false);
  });
});
