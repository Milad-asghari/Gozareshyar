/**
 * Security Rules Specification Verification Matrix (Dirty Dozen)
 *
 * Run against Firebase Emulator Suite using @firebase/rules-unit-testing
 * when executing automated rules verification.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'list' | 'get' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-user report list',
    operation: 'list',
    path: '/users/userA/reports',
    authUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'User B cannot list User A reports.',
  },
  {
    id: 2,
    name: 'Identity spoofing on create',
    operation: 'create',
    path: '/users/userA/reports/rep_1',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Payload ownerId set to userB must be rejected.',
  },
  {
    id: 3,
    name: 'Unverified email write',
    operation: 'create',
    path: '/users/userA/reports/rep_2',
    authUid: 'userA',
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
    description: 'Writes require email_verified == true.',
  },
  {
    id: 4,
    name: 'Shadow field injection',
    operation: 'create',
    path: '/users/userA/reports/rep_3',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Extra field isAdmin: true rejected by hasOnly().',
  },
  {
    id: 5,
    name: 'Timestamp tampering on create',
    operation: 'create',
    path: '/users/userA/reports/rep_4',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Client-forged createdAt != request.time rejected.',
  },
  {
    id: 6,
    name: 'Immortal field mutation',
    operation: 'update',
    path: '/users/userA/reports/rep_1',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Changing ownerId, referenceCode, or createdAt rejected.',
  },
  {
    id: 7,
    name: 'Poisoned document ID',
    operation: 'create',
    path: '/users/userA/reports/bad id$1',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Non-alphanumeric/underscore/hyphen ID rejected by isValidId().',
  },
  {
    id: 8,
    name: 'Oversized title string',
    operation: 'create',
    path: '/users/userA/reports/rep_5',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'titleFa exceeding 240 characters rejected.',
  },
  {
    id: 9,
    name: 'Oversized array',
    operation: 'create',
    path: '/users/userA/reports/rep_6',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'detectedTerms exceeding 40 elements rejected.',
  },
  {
    id: 10,
    name: 'Invalid status enum',
    operation: 'update',
    path: '/users/userA/reports/rep_1',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'status outside draft|reviewed|finalized rejected.',
  },
  {
    id: 11,
    name: 'Terminal state mutation',
    operation: 'update',
    path: '/users/userA/reports/rep_finalized',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Updates to finalized reports are blocked.',
  },
  {
    id: 12,
    name: 'Unmatched collection access',
    operation: 'get',
    path: '/admin/config',
    authUid: 'userA',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
    description: 'Default-deny catch-all blocks unmatched collections.',
  },
];
