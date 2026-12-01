import { AwsClient, AwsV4Signer } from 'aws4fetch';
import { createRemoteJWKSet, jwtVerify } from 'jose';

// Documenti del fascicolo nello stesso bucket privato degli audio, sotto il prefisso `<utente>/dossier/`.
// Gli invitati possono solo scaricare: l'autorizzazione è decisa dal database (RPC con il loro JWT).
const bucket = 'diary-audio';
const maxFileBytes = 100 * 1024 * 1024;
const signedUrlSeconds = '300';
const allowedOrigins = new Set([
  'https://federicocroletti-tech.github.io',
  'http://localhost:4200',
]);
const corsConfiguration = `<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <CORSRule>
    <AllowedOrigin>https://federicocroletti-tech.github.io</AllowedOrigin>
    <AllowedOrigin>http://localhost:4200</AllowedOrigin>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedMethod>PUT</AllowedMethod>
    <AllowedMethod>HEAD</AllowedMethod>
    <AllowedHeader>*</AllowedHeader>
    <ExposeHeader>ETag</ExposeHeader>
    <MaxAgeSeconds>3600</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>`;
const fileIdPattern = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,128}$/;
const ownerIdPattern = /^[A-Za-z0-9-]{1,64}$/;
// SVG e HTML esclusi: verrebbero interpretati dal browser.
const allowedMimeType =
  /^(application\/pdf|image\/(png|jpeg|webp|gif)|audio\/[a-z0-9.+-]{1,40}|video\/(mp4|webm|quicktime)|text\/(plain|csv|markdown)|application\/json|message\/rfc822|application\/zip|application\/msword|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet)|application\/octet-stream)$/;

const storageEndpoint = requiredEnvironmentVariable('AWS_ENDPOINT_URL_S3').replace(/\/+$/, '');
const storageRegion = requiredEnvironmentVariable('AWS_REGION');
const storageAccessKeyId = requiredEnvironmentVariable('AWS_ACCESS_KEY_ID');
const storageSecretAccessKey = requiredEnvironmentVariable('AWS_SECRET_ACCESS_KEY');
const storageSessionToken = process.env.AWS_SESSION_TOKEN;
const dataApiUrl = (
  process.env.NEON_DATA_API_URL ??
  'https://ep-restless-bonus-basth1c3.apirest.c-8.eu-central-1.aws.neon.tech/noise_diary/rest/v1'
).replace(/\/+$/, '');
const storage = new AwsClient({
  accessKeyId: storageAccessKeyId,
  secretAccessKey: storageSecretAccessKey,
  sessionToken: storageSessionToken,
  service: 's3',
  region: storageRegion,
  retries: 0,
});
const jwks = createRemoteJWKSet(new URL(requiredEnvironmentVariable('NEON_AUTH_JWKS_URL')));
const issuer = new URL(requiredEnvironmentVariable('NEON_AUTH_BASE_URL')).origin;
let corsSetup: Promise<void> | undefined;

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing Neon-injected environment variable: ${name}`);
  }
  return value;
}

function objectUrl(key: string): URL {
  return new URL(`${storageEndpoint}/${bucket}/${key}`);
}

function responseHeaders(origin: string): HeadersInit {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, content-length, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin',
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string): Response {
  return Response.json(body, { status, headers: responseHeaders(origin) });
}

function ensureStorageCors(): Promise<void> {
  if (!corsSetup) {
    const url = new URL(`${storageEndpoint}/${bucket}`);
    url.searchParams.set('cors', '');
    corsSetup = storage
      .fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/xml' },
        body: corsConfiguration,
      })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to configure bucket CORS (HTTP ${response.status}).`);
        }
      })
      .catch((error: unknown) => {
        corsSetup = undefined;
        throw error;
      });
  }
  return corsSetup;
}

async function sign(url: URL, method: 'GET' | 'PUT', headers?: Record<string, string>): Promise<string> {
  url.searchParams.set('X-Amz-Expires', signedUrlSeconds);
  const signed = await new AwsV4Signer({
    url: url.toString(),
    method,
    accessKeyId: storageAccessKeyId,
    secretAccessKey: storageSecretAccessKey,
    sessionToken: storageSessionToken,
    service: 's3',
    region: storageRegion,
    signQuery: true,
    allHeaders: method === 'PUT',
    headers,
  }).sign();
  return signed.url.toString();
}

