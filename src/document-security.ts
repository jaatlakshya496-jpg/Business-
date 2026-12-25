export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export interface IncomingDocument {
  name?: unknown;
  type?: unknown;
  size?: unknown;
  mimeType?: unknown;
  contentBase64?: unknown;
}

export interface ValidatedDocument {
  name: string;
  type: string;
  size: string;
  mimeType: string;
  bytes: Buffer;
}

export class InvalidDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidDocumentError';
  }
}

function normalizeMimeType(value: string): string {
  const normalized = value.trim().toLowerCase();
  return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
}

function sniffMimeType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateDocumentUpload(document: IncomingDocument): ValidatedDocument {
  if (!document || typeof document !== 'object') {
    throw new InvalidDocumentError('Each document must be a file object.');
  }
  const raw = typeof document.contentBase64 === 'string' ? document.contentBase64.trim() : '';
  if (!raw) throw new InvalidDocumentError('Each document must include file contents.');

  let base64Payload = raw;
  let dataUrlMimeType = '';
  if (raw.startsWith('data:')) {
    const match = raw.match(/^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
    if (!match) throw new InvalidDocumentError('Document data is not a valid base64 data URL.');
    dataUrlMimeType = normalizeMimeType(match[1]);
    base64Payload = match[2];
  }
  if (base64Payload.length > Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4) {
    throw new InvalidDocumentError('Each document must be 5MB or smaller.');
  }
  const base64Tail = base64Payload.slice(-4);
  if (
    base64Payload.length % 4 !== 0 ||
    /[^A-Za-z0-9+/=]/.test(base64Payload) ||
    (base64Tail.includes('=')
      ? !/^[A-Za-z0-9+/]{2}==$|^[A-Za-z0-9+/]{3}=$/.test(base64Tail)
      : !/^[A-Za-z0-9+/]{4}$/.test(base64Tail))
  ) {
    throw new InvalidDocumentError('Document data is not valid base64.');
  }

  const bytes = Buffer.from(base64Payload, 'base64');
  if (bytes.toString('base64') !== base64Payload) {
    throw new InvalidDocumentError('Document data is not valid base64.');
  }
  if (!bytes.length) throw new InvalidDocumentError('The selected document is empty.');
  if (bytes.length > MAX_DOCUMENT_BYTES) {
    throw new InvalidDocumentError('Each document must be 5MB or smaller.');
  }

  const signatureMimeType = sniffMimeType(bytes);
  if (!signatureMimeType) {
    throw new InvalidDocumentError('Unsupported document signature. Upload a genuine PDF, JPEG, PNG, or WebP file.');
  }

  const declaredMimeType = typeof document.mimeType === 'string'
    ? normalizeMimeType(document.mimeType)
    : '';
  if (
    (declaredMimeType && declaredMimeType !== signatureMimeType) ||
    (dataUrlMimeType && dataUrlMimeType !== signatureMimeType)
  ) {
    throw new InvalidDocumentError('The document MIME type does not match its file signature.');
  }

  const name = String(document.name || 'Document')
    .replace(/[^\w.-]/g, '_')
    .slice(0, 120) || 'document';
  const type = String(document.type || 'Supporting Document').slice(0, 60);

  return {
    name,
    type,
    size: `${Math.max(1, Math.round(bytes.length / 1024))} KB`,
    mimeType: signatureMimeType,
    bytes,
  };
}
