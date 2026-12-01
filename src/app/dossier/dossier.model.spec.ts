import { describe, expect, it } from 'vitest';
import { DossierEntry, isDossierEntry, parseSharedSnapshot, shareState, unitsByRelation } from './dossier.model';

function dossierEntry(overrides: Partial<DossierEntry> = {}): DossierEntry {
  return {
    id: 'finding-1',
    kind: 'finding',
    title: 'Bagni impilati sulla stessa verticale',
    body: 'Planimetrie dei piani 2, 3 e 4.',
    status: 'documented',
    category: 'analysis',
    date: '2026-12-01',
    tags: ['planimetrie'],
    sourceIds: [],
    order: 10,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

const unit = (id: string, relation: 'mine' | 'above' | 'below' | 'side', reference: string) =>
  dossierEntry({
    id,
    kind: 'unit',
    title: reference,
    unit: { relation, staircase: 'E', floor: '3', reference, codes: [], occupants: '', contact: '' },
  });

describe('dossier model', () => {
  it('requires the kind-specific payload and safe identifiers', () => {
    expect(isDossierEntry(dossierEntry())).toBe(true);
    expect(isDossierEntry(dossierEntry({ kind: 'unit' }))).toBe(false);
    expect(isDossierEntry(dossierEntry({ kind: 'document' }))).toBe(false);
    expect(isDossierEntry(dossierEntry({ id: '../escape' }))).toBe(false);
    expect(isDossierEntry(dossierEntry({ date: '01/12/2026' }))).toBe(false);
    expect(isDossierEntry(unit('unit-90', 'mine', 'E90'))).toBe(true);
  });

  it('groups units by their position relative to the owner', () => {
    const groups = unitsByRelation([
      unit('u-above', 'above', 'E93-94'),
      unit('u-mine', 'mine', 'E90'),
      unit('u-below', 'below', 'E85-86'),
    ]);
    expect(groups.mine.map((entry) => entry.unit?.reference)).toEqual(['E90']);
    expect(groups.above.map((entry) => entry.unit?.reference)).toEqual(['E93-94']);
    expect(groups.below.map((entry) => entry.unit?.reference)).toEqual(['E85-86']);
    expect(groups.side).toEqual([]);
  });

  it('keeps only valid shared items and reports how many were dropped', () => {
    const snapshot = parseSharedSnapshot({ events: [{ id: 'broken' }], clips: [], entries: [dossierEntry(), { id: 'x' }] });
    expect(snapshot.entries).toHaveLength(1);
    expect(snapshot.events).toEqual([]);
    expect(snapshot.rejected).toBe(2);
    expect(() => parseSharedSnapshot({ events: 'no' })).toThrow();
  });

  it('derives the invitation state from revocation and expiry', () => {
    const base = { id: 's', granteeEmail: 'avv@example.com', label: '', createdAt: '2026-12-01T00:00:00Z' };
    const now = new Date('2026-12-10T00:00:00Z');
    expect(shareState({ ...base, expiresAt: null, revokedAt: null }, now)).toBe('active');
    expect(shareState({ ...base, expiresAt: '2026-12-05T00:00:00Z', revokedAt: null }, now)).toBe('expired');
    expect(shareState({ ...base, expiresAt: null, revokedAt: '2026-12-02T00:00:00Z' }, now)).toBe('revoked');
  });
});
