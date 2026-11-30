import { describe, expect, it } from 'vitest';
import { isNoiseEvent, NoiseEvent } from './noise-event.model';

function legacyEvent(): NoiseEvent {
  return {
    id: 'synthetic-001',
    startedAt: '2026-11-30T21:00:00+01:00',
    createdAt: '2026-11-30T21:01:00+01:00',
    updatedAt: '2026-11-30T21:01:00+01:00',
    locationLabel: 'Camera sintetica',
    room: 'Camera',
    eventType: 'HUM',
    continuityType: 'intermittent',
    perceivedIntensity: 3,
    perceivedEffects: ['simple-observation'],
    suspectedSource: 'Sorgente sconosciuta (ipotesi)',
    description: 'Descrizione sintetica.',
    notes: '',
    status: 'draft',
    tags: [],
    attachmentIds: [],
  };
}

describe('NoiseEvent provenance compatibility', () => {
  it('accepts legacy events without a provenance field', () => {
    expect(isNoiseEvent(legacyEvent())).toBe(true);
  });

  it('accepts a validated provenance record', () => {
    const event = legacyEvent();
    event.provenance = [
      {
        field: 'suspectedSource',
        classification: 'USER_DECLARED',
        recordedAt: '2026-11-30T21:01:00+01:00',
      },
    ];
    expect(isNoiseEvent(event)).toBe(true);
  });

  it('rejects unknown provenance classes and invalid timestamps', () => {
    const event = legacyEvent();
    event.provenance = [
      {
        field: 'suspectedSource',
        classification: 'CERTIFIED',
        recordedAt: 'not-a-date',
      } as never,
    ];
    expect(isNoiseEvent(event)).toBe(false);
  });
});
