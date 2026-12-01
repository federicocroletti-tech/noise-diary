import { inject, Injectable, InjectionToken } from '@angular/core';
import { AudioClipMetadata } from '../audio/models/audio-clip.model';
import { NeonAuthService } from '../services/neon-auth.service';
import { NEON_DOSSIER_FUNCTION_URL } from '../services/neon-config';
import {
  createDossierId,
  DossierAccessLogRow,
  DossierEntry,
  DossierFileInfo,
  DossierShare,
  isDossierEntry,
  MAX_DOSSIER_FILE_BYTES,
  normalizeShareEmail,
  parseSharedSnapshot,
  SharedDossierRef,
  SharedDossierSnapshot,
  sortDossierEntries,
} from './dossier.model';
import {
  DOSSIER_PACKAGE_MANIFEST,
  parseDossierPackage,
  planDossierImport,
  sha256Hex,
} from './dossier-package';
import { readZip } from './zip-reader';

type DataClient = (typeof import('../services/neon-client'))['neonClient'];

interface RpcCapable {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export const DOSSIER_DATA_CLIENT = new InjectionToken<Promise<DataClient>>('DOSSIER_DATA_CLIENT', {
  providedIn: 'root',
  factory: () => import('../services/neon-client').then(({ neonClient }) => neonClient),
});

export const DOSSIER_FUNCTION_URL = new InjectionToken<string>('DOSSIER_FUNCTION_URL', {
  providedIn: 'root',
  factory: () => NEON_DOSSIER_FUNCTION_URL,
});

export interface DossierImportProgress {
  done: number;
  total: number;
  current: string;
}

export interface DossierImportResult {
  saved: number;
  uploaded: number;
  unchangedFiles: number;
}

interface FileServiceResponse {
  url?: string;
  success?: boolean;
  error?: string;
}

const SHARED_FILE_DENIED = 'Access not granted for this file.';

@Injectable({ providedIn: 'root' })
export class DossierRepository {
  private readonly auth = inject(NeonAuthService);
  private readonly dataClient = inject(DOSSIER_DATA_CLIENT);
  private readonly functionUrl = inject(DOSSIER_FUNCTION_URL);

  async listEntries(): Promise<DossierEntry[]> {
    const client = await this.dataClient;
    const { data, error } = await client.from('dossier_entries').select('id,kind,payload');
    if (error) {
      throw new Error(`Impossibile caricare il fascicolo: ${error.message}`);
    }
    const entries = (data ?? []).map(({ id, kind, payload }) => {
      if (!isDossierEntry(payload) || payload.id !== id || payload.kind !== kind) {
        throw new Error('Una voce del fascicolo non rispetta il formato previsto; nessun dato è stato modificato.');
      }
      return payload;
    });
    return sortDossierEntries(entries);
  }

  async saveEntry(entry: DossierEntry): Promise<void> {
    if (!isDossierEntry(entry)) {
      throw new Error('La voce non è valida: controlla titolo, data e campi obbligatori.');
    }
    const client = await this.dataClient;
    const { error } = await client
      .from('dossier_entries')
      .upsert({ id: entry.id, kind: entry.kind, payload: entry }, { onConflict: 'user_id,id' });
    if (error) {
      throw new Error(`Impossibile salvare la voce del fascicolo: ${error.message}`);
    }
  }

  async deleteEntry(entry: DossierEntry): Promise<void> {
    if (entry.file) {
      await this.fileRequest({ action: 'delete', fileId: entry.file.fileId });
    }
    const client = await this.dataClient;
    const { error } = await client.from('dossier_entries').delete().eq('id', entry.id);
    if (error) {
      throw new Error(`File rimosso ma voce non eliminata: ${error.message}`);
    }
  }

  async uploadFile(fileId: string, content: Blob | Uint8Array<ArrayBuffer>, mimeType: string): Promise<void> {
    const size = content instanceof Blob ? content.size : content.byteLength;
    if (size < 1 || size > MAX_DOSSIER_FILE_BYTES) {
      throw new Error('Ogni documento deve avere una dimensione tra 1 byte e 100 MB.');
    }
    const url = await this.fileRequest({ action: 'upload', fileId, mimeType, sizeBytes: size });
    const body = content instanceof Blob ? content : new Blob([content], { type: mimeType });
    const response = await fetch(url, { method: 'PUT', headers: { 'Content-Type': mimeType }, body });
    if (!response.ok) {
      throw new Error(`Caricamento del documento non riuscito (HTTP ${response.status}).`);
    }
  }

  async downloadDocument(file: DossierFileInfo, ownerId?: string): Promise<Blob> {
    const url = await this.fileRequest({ action: 'download', fileId: file.fileId, ownerId, kind: 'document' });
    return this.fetchVerified(url, file.sizeBytes, file.sha256, file.mimeType);
  }

  async downloadSharedAudio(clip: AudioClipMetadata, ownerId: string): Promise<Blob> {
    const url = await this.fileRequest({ action: 'download', fileId: clip.id, ownerId, kind: 'audio' });
    return this.fetchVerified(url, clip.sizeBytes, clip.sha256, clip.mimeType);
  }

