import { createFileRoute } from '@tanstack/react-router'
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  Input,
  Select,
  SelectItem,
} from '@heroui/react'
import { ChevronLeft, ChevronRight, Loader2, Download } from 'lucide-react'
import { Card } from '@/components/Card'
import { Chip } from '@/components/Chip'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { orpc } from '@/orpc/client'

export const Route = createFileRoute('/_protected/dashboard/audit-logs')({
  head: () => ({
    meta: [{ title: 'Audit Logs | Vera Intelligence' }],
  }),
  component: AuditLogsPage,
})

const ACTION_TYPES = [
  'user_created', 'user_updated', 'user_deleted', 'user_role_changed',
  'call_uploaded', 'call_deleted',
  'rule_created', 'rule_updated', 'rule_toggled', 'rule_deleted',
  'knowledge_file_uploaded', 'knowledge_file_deleted', 'knowledge_file_moved',
  'settings_updated',
  'credits_consumed', 'credits_refunded', 'credits_added', 'credits_adjusted',
  'audit_log_exported',
]

interface AuditLog {
  id: number
  actor_id: string
  actor_name: string | null
  actor_role: string
  action: string
  target_type: string
  target_id: string | null
  details: Record<string, unknown> | null
  created_at: string | Date
}

function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function formatDetails(action: string, d: Record<string, unknown> | null): string | null {
  if (!d) return null
  const s = (k: string) => d[k] != null ? String(d[k]) : null

  switch (action) {
    case 'user_role_changed':
      return s('new_role') ? `Role changed to ${s('new_role')}` : null
    case 'rule_created':
      return s('key') ? `Key: ${s('key')}` : null
    case 'rule_updated':
    case 'rule_toggled': {
      const after = d.after as Record<string, unknown> | undefined
      if (!after) return null
      if ('active' in after) return after.active ? 'Resumed' : 'Paused'
      return Object.entries(after).map(([k, v]) => `${k}: ${v}`).join(', ')
    }
    case 'rule_deleted':
      return s('key') ? `Key: ${s('key')}` : null
    case 'call_uploaded':
      return [s('source') && `Source: ${s('source')}`, s('duration') && `${s('duration')}s`].filter(Boolean).join(', ') || null
    case 'knowledge_file_uploaded':
      return [s('category'), s('size') && `${(Number(s('size')) / 1024).toFixed(0)} KB`].filter(Boolean).join(', ') || null
    case 'knowledge_file_deleted':
      return null
    case 'knowledge_file_moved':
      return s('category') ? `Moved to ${s('category')}` : null
    case 'settings_updated':
      return s('preference') ? `${s('preference')} = ${s('value')}` : null
    case 'credits_adjusted':
    case 'credits_added':
    case 'credits_consumed':
    case 'credits_refunded': {
      const parts: string[] = []
      if (s('amount')) parts.push(`${s('amount')} credits`)
      if (s('type')) parts.push(`(${s('type')})`)
      if (s('reason')) parts.push(`— ${s('reason')}`)
      if (s('by')) parts.push(`by ${s('by')}`)
      return parts.join(' ') || null
    }
    default: {
      const filtered = Object.entries(d).filter(([k]) => k !== 'target_name' && k !== 'actor_name')
      if (filtered.length === 0) return null
      return filtered.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ')
    }
  }
}

function actionColor(action: string): 'success' | 'danger' | 'warning' | 'primary' | 'default' {
  if (action.endsWith('_created') || action.endsWith('_uploaded') || action.endsWith('_enabled')) return 'success'
  if (action.endsWith('_deleted') || action.endsWith('_disabled')) return 'danger'
  if (action.endsWith('_updated') || action.endsWith('_toggled') || action.endsWith('_moved') || action.endsWith('_changed')) return 'warning'
  return 'primary'
}