async function isDownloadAuthorized(
  token: string,
  ownerId: string,
  kind: 'audio' | 'document',
  fileId: string,
): Promise<boolean> {
  const response = await fetch(`${dataApiUrl}/rpc/dossier_authorize_download`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_owner: ownerId, p_kind: kind, p_id: fileId }),
  });
  if (!response.ok) {
    return false;
  }
  return (await response.json()) === true;
}

function field(body: object, name: string): unknown {
  return name in body ? (body as Record<string, unknown>)[name] : undefined;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get('origin') ?? '';
    if (!allowedOrigins.has(origin)) {
      return new Response('Forbidden', { status: 403 });
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: responseHeaders(origin) });
    }
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, origin);
    }

    const authorization = request.headers.get('authorization');
    if (!authorization?.toLowerCase().startsWith('bearer ')) {
      return jsonResponse({ error: 'Authentication required.' }, 401, origin);
    }
    const token = authorization.slice(7);
    let userId: string;
    try {
      const { payload } = await jwtVerify(token, jwks, { issuer });
      if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
        return jsonResponse({ error: 'Invalid authentication token.' }, 401, origin);
      }
      userId = encodeURIComponent(payload.sub);
    } catch {
      return jsonResponse({ error: 'Invalid authentication token.' }, 401, origin);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid request body.' }, 400, origin);
    }
    if (body === null || typeof body !== 'object') {
      return jsonResponse({ error: 'Invalid request body.' }, 400, origin);
    }

    const action = field(body, 'action');
    const fileId = field(body, 'fileId');
    const ownerField = field(body, 'ownerId');
    const kindField = field(body, 'kind') ?? 'document';
    if (
      typeof fileId !== 'string' ||
      !fileIdPattern.test(fileId) ||
      !['upload', 'download', 'delete'].includes(String(action)) ||
      (kindField !== 'document' && kindField !== 'audio') ||
      (ownerField !== undefined && (typeof ownerField !== 'string' || !ownerIdPattern.test(ownerField)))
    ) {
      return jsonResponse({ error: 'Invalid file request.' }, 400, origin);
    }
    const ownerId = typeof ownerField === 'string' ? ownerField : userId;
    const kind = kindField;
    const isOwner = ownerId === userId;
    if (action !== 'download' && (!isOwner || kind !== 'document')) {
      return jsonResponse({ error: 'Only the owner can change dossier documents.' }, 403, origin);
    }

    try {
      await ensureStorageCors();
      if (action === 'upload') {
        const mimeType = field(body, 'mimeType');
        const sizeBytes = field(body, 'sizeBytes');
        if (
          typeof mimeType !== 'string' ||
          !allowedMimeType.test(mimeType) ||
          typeof sizeBytes !== 'number' ||
          !Number.isSafeInteger(sizeBytes) ||
          sizeBytes < 1 ||
          sizeBytes > maxFileBytes
        ) {
          return jsonResponse({ error: 'Invalid document metadata.' }, 400, origin);
        }
        const url = await sign(objectUrl(`${userId}/dossier/${fileId}`), 'PUT', {
          'Content-Length': String(sizeBytes),
          'Content-Type': mimeType,
        });
        return jsonResponse({ url }, 200, origin);
      }

      if (action === 'download') {
        if (!isOwner && !(await isDownloadAuthorized(token, ownerId, kind, fileId))) {
          return jsonResponse({ error: 'Access not granted for this file.' }, 403, origin);
        }
        const key = kind === 'audio' ? `${ownerId}/${fileId}` : `${ownerId}/dossier/${fileId}`;
        return jsonResponse({ url: await sign(objectUrl(key), 'GET') }, 200, origin);
      }

      const deleted = await storage.fetch(objectUrl(`${userId}/dossier/${fileId}`), {
        method: 'DELETE',
      });
      if (!deleted.ok) {
        throw new Error(`Unable to delete dossier object (HTTP ${deleted.status}).`);
      }
      return jsonResponse({ success: true }, 200, origin);
    } catch (error) {
      console.error('Dossier file request failed.', error);
      return jsonResponse({ error: 'File storage is temporarily unavailable.' }, 500, origin);
    }
  },
};
