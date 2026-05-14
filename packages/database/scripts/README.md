# Database Seeding Scripts

## Permission Registry Seeder

### Overview

The `seed-permissions.ts` script seeds the `permission_registry` table with all required permissions for the role-based access control system.

**Key Features:**
- ✅ **Idempotent**: Safe to run multiple times without creating duplicates
- ✅ **Smart Updates**: Updates permission titles/descriptions if they change
- ✅ **Auto bit_index**: Automatically assigns sequential bit indices per permission group
- ✅ **Validation**: Prevents exceeding the 64-bit limit per permission group

### Usage

From the **root** of the monorepo:

```bash
bun run db:seed
```

Or from the **database package**:

```bash
cd packages/database
bun run db:seed
```

### When to Run

1. **Initial Setup**: After running migrations to populate the permission_registry table
2. **Adding New Permissions**: Update `PERMISSIONS` array in `seed-permissions.ts`, then run the script
3. **Updating Permission Metadata**: Change titles/descriptions in the script, then re-run

### How It Works

The script:
1. Groups permissions by `column_name` (perms_conversations, perms_organisation, etc.)
2. For each permission:
   - **Exists?** → Updates title/description if changed, otherwise skips
   - **New?** → Assigns next available bit_index and inserts
3. Reports: Created / Updated / Skipped counts

### Adding New Permissions

Edit `packages/database/scripts/seed-permissions.ts`:

```typescript
const PERMISSIONS = [
  // ... existing permissions
  {
    group_name: 'organisation',
    permission: 'new_permission_name',
    column_name: 'perms_organisation',
    permission_title: 'New Permission Title',
    permission_description: 'What this permission allows users to do.',
    visible: true,
  },
]
```

Then run:
```bash
bun run db:seed
```

### Output Example

```
🌱 Seeding permission_registry...

📋 Processing group: perms_conversations
  ✓  Exists: view_own_calls (bit 0)
  ✓  Exists: view_own_emails (bit 1)
  ✅ Created: view_all_calls (bit 2)
  ✏️  Updated: upload_own_calls (bit 4)

============================================================
✨ Permission seeding complete!
   Created: 5
   Updated: 2
   Skipped: 12
   Total:   19
============================================================
```

### Important Notes

- **Bit Index**: Auto-assigned sequentially (0-63) per permission group
- **Primary Key**: `(group_name, permission)` - ensures no duplicates
- **Immutable**: Once assigned, bit indices should not change (code relies on them)
- **Limit**: Each permission group (column) supports max 64 permissions

### Permission Structure

Each permission has:
- `group_name`: Logical grouping (e.g., "conversations", "organisation")
- `permission`: Unique machine name (e.g., "view_own_calls")
- `column_name`: Database column name (e.g., "perms_conversations")
- `bit_index`: Bit position (0-63) - auto-assigned
- `permission_title`: Human-readable label for UI
- `permission_description`: Tooltip/help text shown in role editor
- `visible`: Whether to show in role management UI

### Current Permission Groups

| Group | Column | Permissions | Description |
|-------|--------|-------------|-------------|
| conversations | perms_conversations | 10 | Call/email viewing, uploading, remarks |
| documents | perms_documents | 2 | Document viewing and management |
| organisation | perms_organisation | 7 | Settings, users, audit logs, roles, data requests |
| rubrics | perms_rubrics | 2 | Scoring rubric viewing and management |
