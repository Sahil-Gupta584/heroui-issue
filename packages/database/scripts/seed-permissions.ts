#!/usr/bin/env tsx

/**
 * Idempotent permission registry seeder.
 *
 * Seeds the permission_registry table with all required permissions.
 * Safe to run multiple times - uses upsert to avoid duplicates.
 *
 * Usage:
 *   bun run db:seed
 */

import 'dotenv/config'
import { prisma } from '../src/client.js'

// Permission definitions from ENG-80 Linear spec
const PERMISSIONS = [
  // Conversations group - 10 permissions
  {
    group_name: 'conversations',
    permission: 'view_own_calls',
    column_name: 'perms_conversations',
    permission_title: 'View Own Calls',
    permission_description: 'Access and review call recordings and transcripts assigned to themselves.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'view_own_emails',
    column_name: 'perms_conversations',
    permission_title: 'View Own Emails',
    permission_description: 'Access and review email conversations assigned to themselves.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'view_all_calls',
    column_name: 'perms_conversations',
    permission_title: 'View All Calls',
    permission_description: 'Access and review call recordings and transcripts across all users in the organisation.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'view_all_emails',
    column_name: 'perms_conversations',
    permission_title: 'View All Emails',
    permission_description: 'Access and review email conversations across all users in the organisation.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'upload_own_calls',
    column_name: 'perms_conversations',
    permission_title: 'Upload Own Calls',
    permission_description: 'Upload and submit call recordings attributed to themselves.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'upload_own_emails',
    column_name: 'perms_conversations',
    permission_title: 'Upload Own Emails',
    permission_description: 'Upload and submit email conversations attributed to themselves.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'upload_all_calls',
    column_name: 'perms_conversations',
    permission_title: 'Upload Calls for Anyone',
    permission_description: 'Upload and submit call recordings on behalf of any user in the organisation.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'upload_all_emails',
    column_name: 'perms_conversations',
    permission_title: 'Upload Emails for Anyone',
    permission_description: 'Upload and submit email conversations on behalf of any user in the organisation.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'view_remarks',
    column_name: 'perms_conversations',
    permission_title: 'View Remarks',
    permission_description: 'Read remarks and annotations left on conversations by any user.',
    visible: true,
  },
  {
    group_name: 'conversations',
    permission: 'add_remarks',
    column_name: 'perms_conversations',
    permission_title: 'Add Remarks',
    permission_description: 'Create remarks and annotations on conversations, and edit or delete their own remarks.',
    visible: true,
  },

  // Documents group - 2 permissions
  {
    group_name: 'documents',
    permission: 'view_documents',
    column_name: 'perms_documents',
    permission_title: 'View Documents',
    permission_description: 'Browse and read documents that have been added to the organisation.',
    visible: true,
  },
  {
    group_name: 'documents',
    permission: 'manage_documents',
    column_name: 'perms_documents',
    permission_title: 'Manage Documents',
    permission_description: 'Upload new documents, update tags and metadata, and delete existing documents.',
    visible: true,
  },

  // Organisation group - 8 permissions
  {
    group_name: 'organisation',
    permission: 'view_audit_log',
    column_name: 'perms_organisation',
    permission_title: 'View Audit Log',
    permission_description: "View the organisation's full activity audit log and export it as a report.",
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'manage_settings',
    column_name: 'perms_organisation',
    permission_title: 'Manage Settings',
    permission_description: 'Update organisation name, preferences, and other account-level settings.',
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'manage_users',
    column_name: 'perms_organisation',
    permission_title: 'Manage Users',
    permission_description: 'Invite, create, edit, and remove users within the organisation.',
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'request_data_export',
    column_name: 'perms_organisation',
    permission_title: 'Request Data Export',
    permission_description: "Initiate a full export of the organisation's data.",
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'request_data_deletion',
    column_name: 'perms_organisation',
    permission_title: 'Request Data Deletion',
    permission_description: 'Submit a request to permanently delete the organisation and all associated data.',
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'manage_roles',
    column_name: 'perms_organisation',
    permission_title: 'Manage Roles',
    permission_description: 'Create, edit and delete roles in the organisation.',
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'assign_roles',
    column_name: 'perms_organisation',
    permission_title: 'Assign Roles',
    permission_description: 'Assign and un-assign roles from users in the organisation.',
    visible: true,
  },
  {
    group_name: 'organisation',
    permission: 'manage_teams',
    column_name: 'perms_organisation',
    permission_title: 'Manage Teams',
    permission_description: 'Create, edit and delete teams. Add and remove users from teams.',
    visible: true,
  },

  // Rubrics group - 2 permissions
  {
    group_name: 'rubrics',
    permission: 'view_rubrics',
    column_name: 'perms_rubrics',
    permission_title: 'View Rubrics',
    permission_description: 'Browse and read scoring rubrics available in the organisation.',
    visible: true,
  },
  {
    group_name: 'rubrics',
    permission: 'manage_rubrics',
    column_name: 'perms_rubrics',
    permission_title: 'Manage Rubrics',
    permission_description: 'Create new rubrics, edit existing ones, and delete rubrics from the organisation.',
    visible: true,
  },
]

