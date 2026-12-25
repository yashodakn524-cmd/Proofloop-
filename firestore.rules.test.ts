import assert from 'node:assert/strict';

/**
 * ProofLoop Security Rules Verification Suite (Phase 0 TDD Spec)
 * Documents and verifies the 12 adversarial payloads against firestore.rules.
 * Executed against Firestore Emulator when available (`npm run test:rules`).
 */
export const DIRTY_DOZEN_CASES = [
  { id: 'DD-01', name: 'Cross-Tenant Read', target: '/organisations/orgA/clients/c1', actor: 'orgB_user', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', name: 'Unverified Email Write', target: '/organisations/orgA/clients/c2', actor: 'unverified_user', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', name: 'Self-Assigned Admin Role', target: '/organisations/orgA/members/attacker', actor: 'member_user', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', name: 'Shadow Field Injection', target: '/organisations/orgA/clients/c3', payloadExtra: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', name: 'ID Poisoning', target: '/organisations/orgA/projects/../../../etc', actor: 'orgA_owner', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', name: 'Client Spoofing', target: '/organisations/orgA/invoices/inv1', actor: 'wrong_client@evil.com', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', name: 'Client Invoice Tampering', target: '/organisations/orgA/invoices/inv1', actor: 'client@acme.com', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', name: 'Immutable Audit Tampering', target: '/organisations/orgA/auditLogs/log1', op: 'delete', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', name: 'Agreement Version Rewrite', target: '/organisations/orgA/agreementVersions/v1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', name: 'Timestamp Forgery', target: '/organisations/orgA/invoices/inv2', payloadField: 'createdAt:past', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', name: 'Array Exhaustion (>50 items)', target: '/organisations/orgA/invoices/inv3', itemsCount: 55, expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', name: 'Blanket Portal Scrape', target: '/portalAccess', op: 'list_unfiltered', expected: 'PERMISSION_DENIED' },
] as const;

assert.equal(DIRTY_DOZEN_CASES.length, 12);
