# ProofLoop Security Specification

## 1. Data Invariants
1. A user profile (`/users/{uid}`) may only be read or written by the authenticated verified user matching `{uid}`.
2. Every organisation subcollection document (`/organisations/{orgId}/...`) requires either active organisation membership (`/organisations/{orgId}/members/{request.auth.uid}`) OR verified client email ownership (`resource.data.clientEmail == request.auth.token.email`) for client-visible portal entities.
3. Clients can never create, edit, or delete invoices, payments, clients, projects, or other clients' records; they may only record bounded status/review fields on their own authorised agreements, scope changes, and deliverables, and append approval records tied to their verified email and UID.
4. `agreementVersions`, `approvals`, and `auditLogs` are append-only: client updates and deletes are strictly forbidden.
5. `createdAt` must equal `request.time` on creation and remain immutable on update. `orgId` and `ownerId` remain immutable after creation.
6. All monetary figures are stored as bounded integers (minor currency units), preventing floating-point manipulation.
7. All document IDs match `^[a-zA-Z0-9_-]+$` (<= 128 chars) and all strings/arrays enforce strict upper bounds.

## 2. Adversarial "Dirty Dozen" Payloads
1. **Cross-Tenant Read**: User B queries `/organisations/orgA/clients` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: User with `email_verified: false` tries to create `/organisations/orgA/clients/c1` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role**: User tries creating `/organisations/orgA/members/userB` with `role: 'owner'` while not an owner -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create client with extra `"isAdmin": true` key -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Create project with 500-char ID or `../evil` -> `PERMISSION_DENIED`.
6. **Client Spoofing**: External user `other@evil.com` reads `/organisations/orgA/invoices/inv1` belonging to `client@acme.com` -> `PERMISSION_DENIED`.
7. **Client Invoice Tampering**: Authorised client attempts to update `totalCents: 0` on `/organisations/orgA/invoices/inv1` -> `PERMISSION_DENIED`.
8. **Immutable Audit Tampering**: Member tries to `update` or `delete` `/organisations/orgA/auditLogs/log1` -> `PERMISSION_DENIED`.
9. **Agreement Version Rewrite**: Member tries to `update` `/organisations/orgA/agreementVersions/v1` -> `PERMISSION_DENIED`.
10. **Timestamp Forgery**: Create invoice with client-forged past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Array Exhaustion**: Create invoice with > 50 line items -> `PERMISSION_DENIED`.
12. **Blanket Portal Scrape**: User queries `/portalAccess` without email match -> `PERMISSION_DENIED`.
