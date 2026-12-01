import { NoiseEvent } from '../domain/noise-event.model';
import { AudioClip } from './models/audio-clip.model';
import { calculateSha256 } from './audio-recording.service';

interface AudioIntegrityReportBody {
  format: 'noise-diary-audio-integrity-report';
  schemaVersion: 1;
  generatedAt: string;
  event: {
    id: string;
    startedAt: string;
  };
  recording: {
    id: string;
    kind: AudioClip['kind'];
    fileName: string;
    mimeType: string;
    createdAt: string;
    durationMs: number;
    sizeBytes: number;
    origin: AudioClip['origin'];
    storedSha256: string;
    verifiedSha256: string;
    integrityCheck: 'MATCH';
  };
  reportDigest: {
    algorithm: 'SHA-256';
    scope: 'JSON UTF-8 pretty-printed with two spaces, excluding reportSha256';
  };
  limitations: string;
}

export interface AudioIntegrityReport extends AudioIntegrityReportBody {
  reportSha256: string;
}

export async function createAudioIntegrityReport(
  event: NoiseEvent,
  clip: AudioClip,
  generatedAt = new Date(),
): Promise<Blob> {
  if (event.id !== clip.eventId) {
    throw new Error('La registrazione non corrisponde all’episodio selezionato.');
  }
  if (
    clip.blob.size !== clip.sizeBytes ||
    !/^[a-f0-9]{64}$/i.test(clip.sha256) ||
    !globalThis.crypto?.subtle
  ) {
    throw new Error('Metadati o file audio non validi: rapporto di integrità non generato.');
  }

  const verifiedSha256 = await calculateSha256(clip.blob);
  if (verifiedSha256 !== clip.sha256.toLowerCase()) {
    throw new Error('Il controllo SHA-256 non coincide: rapporto di integrità non generato.');
  }

  const body: AudioIntegrityReportBody = {
    format: 'noise-diary-audio-integrity-report',
    schemaVersion: 1,
    generatedAt: generatedAt.toISOString(),
    event: {
      id: event.id,
      startedAt: event.startedAt,
    },
    recording: {
      id: clip.id,
      kind: clip.kind,
      fileName: clip.fileName,
      mimeType: clip.mimeType,
      createdAt: clip.createdAt,
      durationMs: clip.durationMs,
      sizeBytes: clip.sizeBytes,
      origin: clip.origin,
      storedSha256: clip.sha256.toLowerCase(),
      verifiedSha256,
      integrityCheck: 'MATCH',
    },
    reportDigest: {
      algorithm: 'SHA-256',
      scope: 'JSON UTF-8 pretty-printed with two spaces, excluding reportSha256',
    },
    limitations:
      'Generated locally using the device clock. This report is not a digital signature, trusted timestamp, acoustic measurement, or certification of origin or authenticity.',
  };
  const reportSha256 = await calculateSha256(
    new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }),
  );
  const report: AudioIntegrityReport = { ...body, reportSha256 };
  return new Blob([`${JSON.stringify(report, null, 2)}\n`], {
    type: 'application/json',
  });
}
