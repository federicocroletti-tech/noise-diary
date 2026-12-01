import { calculateSha256 } from './audio-recording.service';
import { createAudioIntegrityReport } from './audio-integrity-report';
import { AudioClip } from './models/audio-clip.model';
import { NoiseEvent } from '../domain/noise-event.model';

describe('createAudioIntegrityReport', () => {
  const event: NoiseEvent = {
    id: 'event-test',
    startedAt: '2026-11-30T19:00:00.000Z',
    createdAt: '2026-11-30T19:00:00.000Z',
    updatedAt: '2026-11-30T19:00:00.000Z',
    locationLabel: 'Luogo sintetico',
    room: 'Stanza sintetica',
    eventType: 'UNKNOWN',
    continuityType: 'unknown',
    perceivedIntensity: 2,
    perceivedEffects: ['simple-observation'],
    suspectedSource: 'Non identificata (ipotesi)',
    description: 'Evento sintetico',
    notes: '',
    status: 'draft',
    tags: [],
    attachmentIds: [],
  };

  async function createClip(
    blob = new Blob(['synthetic audio'], { type: 'audio/webm' }),
  ): Promise<AudioClip> {
    return {
      id: 'clip-test',
      eventId: event.id,
      kind: 'event',
      blob,
      fileName: 'synthetic.webm',
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationMs: 1200,
      createdAt: '2026-11-30T19:00:00.000Z',
      sha256: await calculateSha256(blob),
      origin: 'microphone',
      device: { platform: 'synthetic-test-platform' },
    };
  }

  it('creates a report only after the stored audio hash matches and includes a manifest digest', async () => {
    const clip = await createClip();
    const reportBlob = await createAudioIntegrityReport(
      event,
      clip,
      new Date('2026-11-30T20:00:00.000Z'),
    );
    const report = JSON.parse(await reportBlob.text()) as Record<string, unknown>;
    const { reportSha256, ...body } = report;

    expect(report).toMatchObject({
      format: 'noise-diary-audio-integrity-report',
      schemaVersion: 1,
      generatedAt: '2026-11-30T20:00:00.000Z',
      event: { id: event.id, startedAt: event.startedAt },
      recording: {
        id: clip.id,
        storedSha256: clip.sha256,
        verifiedSha256: clip.sha256,
        integrityCheck: 'MATCH',
      },
    });
    expect(reportSha256).toBe(
      await calculateSha256(
        new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }),
      ),
    );
    expect(report['limitations']).toContain('not a digital signature');
  });

  it('refuses to create a report when audio bytes do not match their stored hash', async () => {
    const clip = await createClip();
    const tamperedClip = { ...clip, blob: new Blob(['corrupted audio'], { type: 'audio/webm' }) };

    await expect(createAudioIntegrityReport(event, tamperedClip)).rejects.toThrow(
      'Il controllo SHA-256 non coincide',
    );
  });

  it('refuses a clip associated with a different event', async () => {
    const clip = await createClip();

    await expect(createAudioIntegrityReport({ ...event, id: 'other-event' }, clip)).rejects.toThrow(
      'non corrisponde',
    );
  });
});