  async listShares(): Promise<DossierShare[]> {
    const client = await this.dataClient;
    const { data, error } = await client
      .from('dossier_shares')
      .select('id,grantee_email,label,created_at,expires_at,revoked_at')
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`Impossibile leggere gli inviti: ${error.message}`);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      granteeEmail: row.grantee_email,
      label: row.label,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
    }));
  }

  async createShare(email: string, label: string, expiresAt: string | null): Promise<void> {
    const granteeEmail = normalizeShareEmail(email);
    const owner = await this.auth.getCurrentUser();
    if (owner && owner.email.trim().toLowerCase() === granteeEmail) {
      throw new Error('Non puoi invitare il tuo stesso indirizzo.');
    }
    if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
      throw new Error('La scadenza dell’invito deve essere futura.');
    }
    const client = await this.dataClient;
    const { error } = await client.from('dossier_shares').insert({
      id: createDossierId('share'),
      grantee_email: granteeEmail,
      label: label.trim().slice(0, 120),
      expires_at: expiresAt,
    });
    if (error) {
      throw new Error(
        /duplicate|unique/i.test(error.message)
          ? 'Esiste già un invito attivo per questo indirizzo.'
          : `Impossibile creare l’invito: ${error.message}`,
      );
    }
  }

  async revokeShare(id: string): Promise<void> {
    const client = await this.dataClient;
    const { error } = await client
      .from('dossier_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .is('revoked_at', null);
    if (error) {
      throw new Error(`Impossibile revocare l’invito: ${error.message}`);
    }
  }

  async listAccessLog(limit = 200): Promise<DossierAccessLogRow[]> {
    const client = await this.dataClient;
    const { data, error } = await client
      .from('dossier_access_log')
      .select('id,actor_email,action,target,at')
      .order('at', { ascending: false })
      .limit(limit);
    if (error) {
      throw new Error(`Impossibile leggere il registro accessi: ${error.message}`);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      actorEmail: row.actor_email,
      action: row.action,
      target: row.target,
      at: row.at,
    }));
  }

  async sharedWithMe(): Promise<SharedDossierRef[]> {
    const data = await this.rpc('dossier_shared_with_me');
    if (!Array.isArray(data)) {
      throw new Error('Elenco dei fascicoli condivisi non valido.');
    }
    return data.flatMap((row: Record<string, unknown>) =>
      typeof row['owner_id'] === 'string' && typeof row['share_id'] === 'string'
        ? [
            {
              ownerId: row['owner_id'],
              ownerEmail: typeof row['owner_email'] === 'string' ? row['owner_email'] : null,
              ownerName: typeof row['owner_name'] === 'string' ? row['owner_name'] : null,
              shareId: row['share_id'],
              label: typeof row['label'] === 'string' ? row['label'] : '',
              createdAt: String(row['created_at'] ?? ''),
              expiresAt: typeof row['expires_at'] === 'string' ? row['expires_at'] : null,
            },
          ]
        : [],
    );
  }

  async sharedSnapshot(ownerId: string): Promise<SharedDossierSnapshot> {
    return parseSharedSnapshot(await this.rpc('dossier_shared_snapshot', { p_owner: ownerId }));
  }

  async importPackage(
    file: Blob,
    onProgress: (progress: DossierImportProgress) => void = () => undefined,
  ): Promise<DossierImportResult> {
    const files = await readZip(new Uint8Array(await file.arrayBuffer()));
    const manifestBytes = files.get(DOSSIER_PACKAGE_MANIFEST);
    if (!manifestBytes) {
      throw new Error(`Nel pacchetto manca ${DOSSIER_PACKAGE_MANIFEST}.`);
    }
    let manifest: unknown;
    try {
      manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
    } catch {
      throw new Error(`${DOSSIER_PACKAGE_MANIFEST} non è un JSON valido.`);
    }
    // Tutti i controlli (formato, file presenti, dimensioni, SHA-256) precedono qualunque scrittura.
    const steps = await planDossierImport(parseDossierPackage(manifest), files, await this.listEntries());
    let uploaded = 0;
    let unchangedFiles = 0;
    for (const [index, step] of steps.entries()) {
      onProgress({ done: index, total: steps.length, current: step.entry.title });
      if (step.bytes && step.entry.file) {
        if (step.upload) {
          await this.uploadFile(step.entry.file.fileId, step.bytes, step.entry.file.mimeType);
          uploaded++;
        } else {
          unchangedFiles++;
        }
      }
      await this.saveEntry(step.entry);
    }
    onProgress({ done: steps.length, total: steps.length, current: '' });
    return { saved: steps.length, uploaded, unchangedFiles };
  }

  private async fetchVerified(url: string, sizeBytes: number, sha256: string, mimeType: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Download non riuscito (HTTP ${response.status}).`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== sizeBytes) {
      throw new Error('La dimensione del file scaricato non corrisponde ai metadati.');
    }
    if ((await sha256Hex(bytes)) !== sha256.toLowerCase()) {
      throw new Error('Il file scaricato non supera il controllo SHA-256.');
    }
    return new Blob([bytes], { type: mimeType });
  }

  private async fileRequest(body: Record<string, unknown>): Promise<string> {
    if (!this.functionUrl) {
      throw new Error('Il servizio file del fascicolo non è ancora configurato.');
    }
    const token = await this.auth.getAccessToken();
    const response = await fetch(this.functionUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let result: FileServiceResponse;
    try {
      result = (await response.json()) as FileServiceResponse;
    } catch (error) {
      throw new Error(`Risposta non valida dal servizio file: ${String(error)}`);
    }
    if (!response.ok) {
      throw new Error(
        result.error === SHARED_FILE_DENIED
          ? 'Accesso non autorizzato a questo file.'
          : (result.error ?? `Servizio file non disponibile (HTTP ${response.status}).`),
      );
    }
    if (body['action'] === 'delete') {
      return '';
    }
    if (typeof result.url !== 'string' || !result.url.startsWith('https://')) {
      throw new Error('Il servizio file ha restituito un URL non valido.');
    }
    return result.url;
  }

  private async rpc(fn: string, args?: Record<string, unknown>): Promise<unknown> {
    const client = (await this.dataClient) as unknown as RpcCapable;
    const { data, error } = await client.rpc(fn, args);
    if (error) {
      throw new Error(error.message);
    }
    return data;
  }
}