function AuditLogsPage() {
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ action: '', startDate: '', endDate: '' })
  const limit = 50

  const { data, isLoading } = useQuery(
    orpc.auditLogs.list.queryOptions({
      input: {
        page,
        limit,
        ...(filters.action && { action: filters.action }),
        ...(filters.startDate && { startDate: filters.startDate }),
        ...(filters.endDate && { endDate: filters.endDate }),
      },
    })
  )

  const logs = (data?.logs ?? []) as AuditLog[]
  const total = data?.total ?? 0
  const totalPages = data?.totalPages ?? 0

  const handleFilter = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const exportCSV = () => {
    const escape = (v: unknown) => {
      const s = String(v ?? '')
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
    }
    const csv = [
      ['ID', 'Action', 'Target', 'Details', 'Actor', 'Role', 'Timestamp'].join(','),
      ...logs.map(l => [
        escape(l.id), escape(l.action), escape((l.target_type)),
        escape(formatDetails(l.action, l.details) || ''),
        escape(l.actor_name || l.actor_id), escape(l.actor_role),
        escape(l.created_at),
      ].join(',')),
    ].join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-5 flex justify-between items-start">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Audit Logs</h1>
            <p className="text-[13px] text-gray-400 mt-0.5">Immutable record of all actions in your organisation</p>
          </div>
          <Button size="sm" color="primary" startContent={<Download size={16} />} onPress={exportCSV}>
            Export CSV
          </Button>
        </div>

        <Card className="mb-5 p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <Select
              size="sm"
              placeholder="All Actions"
              className="w-52"
              selectedKeys={filters.action ? [filters.action] : []}
              onSelectionChange={(keys) => handleFilter('action', Array.from(keys)[0] as string || '')}
            >
              {ACTION_TYPES.map(act => (
                <SelectItem key={act}>{act.replace(/_/g, ' ')}</SelectItem>
              ))}
            </Select>
            <Input
              type="date"
              size="sm"
              className="w-36"
              value={filters.startDate}
              onChange={(e) => handleFilter('startDate', e.target.value)}
            />
            <Input
              type="date"
              size="sm"
              className="w-36"
              value={filters.endDate}
              onChange={(e) => handleFilter('endDate', e.target.value)}
            />
          </div>
        </Card>

        <Card className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table
                  aria-label="Audit logs"
                  classNames={{
                    wrapper: 'shadow-none rounded-xl p-0 min-w-[900px]',
                    tr: 'border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors',
                    td: 'py-3 text-[13px]',
                    th: 'py-3',
                  }}
                >
                  <TableHeader>
                    {['#', 'Action', 'Target', 'Details', 'Actor', 'Timestamp'].map((label, i) => (
                      <TableColumn key={i} className="bg-transparent text-[11px] text-gray-400 font-semibold uppercase tracking-wider py-3 px-4">
                        {label}
                      </TableColumn>
                    ))}
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-gray-400">
                          No audit logs found
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map(log => (
                        <TableRow key={log.id}>
                          <TableCell><span className="font-semibold text-xs text-gray-400">#{log.id}</span></TableCell>
                          <TableCell>
                            <Chip
                              size="sm"
                              variant="flat"
                              color={actionColor(log.action)}
                              classNames={{ base: 'h-5', content: 'text-[10px]' }}
                              radius="sm"
                            >
                              {log.action}
                            </Chip>
                          </TableCell>
                          <TableCell className="text-gray-600 text-xs">{log.target_type}</TableCell>
                          <TableCell className="text-gray-500 text-xs max-w-[300px]">
                            {formatDetails(log.action, log.details) || '—'}
                          </TableCell>
                          <TableCell className="text-gray-600 text-xs">
                            <div>{log.actor_name || log.actor_id}</div>
                            <div className="text-gray-400 text-[10px]">{log.actor_role}</div>
                          </TableCell>
                          <TableCell className="text-gray-500 text-xs whitespace-nowrap">{formatDate(log.created_at)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="flex justify-between items-center px-4 py-3 border-t border-[#e8ecf1]">
                <span className="text-[12px] text-gray-400">
                  {total === 0 ? 'No results' : `${((page - 1) * limit) + 1}–${Math.min(page * limit, total)} of ${total}`}
                </span>
                <div className="flex gap-2">
                  <Button isIconOnly size="sm" variant="light" isDisabled={page === 1} onPress={() => setPage(p => p - 1)}>
                    <ChevronLeft size={16} />
                  </Button>
                  <Button isIconOnly size="sm" variant="light" isDisabled={page >= totalPages} onPress={() => setPage(p => p + 1)}>
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>
    </main>
  )
}
