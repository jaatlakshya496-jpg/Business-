interface SupabaseConfig {
  baseUrl: string;
  serviceRoleKey: string;
  bucket: string;
}

export interface StoredApplication {
  id: string;
  [key: string]: unknown;
}

export interface StoredDocument {
  bytes: Buffer;
  mimeType: string;
}

function getConfig(): SupabaseConfig {
  const baseUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(process.env.SUPABASE_STORAGE_BUCKET || 'customer-documents').trim();
  if (!baseUrl || !serviceRoleKey || !bucket) {
    throw new Error('Supabase URL, service role key, and private storage bucket are required.');
  }

  const parsedUrl = new URL(baseUrl);
  if (process.env.NODE_ENV === 'production' && parsedUrl.protocol !== 'https:') {
    throw new Error('Supabase must use HTTPS in production.');
  }
  return { baseUrl, serviceRoleKey, bucket };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function requestHeaders(config: SupabaseConfig, extra: Record<string, string> = {}) {
  return {
    apikey: config.serviceRoleKey,
    Authorization: `Bearer ${config.serviceRoleKey}`,
    ...extra,
  };
}

function safeStoragePath(path: string): string {
  if (
    !path ||
    path.startsWith('/') ||
    path.split('/').some(segment => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error('Invalid private document storage path.');
  }
  return path.split('/').map(encodeURIComponent).join('/');
}

async function ensureSuccess(response: Response, operation: string): Promise<void> {
  if (!response.ok) {
    throw new Error(`${operation} failed with status ${response.status}.`);
  }
}

export async function loadApplications(): Promise<StoredApplication[]> {
  const config = getConfig();
  const response = await fetch(
    `${config.baseUrl}/rest/v1/business_applications?select=id,data&order=created_at.desc`,
    { headers: requestHeaders(config) }
  );
  await ensureSuccess(response, 'Loading persisted applications');
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error('Supabase returned an invalid application collection.');

  return rows.map((row: any) => {
    if (
      !row ||
      typeof row.id !== 'string' ||
      !row.data ||
      typeof row.data !== 'object' ||
      row.data.id !== row.id
    ) {
      throw new Error('Supabase returned a malformed application record.');
    }
    return row.data as StoredApplication;
  });
}

export async function persistApplication(application: StoredApplication): Promise<void> {
  const config = getConfig();
  const response = await fetch(
    `${config.baseUrl}/rest/v1/business_applications?on_conflict=id`,
    {
      method: 'POST',
      headers: requestHeaders(config, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({ id: application.id, data: application }),
    }
  );
  await ensureSuccess(response, 'Persisting application');
}

export async function deleteApplicationRecord(applicationId: string): Promise<void> {
  const config = getConfig();
  const response = await fetch(
    `${config.baseUrl}/rest/v1/business_applications?id=eq.${encodeURIComponent(applicationId)}`,
    {
      method: 'DELETE',
      headers: requestHeaders(config, { Prefer: 'return=minimal' }),
    }
  );
  await ensureSuccess(response, 'Deleting persisted application');
}

export async function uploadPrivateDocument(
  storagePath: string,
  bytes: Buffer,
  mimeType: string
): Promise<void> {
  const config = getConfig();
  const encodedPath = safeStoragePath(storagePath);
  const response = await fetch(
    `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${encodedPath}`,
    {
      method: 'POST',
      headers: requestHeaders(config, {
        'Content-Type': mimeType,
        'x-upsert': 'false',
      }),
      body: Uint8Array.from(bytes).buffer,
    }
  );
  await ensureSuccess(response, 'Storing private document');
}

export async function downloadPrivateDocument(storagePath: string): Promise<StoredDocument | null> {
  const config = getConfig();
  const encodedPath = safeStoragePath(storagePath);
  const response = await fetch(
    `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${encodedPath}`,
    { headers: requestHeaders(config) }
  );
  if (response.status === 404) return null;
  await ensureSuccess(response, 'Downloading private document');
  return {
    bytes: Buffer.from(await response.arrayBuffer()),
    mimeType: response.headers.get('Content-Type') || 'application/octet-stream',
  };
}

export async function deletePrivateDocument(storagePath: string): Promise<void> {
  const config = getConfig();
  safeStoragePath(storagePath);
  const response = await fetch(
    `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}`,
    {
      method: 'DELETE',
      headers: requestHeaders(config, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefixes: [storagePath] }),
    }
  );
  await ensureSuccess(response, 'Deleting private document');
}
