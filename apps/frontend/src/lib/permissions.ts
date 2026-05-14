/**
 * Grouped Bitmask Permission System.
 *
 * Each permission group maps to a BIGINT column on tenant_role (e.g. perms_conversations).
 * Each permission within a group occupies a unique bit position (0–62).
 * The permission_registry table is the single source of truth for what each bit means.
 *
 * Runtime check: role[column] & mask !== 0n  — O(1), no joins.
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PermissionRegistryRow {
  group_name: string
  permission: string
  column_name: string
  bit_index: number
  permission_title: string
  permission_description: string
  deprecated: boolean
}

export interface PermissionRef {
  column: string
  mask: bigint
  name: string
}

export interface RolePermissions {
  perms_conversations: bigint
  perms_organisation: bigint
  perms_documents: bigint
  perms_rubrics: bigint
}

// ─── Permission Group Columns ────────────────────────────────────────────────

export const PERM_COLUMNS = {
  conversations: 'perms_conversations',
  organisation: 'perms_organisation',
  documents: 'perms_documents',
  rubrics: 'perms_rubrics',
} as const

export type PermColumn = (typeof PERM_COLUMNS)[keyof typeof PERM_COLUMNS]

export const ALL_PERM_COLUMNS: PermColumn[] = Object.values(PERM_COLUMNS)

// ─── Permission Constants ────────────────────────────────────────────────────

export const P = {
  // Conversations (10 permissions, bits 0-9)
  CONVERSATIONS_VIEW_OWN_CALLS:     { column: PERM_COLUMNS.conversations, mask: 1n << 0n, name: 'view_own_calls' },
  CONVERSATIONS_VIEW_OWN_EMAILS:    { column: PERM_COLUMNS.conversations, mask: 1n << 1n, name: 'view_own_emails' },
  CONVERSATIONS_VIEW_ALL_CALLS:     { column: PERM_COLUMNS.conversations, mask: 1n << 2n, name: 'view_all_calls' },
  CONVERSATIONS_VIEW_ALL_EMAILS:    { column: PERM_COLUMNS.conversations, mask: 1n << 3n, name: 'view_all_emails' },
  CONVERSATIONS_UPLOAD_OWN_CALLS:   { column: PERM_COLUMNS.conversations, mask: 1n << 4n, name: 'upload_own_calls' },
  CONVERSATIONS_UPLOAD_OWN_EMAILS:  { column: PERM_COLUMNS.conversations, mask: 1n << 5n, name: 'upload_own_emails' },
  CONVERSATIONS_UPLOAD_ALL_CALLS:   { column: PERM_COLUMNS.conversations, mask: 1n << 6n, name: 'upload_all_calls' },
  CONVERSATIONS_UPLOAD_ALL_EMAILS:  { column: PERM_COLUMNS.conversations, mask: 1n << 7n, name: 'upload_all_emails' },
  CONVERSATIONS_VIEW_REMARKS:       { column: PERM_COLUMNS.conversations, mask: 1n << 8n, name: 'view_remarks' },
  CONVERSATIONS_ADD_REMARKS:        { column: PERM_COLUMNS.conversations, mask: 1n << 9n, name: 'add_remarks' },

  // Documents (2 permissions, bits 0-1)
  DOCUMENTS_VIEW:    { column: PERM_COLUMNS.documents, mask: 1n << 0n, name: 'view_documents' },
  DOCUMENTS_MANAGE:  { column: PERM_COLUMNS.documents, mask: 1n << 1n, name: 'manage_documents' },

  // Organisation (8 permissions, bits 0-4, 7-9)
  ORGANISATION_VIEW_AUDIT_LOG:     { column: PERM_COLUMNS.organisation, mask: 1n << 0n, name: 'view_audit_log' },
  ORGANISATION_MANAGE_SETTINGS:    { column: PERM_COLUMNS.organisation, mask: 1n << 1n, name: 'manage_settings' },
  ORGANISATION_MANAGE_USERS:       { column: PERM_COLUMNS.organisation, mask: 1n << 2n, name: 'manage_users' },
  ORGANISATION_REQUEST_EXPORT:     { column: PERM_COLUMNS.organisation, mask: 1n << 3n, name: 'request_data_export' },
  ORGANISATION_REQUEST_DELETION:   { column: PERM_COLUMNS.organisation, mask: 1n << 4n, name: 'request_data_deletion' },
  ROLES_MANAGE:                    { column: PERM_COLUMNS.organisation, mask: 1n << 7n, name: 'manage_roles' },
  ROLES_ASSIGN:                    { column: PERM_COLUMNS.organisation, mask: 1n << 8n, name: 'assign_roles' },
  TEAMS_MANAGE:                    { column: PERM_COLUMNS.organisation, mask: 1n << 9n, name: 'manage_teams' },

  // Rubrics (2 permissions, bits 0-1)
  RUBRICS_VIEW:    { column: PERM_COLUMNS.rubrics, mask: 1n << 0n, name: 'view_rubrics' },
  RUBRICS_MANAGE:  { column: PERM_COLUMNS.rubrics, mask: 1n << 1n, name: 'manage_rubrics' },
} as const

// ─── Runtime Check Functions ─────────────────────────────────────────────────

export function hasPermission(role: RolePermissions, perm: PermissionRef): boolean {
  const roleValue = role[perm.column as keyof RolePermissions]
  if (roleValue === undefined) return false
  return (BigInt(roleValue) & perm.mask) !== 0n
}

export function hasAllPermissions(role: RolePermissions, perms: PermissionRef[]): boolean {
  return perms.every((p) => hasPermission(role, p))
}

export function hasAnyPermission(role: RolePermissions, perms: PermissionRef[]): boolean {
  return perms.some((p) => hasPermission(role, p))
}

// ─── Bitmask Manipulation ────────────────────────────────────────────────────

export function grantPermission(currentBits: bigint, mask: bigint): bigint {
  return currentBits | mask
}

export function revokePermission(currentBits: bigint, mask: bigint): bigint {
  return currentBits & ~mask
}

export function countPermissions(bits: bigint): number {
  let count = 0
  let b = bits
  while (b > 0n) {
    count += Number(b & 1n)
    b >>= 1n
  }
  return count
}

export function countAllPermissions(role: RolePermissions): number {
  return ALL_PERM_COLUMNS.reduce(
    (sum, col) => sum + countPermissions(BigInt(role[col as keyof RolePermissions] ?? 0n)),
    0,
  )
}

// ─── System Role Defaults ────────────────────────────────────────────────────

export const SYSTEM_ROLES: Record<string, RolePermissions> = {
  admin: {
    perms_conversations: (1n << 0n) | (1n << 1n) | (1n << 2n) | (1n << 3n) | (1n << 4n) | (1n << 5n) | (1n << 6n) | (1n << 7n) | (1n << 8n) | (1n << 9n),  // all 10 conversation bits (0-9)
    perms_organisation:  (1n << 0n) | (1n << 1n) | (1n << 2n) | (1n << 3n) | (1n << 4n) | (1n << 7n) | (1n << 8n) | (1n << 9n),  // all 8 org bits (0-4, 7-9: includes manage_roles, assign_roles, manage_teams)
    perms_documents:     (1n << 0n) | (1n << 1n),  // all 2 document bits
    perms_rubrics:       (1n << 0n) | (1n << 1n),  // all 2 rubric bits
  },
  agent: {
    perms_conversations: (1n << 0n) | (1n << 1n) | (1n << 4n) | (1n << 5n),  // view own + upload own
    perms_organisation:  0n,
    perms_documents:     0n,
    perms_rubrics:       0n,
  },
}

// ─── Role Name Validation ────────────────────────────────────────────────────

export const ROLE_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/

export function isValidRoleName(name: string): boolean {
  return ROLE_NAME_REGEX.test(name) && name.length >= 1 && name.length <= 50
}

// ─── Permission Registry Seed Data ──────────────────────────────────────────
// NOTE: This is DEPRECATED. The database permission_registry table is now the source of truth.
// This array is kept for reference only.

export const PERMISSION_SEED: Omit<PermissionRegistryRow, 'createdAt'>[] = [
  // Conversations (10 permissions)
  {
    group_name: 'conversations',
    permission: 'view_own_calls',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 0,
    permission_title: 'View Own Calls',
    permission_description: 'Access and review call recordings and transcripts assigned to themselves.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'view_own_emails',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 1,
    permission_title: 'View Own Emails',
    permission_description: 'Access and review email conversations assigned to themselves.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'view_all_calls',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 2,
    permission_title: 'View All Calls',
    permission_description: 'Access and review call recordings and transcripts across all users in the organisation.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'view_all_emails',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 3,
    permission_title: 'View All Emails',
    permission_description: 'Access and review email conversations across all users in the organisation.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'upload_own_calls',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 4,
    permission_title: 'Upload Own Calls',
    permission_description: 'Upload and submit call recordings attributed to themselves.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'upload_own_emails',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 5,
    permission_title: 'Upload Own Emails',
    permission_description: 'Upload and submit email conversations attributed to themselves.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'upload_all_calls',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 6,
    permission_title: 'Upload Calls for Anyone',
    permission_description: 'Upload and submit call recordings on behalf of any user in the organisation.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'upload_all_emails',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 7,
    permission_title: 'Upload Emails for Anyone',
    permission_description: 'Upload and submit email conversations on behalf of any user in the organisation.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'view_remarks',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 8,
    permission_title: 'View Remarks',
    permission_description: 'Read remarks and annotations left on conversations by any user.',
    deprecated: false,
  },
  {
    group_name: 'conversations',
    permission: 'add_remarks',
    column_name: PERM_COLUMNS.conversations,
    bit_index: 9,
    permission_title: 'Add Remarks',
    permission_description: 'Create remarks and annotations on conversations, and edit or delete their own remarks.',
    deprecated: false,
  },
  // Documents (2 permissions)
  {
    group_name: 'documents',
    permission: 'view_documents',
    column_name: PERM_COLUMNS.documents,
    bit_index: 0,
    permission_title: 'View Documents',
    permission_description: 'Browse and read documents that have been added to the organisation.',
    deprecated: false,
  },
  {
    group_name: 'documents',
    permission: 'manage_documents',
    column_name: PERM_COLUMNS.documents,
    bit_index: 1,
    permission_title: 'Manage Documents',
    permission_description: 'Upload new documents, update tags and metadata, and delete existing documents.',
    deprecated: false,
  },
  // Organisation (6 permissions)
  {
    group_name: 'organisation',
    permission: 'view_audit_log',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 0,
    permission_title: 'View Audit Log',
    permission_description: 'View the organisation\'s full activity audit log and export it as a report.',
    deprecated: false,
  },
  {
    group_name: 'organisation',
    permission: 'manage_settings',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 1,
    permission_title: 'Manage Settings',
    permission_description: 'Update organisation name, preferences, and other account-level settings.',
    deprecated: false,
  },
  {
    group_name: 'organisation',
    permission: 'manage_users',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 2,
    permission_title: 'Manage Users',
    permission_description: 'Invite, create, edit, and remove users within the organisation.',
    deprecated: false,
  },
  {
    group_name: 'organisation',
    permission: 'request_data_export',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 3,
    permission_title: 'Request Data Export',
    permission_description: 'Initiate a full export of the organisation\'s data.',
    deprecated: false,
  },
  {
    group_name: 'organisation',
    permission: 'request_data_deletion',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 4,
    permission_title: 'Request Data Deletion',
    permission_description: 'Submit a request to permanently delete the organisation and all associated data.',
    deprecated: false,
  },
  {
    group_name: 'organisation',
    permission: 'roles_manage',
    column_name: PERM_COLUMNS.organisation,
    bit_index: 6,
    permission_title: 'Manage Roles',
    permission_description: 'Allows creating, editing, deleting roles, and assigning roles to users.',
    deprecated: false,
  },
  // Rubrics (2 permissions)
  {
    group_name: 'rubrics',
    permission: 'view_rubrics',
    column_name: PERM_COLUMNS.rubrics,
    bit_index: 0,
    permission_title: 'View Rubrics',
    permission_description: 'Browse and read scoring rubrics available in the organisation.',
    deprecated: false,
  },
  {
    group_name: 'rubrics',
    permission: 'manage_rubrics',
    column_name: PERM_COLUMNS.rubrics,
    bit_index: 1,
    permission_title: 'Manage Rubrics',
    permission_description: 'Create new rubrics, edit existing ones, and delete rubrics from the organisation.',
    deprecated: false,
  },
]
