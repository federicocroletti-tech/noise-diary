import { DossierEntry, isDossierEntry } from './dossier.model';
import { isSafeZipPath } from './zip-reader';

export const DOSSIER_PACKAGE_FORMAT = 'noise-diary-dossier';
export const DOSSIER_PACKAGE_MANIFEST = 'fascicolo.json';

export interface DossierPackageItem {
  entry: DossierEntry;
  packagePath?: string;
}

export interface DossierImportStep {
  entry: DossierEntry;
  bytes?: Uint8Array<ArrayBuffer>;
  /** Falso quando lo stesso file (stesso ID e stessa impronta) è già nell'account. */
  upload: boolean;
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function parseDossierPackage(manifest: unknown): DossierPackageItem[] {
  if (
    manifest === null ||
    typeof manifest !== 'object' ||
    !('format' in manifest) ||
    manifest.format !== DOSSIER_PACKAGE_FORMAT ||
    !('version' in manifest) ||
    manifest.version !== 1 ||
    !('entries' in manifest) ||
    !Array.isArray(manifest.entries)
  ) {
    throw new Error(`${DOSSIER_PACKAGE_MANIFEST} mancante o non valido: il file non è un pacchetto del fascicolo.`);
  }
  const ids = new Set<string>();
  return manifest.entries.map((raw: unknown, index: number) => {
    if (raw === null || typeof raw !== 'object') {
      throw new Error(`La voce ${index + 1} del pacchetto non è valida.`);
    }
    const { packagePath, ...entry } = raw as Record<string, unknown>;
    if (!isDossierEntry(entry)) {
      throw new Error(`La voce ${index + 1} del pacchetto non rispetta il formato del fascicolo.`);
    }
    if (ids.has(entry.id)) {
      throw new Error(`Il pacchetto contiene due voci con ID ${entry.id}.`);
    }
    ids.add(entry.id);
    if (entry.kind === 'document' && (typeof packagePath !== 'string' || !isSafeZipPath(packagePath))) {
      throw new Error(`Il documento "${entry.title}" non indica un file valido nel pacchetto.`);
    }
    return { entry, packagePath: typeof packagePath === 'string' ? packagePath : undefined };
  });
}

export async function planDossierImport(
  items: readonly DossierPackageItem[],
  files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>,
  existing: readonly DossierEntry[],
): Promise<DossierImportStep[]> {
  const existingById = new Map(existing.map((entry) => [entry.id, entry]));
  const steps: DossierImportStep[] = [];
  for (const { entry, packagePath } of items) {
    if (entry.kind !== 'document' || !entry.file || !packagePath) {
      steps.push({ entry, upload: false });
      continue;
    }
    const bytes = files.get(packagePath);
    if (!bytes) {
      throw new Error(`Nel pacchetto manca il file ${packagePath}.`);
    }
    if (bytes.length !== entry.file.sizeBytes) {
      throw new Error(`La dimensione di ${entry.file.fileName} non corrisponde all’indice del pacchetto.`);
    }
    const hash = await sha256Hex(bytes);
    if (hash !== entry.file.sha256.toLowerCase()) {
      throw new Error(`L’impronta SHA-256 di ${entry.file.fileName} non corrisponde: il file potrebbe essere alterato.`);
    }
    const previous = existingById.get(entry.id)?.file;
    const upload = !(previous && previous.fileId === entry.file.fileId && previous.sha256.toLowerCase() === hash);
    steps.push({ entry, bytes, upload });
  }
  return steps;
}

const EXTENSION_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  mp4: 'video/mp4',
  webm: 'video/webm',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  eml: 'message/rfc822',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Tipo MIME accettato dal servizio file; i tipi interpretabili dal browser (HTML, SVG) diventano binari. */
export function mimeTypeForFileName(fileName: string, declared = ''): string {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  const byExtension = EXTENSION_MIME_TYPES[extension];
  if (byExtension) {
    return byExtension;
  }
  if (/^(application\/pdf|image\/(png|jpeg|webp|gif)|audio\/[a-z0-9.+-]+|text\/(plain|csv|markdown))$/.test(declared)) {
    return declared;
  }
  return 'application/octet-stream';
}
