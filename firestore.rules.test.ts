/**
 * Phase 0 Payload-First Security Test Specification for obeeMotion Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads must resolve to PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated project create',
    operation: 'create',
    path: '/projects/proj-1',
    auth: null,
    payload: { id: 'proj-1', ownerId: 'anon', title: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof on create',
    operation: 'create',
    path: '/projects/proj-1',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: false },
    payload: { id: 'proj-1', ownerId: 'user-a', title: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing ownerId on create',
    operation: 'create',
    path: '/projects/proj-1',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { id: 'proj-1', ownerId: 'user-b', title: 'Hijack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-user project get',
    operation: 'get',
    path: '/projects/proj-owned-by-b',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unfiltered project list scraping',
    operation: 'list',
    path: '/projects',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'PII blanket read on another user profile',
    operation: 'get',
    path: '/users/user-b',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow ghost field injection (isAdmin)',
    operation: 'update',
    path: '/projects/proj-a',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { title: 'Updated', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Owner hijack via update',
    operation: 'update',
    path: '/projects/proj-a',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client timestamp forgery',
    operation: 'create',
    path: '/projects/proj-a2',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { id: 'proj-a2', ownerId: 'user-a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID poisoning with invalid characters',
    operation: 'create',
    path: '/projects/bad$id!poison',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { id: 'bad$id!poison', ownerId: 'user-a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning oversized title and invalid aspectRatio',
    operation: 'update',
    path: '/projects/proj-a',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { title: 'X'.repeat(500), aspectRatio: '99:99' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Stale optimistic concurrency version overwrite',
    operation: 'update',
    path: '/projects/proj-a',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { version: 1, title: 'Overwrite' },
    expected: 'PERMISSION_DENIED',
  },
];
