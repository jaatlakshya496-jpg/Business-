import assert from 'node:assert/strict';
import test from 'node:test';
import { InvalidDocumentError, MAX_DOCUMENT_BYTES, validateDocumentUpload } from './document-security.ts';

test('accepts a PDF when the declared MIME type matches its signature', () => {
  const content = Buffer.from('%PDF-1.7 sample').toString('base64');
  const document = validateDocumentUpload({
    name: 'invoice.pdf',
    type: 'Invoice',
    mimeType: 'application/pdf',
    contentBase64: content,
  });

  assert.equal(document.mimeType, 'application/pdf');
  assert.equal(document.name, 'invoice.pdf');
});

test('rejects a file whose declared MIME type does not match its signature', () => {
  const content = Buffer.from('%PDF-1.7 sample').toString('base64');
  assert.throws(
    () => validateDocumentUpload({
      name: 'invoice.png',
      mimeType: 'image/png',
      contentBase64: content,
    }),
    InvalidDocumentError
  );
});

test('rejects oversized documents', () => {
  assert.throws(
    () => validateDocumentUpload({
      name: 'large.pdf',
      mimeType: 'application/pdf',
      contentBase64: 'A'.repeat(Math.ceil((MAX_DOCUMENT_BYTES + 1) / 3) * 4),
    }),
    /5MB or smaller/
  );
});

test('rejects unsupported or malformed file signatures', () => {
  assert.throws(
    () => validateDocumentUpload({
      name: 'fake.pdf',
      mimeType: 'application/pdf',
      contentBase64: Buffer.from('not a PDF').toString('base64'),
    }),
    /Unsupported document signature/
  );
});

test('accepts the legacy image/jpg label only when the bytes are a JPEG', () => {
  const content = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
  const document = validateDocumentUpload({
    name: 'photo.jpg',
    mimeType: 'image/jpg',
    contentBase64: content,
  });
  assert.equal(document.mimeType, 'image/jpeg');
});
