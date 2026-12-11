# Security Specification — Sainex LED TV Firestore Rules

## 1. Data Invariants
1. **Identity & Email Verification**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
2. **Ownership Integrity**:
   - `users/{userId}` can only be created/updated by `userId` (`uid == request.auth.uid`) or an admin (`isAdmin()`).
   - `users/{userId}/private/info` requires parent `users/{userId}` to exist (or be created atomically in the same batch via `getAfter`) and belongs strictly to `userId`.
   - `applications/{applicationId}` cannot exist without `ownerId == request.auth.uid` on user creation, and `ownerId` is immutable after creation.
   - `enquiries/{enquiryId}` cannot exist without `ownerId == request.auth.uid` on creation, and `ownerId` is immutable after creation.
3. **Strict Field & Volume Bounds**:
   - Every string field has an explicit `.size()` bound; every ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars); arrays (`documentNames`) are bounded to `<= 5` items and first-element type/length checked.
   - Strict key allowlists (`hasAll` + `hasOnly`) prevent shadow/ghost fields on `create`, and `affectedKeys().hasOnly(...)` restricts every `update` action.
4. **System/Admin Fields & Terminal State Locking**:
   - Non-admin users MUST create `applications` with `status == 'Submitted'` and cannot self-approve (`Verified`/`Approved`/`Rejected`).
   - Once an application reaches a terminal status (`Approved` or `Rejected`), non-admin updates are blocked.
   - Non-admin users cannot escalate loyalty `tier` or `totalPoints` arbitrarily on `users/{userId}`, nor write to `admins/{adminId}`.
5. **PII Isolation & Query Enforcement**:
   - No blanket `allow read: if isSignedIn();` rules exist.
   - `allow list` on `applications` and `enquiries` enforces `existing().ownerId == request.auth.uid || isAdmin()`.
   - Admin access requires `email_verified == true` AND either the bootstrapped owner email (`lakshyagamer6067@gmail.com`) or a document in `/admins/$(request.auth.uid)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/applications/APP123` with `request.auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Call as `lakshyagamer6067@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A creates `/applications/APP123` with `ownerId: "user_B"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Create `/applications/APP123` including extra field `isApprovedOverride: true` -> `PERMISSION_DENIED`.
5. **Self-Approval Status Bypass**: Non-admin creates `/applications/APP123` with `status: "Approved"` -> `PERMISSION_DENIED`.
6. **Non-Admin Status Mutation**: Owner updates `/applications/APP123` changing `status` from `"Submitted"` to `"Approved"` -> `PERMISSION_DENIED`.
7. **Terminal State Violation**: Owner updates `/applications/APP123` (`documentNames`) when `status == "Approved"` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Read/write `/applications/bad.id..1500chars` -> `PERMISSION_DENIED`.
9. **Array Exhaustion / Non-String Injection**: Create `/applications/APP123` with `documentNames: [12345]` or 10 items -> `PERMISSION_DENIED`.
10. **Cross-User PII Read**: User B reads `/users/user_A/private/info` -> `PERMISSION_DENIED`.
11. **Unscoped List Scraping**: User B runs `list` on `/applications` without `where('ownerId', '==', userB)` -> `PERMISSION_DENIED`.
12. **Self-Admin Escalation**: Non-admin writes `/admins/user_B` -> `PERMISSION_DENIED`.
