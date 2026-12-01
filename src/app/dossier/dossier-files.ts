import { NativeFileService } from '../services/native-file.service';

/** Apre un file verificato in una nuova scheda; la scheda è creata subito per non essere bloccata dal browser. */
export async function openInNewTab(load: () => Promise<Blob>): Promise<void> {
  const tab = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await load());
    if (tab) {
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export async function saveFile(files: NativeFileService, fileName: string, blob: Blob): Promise<void> {
  await files.saveOrShare(fileName.replace(/[\\/:*?"<>|]+/g, '_'), blob);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