async function seedPermissions() {
  console.log('🌱 Seeding permission_registry...')

  // Group permissions by column_name to assign bit_index sequentially
  const groupedPerms: Record<string, typeof PERMISSIONS> = {}

  for (const perm of PERMISSIONS) {
    if (!groupedPerms[perm.column_name]) {
      groupedPerms[perm.column_name] = []
    }
    groupedPerms[perm.column_name].push(perm)
  }

  let insertedCount = 0
  let updatedCount = 0
  let skippedCount = 0

  // Process each permission group
  for (const [columnName, perms] of Object.entries(groupedPerms)) {
    console.log(`\n📋 Processing group: ${columnName}`)

    // Get existing permissions for this column to determine next bit_index
    const existing = await prisma.permission_registry.findMany({
      where: { column_name: columnName },
      orderBy: { bit_index: 'asc' },
    })

    const existingMap = new Map(
      existing.map(e => [e.permission, e])
    )

    for (let i = 0; i < perms.length; i++) {
      const perm = perms[i]
      const existingPerm = existingMap.get(perm.permission)

      if (existingPerm) {
        // Permission exists - check if we need to update it
        const needsUpdate =
          existingPerm.permission_title !== perm.permission_title ||
          existingPerm.permission_description !== perm.permission_description ||
          existingPerm.visible !== perm.visible

        if (needsUpdate) {
          await prisma.permission_registry.update({
            where: {
              group_name_permission: {
                group_name: perm.group_name,
                permission: perm.permission,
              },
            },
            data: {
              permission_title: perm.permission_title,
              permission_description: perm.permission_description,
              visible: perm.visible,
            },
          })
          console.log(`  ✏️  Updated: ${perm.permission} (bit ${existingPerm.bit_index})`)
          updatedCount++
        } else {
          console.log(`  ✓  Exists: ${perm.permission} (bit ${existingPerm.bit_index})`)
          skippedCount++
        }
      } else {
        // New permission - find next available bit_index
        const usedBits = new Set(existing.map(e => e.bit_index))
        let nextBit = 0
        while (usedBits.has(nextBit)) {
          nextBit++
        }

        if (nextBit > 63) {
          throw new Error(
            `Permission group "${perm.group_name}" has reached the 64-bit limit. Add a new permission group instead.`
          )
        }

        await prisma.permission_registry.create({
          data: {
            ...perm,
            bit_index: nextBit,
          },
        })

        console.log(`  ✅ Created: ${perm.permission} (bit ${nextBit})`)
        insertedCount++

        // Add to existing array for next iteration
        existing.push({ ...perm, bit_index: nextBit, created_at: new Date() } as any)
      }
    }
  }

  console.log('\n' + '='.repeat(60))
  console.log('✨ Permission seeding complete!')
  console.log(`   Created: ${insertedCount}`)
  console.log(`   Updated: ${updatedCount}`)
  console.log(`   Skipped: ${skippedCount}`)
  console.log(`   Total:   ${insertedCount + updatedCount + skippedCount}`)
  console.log('='.repeat(60) + '\n')
}

async function main() {
  try {
    await seedPermissions()
  } catch (error) {
    console.error('❌ Error seeding permissions:', error)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()
