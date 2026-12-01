import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NeonAuthService } from '../services/neon-auth.service';
import { sha256Hex } from './dossier-package';
import { DossierEntry } from './dossier.model';
import { DOSSIER_DATA_CLIENT, DOSSIER_FUNCTION_URL, DossierRepository } from './dossier.repository';
import { buildZip } from './zip-test-fixture';

const encode = (value: string) => new TextEncoder().encode(value);
const FUNCTION_URL = 'https://dossier.example/';
const STORAGE_URL = 'https://storage.example/signed-put';
const timestamp = '2026-12-01T10:00:00.000Z';
const pdf = encode('%PDF-1.4 pianta piano terzo');

async function documentEntry(): Promise<DossierEntry> {
  return {
    id: 'doc-scan159',
    kind: 'document',
    title: 'Pianta piano terzo',
    body: '',
    status: 'documented',
    category: 'Planimetrie',
    date: '2024-12-31',
    tags: [],
    sourceIds: [],
    order: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    file: {
      fileId: 'doc-scan159',
      fileName: 'scan159.pdf',
      mimeType: 'application/pdf',
      sizeBytes: pdf.length,
      sha256: await sha256Hex(pdf),
      source: 'Portale condominiale',
    },
  };
}

const finding: DossierEntry = {
  id: 'finding-stack',
  kind: 'finding',
  title: 'Bagni sulla stessa verticale',
  body: 'Piani 2, 3 e 4.',
  status: 'documented',
  category: 'analysis',
  tags: [],
  sourceIds: ['doc-scan159'],
  order: 2,
  createdAt: timestamp,
  updatedAt: timestamp,
};

function packageFile(entries: unknown[], fileBytes = pdf): Blob {
  const manifest = { format: 'noise-diary-dossier', version: 1, createdAt: timestamp, entries };
  return new Blob([
    buildZip([
      { name: 'fascicolo.json', data: encode(JSON.stringify(manifest)) },
      { name: 'files/scan159.pdf', data: fileBytes },
    ]),
  ]);
}

describe('DossierRepository', () => {
  let rows: { id: string; kind: string; payload: unknown }[];
  const upsert = vi.fn();
  const insert = vi.fn();
  const fetchMock = vi.fn();
  let repository: DossierRepository;

  beforeEach(() => {
    rows = [];
    upsert.mockReset().mockResolvedValue({ error: null });
    insert.mockReset().mockResolvedValue({ error: null });
    fetchMock.mockReset().mockImplementation(async (url: string) =>
      url === FUNCTION_URL
        ? { ok: true, status: 200, json: async () => ({ url: STORAGE_URL }) }
        : { ok: true, status: 200 },
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = {
      from: () => ({
        select: () => Promise.resolve({ data: rows, error: null }),
        upsert,
        insert,
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: DOSSIER_DATA_CLIENT, useValue: Promise.resolve(client) },
        { provide: DOSSIER_FUNCTION_URL, useValue: FUNCTION_URL },
        {
          provide: NeonAuthService,
          useValue: {
            getAccessToken: async () => 'jwt',
            getCurrentUser: async () => ({ id: 'owner', email: 'Federico@Example.com', name: 'f', emailVerified: true }),
          },
        },
      ],
    });
    repository = TestBed.inject(DossierRepository);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('uploads verified package files and saves every entry', async () => {
    const document = await documentEntry();

    const result = await repository.importPackage(
      packageFile([{ ...document, packagePath: 'files/scan159.pdf' }, finding]),
    );

    expect(result).toEqual({ saved: 2, uploaded: 1, unchangedFiles: 0 });
    expect(fetchMock).toHaveBeenCalledWith(
      FUNCTION_URL,
      expect.objectContaining({ body: JSON.stringify({ action: 'upload', fileId: 'doc-scan159', mimeType: 'application/pdf', sizeBytes: pdf.length }) }),
    );
    expect(fetchMock).toHaveBeenCalledWith(STORAGE_URL, expect.objectContaining({ method: 'PUT' }));
    expect(upsert.mock.calls.map(([row]) => row.id)).toEqual(['doc-scan159', 'finding-stack']);
  });

  it('stops before any write when a file does not match its SHA-256', async () => {
    const document = await documentEntry();
    const tampered = encode('%PDF-1.4 pianta piano terzX');

    await expect(
      repository.importPackage(packageFile([{ ...document, packagePath: 'files/scan159.pdf' }, finding], tampered)),
    ).rejects.toThrow('SHA-256');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('does not upload again a file already stored with the same fingerprint', async () => {
    const document = await documentEntry();
    rows = [{ id: document.id, kind: document.kind, payload: document }];

    const result = await repository.importPackage(packageFile([{ ...document, packagePath: 'files/scan159.pdf' }]));

    expect(result).toEqual({ saved: 1, uploaded: 0, unchangedFiles: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('normalizes invitations and refuses to invite the owner', async () => {
    await repository.createShare('  Avvocato@Studio.IT ', ' Avvocato ', null);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ grantee_email: 'avvocato@studio.it', label: 'Avvocato', expires_at: null }),
    );

    await expect(repository.createShare('federico@example.com', '', null)).rejects.toThrow('tuo stesso indirizzo');
  });
});
