# Security Specification — GozareshYar (گزارش‌یار)

## 1. Data Invariants

1. **Strict Ownership**: Every document in `/users/{userId}/reports/{reportId}` and `/users/{userId}/templates/{templateId}` belongs exclusively to `userId`. No user can read, list, create, update, or delete another user's records.
2. **Verified Identity for Writes**: All write operations require `request.auth != null && request.auth.token.email_verified == true` and `request.auth.uid == userId`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `referenceCode`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **No Shadow Fields**: Both create and update strictly allowlist known fields (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).
5. **Bounded Types & Sizes**: Every string enforces a `.size()` upper bound matching `firebase-blueprint.json`. Every array enforces a `.size()` upper bound and validates its first element type when non-empty.
6. **Path ID Poisoning Guard**: All single-document operations (`get`, `create`, `update`, `delete`) validate path variables via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).
7. **Status Transition Integrity**: Report status is restricted to `['draft', 'reviewed', 'finalized']`. Once a report is `finalized`, content mutations are locked unless the user explicitly archives/deletes it (no silent rewrites of finalized records).
8. **No PII Leakage**: Reports and templates do not store email addresses, phone numbers, or addresses.
9. **Default Deny**: Root catch-all denies all unmatched paths.

## 2. The "Dirty Dozen" Payloads

1. **Cross-User Read/List**: User B attempts `list` or `get` on `/users/userA/reports`. -> `PERMISSION_DENIED`
2. **Identity Spoofing on Create**: User A creates `/users/userA/reports/r1` with `ownerId: "userB"`. -> `PERMISSION_DENIED`
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creates a report. -> `PERMISSION_DENIED`
4. **Shadow Field Injection**: Create payload includes `"isAdmin": true` or `"ghostField": 123`. -> `PERMISSION_DENIED`
5. **Timestamp Tampering on Create**: Create payload passes client-forged `createdAt` instead of server `request.time`. -> `PERMISSION_DENIED`
6. **Immortal Field Mutation**: Update attempts to change `ownerId`, `referenceCode`, or `createdAt`. -> `PERMISSION_DENIED`
7. **Poisoned Document ID**: Create uses document ID `"../admin$bad id"` or > 128 chars. -> `PERMISSION_DENIED`
8. **Oversized String ("Denial of Wallet")**: Create passes `titleFa` with 500 characters (limit 240) or `transcript` > 40,000 chars. -> `PERMISSION_DENIED`
9. **Oversized Array**: Create passes `detectedTerms` with 100 items (limit 40) or `sectionsFa` with 50 items (limit 20). -> `PERMISSION_DENIED`
10. **Invalid Enum / Value Poisoning**: Update sets `status: "hacked"` or `status: 42`. -> `PERMISSION_DENIED`
11. **Terminal State Mutation**: Update modifies `sectionsFa` or `titleFa` on an already `finalized` report. -> `PERMISSION_DENIED`
12. **Unmatched Collection Access**: Any read/write to `/admin/config` or `/reports/global`. -> `PERMISSION_DENIED`
