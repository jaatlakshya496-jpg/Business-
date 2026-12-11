/**
 * Security Rules Payload-First TDD Specification ("Dirty Dozen" Verification Suite)
 * Documents the 12 adversarial payloads expected to return PERMISSION_DENIED
 * against firestore.rules when run with @firebase/rules-unit-testing.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: { uid: string; email?: string; email_verified?: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Application Create',
    actor: null,
    operation: 'create',
    path: 'applications/APP2026001',
    payload: {
      applicationId: 'APP2026001',
      ownerId: 'anon',
      status: 'Submitted',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    actor: { uid: 'spoof-uid', email: 'lakshyagamer6067@gmail.com', email_verified: false },
    operation: 'list',
    path: 'applications',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Owner Identity Spoofing on Create',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'applications/APP2026002',
    payload: {
      applicationId: 'APP2026002',
      ownerId: 'user-b',
      fullName: 'User A',
      mobile: '9876543210',
      email: 'a@example.com',
      address: 'Kaithal, Haryana',
      state: 'Haryana',
      district: 'Kaithal',
      pincode: '136027',
      tvModel: 'Apex 43"',
      selectedItem: '43 Inch Apex',
      subsidyPercent: 70,
      subsidyMonths: 12,
      monthlySubsidyAmount: 1341,
      totalSubsidyAmount: 16093,
      exchangeIncluded: 'No',
      referralCode: 'SNX-REF-112233',
      referredBy: '',
      documentNames: [],
      status: 'Submitted',
      adminRemarks: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / Ghost Field Injection',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'applications/APP2026003',
    payload: {
      applicationId: 'APP2026003',
      ownerId: 'user-a',
      isApprovedOverride: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-Approval Status Bypass on Create',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'applications/APP2026004',
    payload: {
      applicationId: 'APP2026004',
      ownerId: 'user-a',
      status: 'Approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-Admin Status Escalation on Update',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'applications/APP2026001',
    payload: {
      status: 'Approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal State Modification Lock Bypass',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'applications/APP_APPROVED',
    payload: {
      documentNames: ['new_doc.pdf'],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning via Oversized/Invalid Doc ID',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'applications/bad$id.' + 'x'.repeat(200),
    payload: { ownerId: 'user-a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Total Array Guard Type & Size Exhaustion',
    actor: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'applications/APP2026001',
    payload: {
      documentNames: [12345],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cross-User PII Read Attempt',
    actor: { uid: 'user-b', email: 'b@example.com', email_verified: true },
    operation: 'get',
    path: 'users/user-a/private/info',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unscoped Application List Scraping',
    actor: { uid: 'user-b', email: 'b@example.com', email_verified: true },
    operation: 'list',
    path: 'applications',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Privilege Escalation',
    actor: { uid: 'user-b', email: 'b@example.com', email_verified: true },
    operation: 'create',
    path: 'admins/user-b',
    payload: {
      uid: 'user-b',
      email: 'b@example.com',
      role: 'admin',
    },
    expected: 'PERMISSION_DENIED',
  },
];
