const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const MAX_COMMENT_LENGTH = 0xffff;

export function isSafeZipPath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= 400 &&
    !path.startsWith('/') &&
    !/^[A-Za-z]:/.test(path) &&
    !path.includes('\\') &&
    !path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')
  );
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Questo browser non supporta la decompressione degli archivi ZIP.');
  }
  const input = new Uint8Array(compressed);
  const reader = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(input);
      controller.close();
    },
  })
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Legge un archivio ZIP (metodi "stored" e "deflate", nomi UTF-8) interamente in memoria.
 * Rifiuta archivi cifrati, ZIP64, percorsi non sicuri e voci duplicate.
 */
export async function readZip(data: Uint8Array): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let endRecord = -1;
  for (let index = data.length - 22; index >= Math.max(0, data.length - 22 - MAX_COMMENT_LENGTH); index--) {
    if (view.getUint32(index, true) === END_OF_CENTRAL_DIRECTORY) {
      endRecord = index;
      break;
    }
  }
  if (endRecord < 0) {
    throw new Error('Il file selezionato non è un archivio ZIP valido.');
  }
  const entryCount = view.getUint16(endRecord + 10, true);
  const directorySize = view.getUint32(endRecord + 12, true);
  const directoryOffset = view.getUint32(endRecord + 16, true);
  if (entryCount === 0xffff || directoryOffset === 0xffffffff) {
    throw new Error('Gli archivi ZIP64 non sono supportati.');
  }
  if (directoryOffset + directorySize > endRecord) {
    throw new Error('La directory dell’archivio ZIP è danneggiata.');
  }

  const decoder = new TextDecoder('utf-8');
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let cursor = directoryOffset;
  for (let entry = 0; entry < entryCount; entry++) {
    if (cursor + 46 > endRecord || view.getUint32(cursor, true) !== CENTRAL_DIRECTORY_HEADER) {
      throw new Error('La directory dell’archivio ZIP è danneggiata.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(data.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) {
      continue;
    }
    if ((flags & 0x1) !== 0) {
      throw new Error('Gli archivi ZIP cifrati non sono supportati.');
    }
    if (!isSafeZipPath(name)) {
      throw new Error(`L’archivio contiene un percorso non sicuro: ${name}`);
    }
    if (files.has(name)) {
      throw new Error(`L’archivio contiene due volte lo stesso file: ${name}`);
    }
    if (localOffset + 30 > data.length || view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER) {
      throw new Error(`Intestazione non valida per ${name}.`);
    }
    const dataStart =
      localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const compressed = data.subarray(dataStart, dataStart + compressedSize);
    if (compressed.length !== compressedSize) {
      throw new Error(`Il file ${name} è troncato.`);
    }
    let bytes: Uint8Array<ArrayBuffer>;
    if (method === 0) {
      bytes = compressed.slice();
    } else if (method === 8) {
      bytes = await inflateRaw(compressed);
    } else {
      throw new Error(`Metodo di compressione non supportato (${method}) per ${name}.`);
    }
    if (bytes.length !== size) {
      throw new Error(`Dimensione non coerente per ${name}.`);
    }
    files.set(name, bytes);
  }
  return files;
}
