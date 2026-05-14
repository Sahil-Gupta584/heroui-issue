import { createFileRoute } from '@tanstack/react-router'
import {
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    CardBody,
    Select,
    SelectItem,
    Avatar,
    Pagination,
} from '@heroui/react'
import { Loader2, TrendingDown, TrendingUp } from 'lucide-react'
import { Card } from '@/components/Card'
import { useState, useEffect } from 'react'

export const Route = createFileRoute('/_protected/dashboard/agents')({
  head: () => ({
    meta: [{ title: "Agents | Vera Intelligence" }],
  }),
  component: AgentsPage,
})

interface AgentMetric {
    quality_score: number
    risk_rate_numerator: number
    risk_rate_denominator: number
}

interface Agent {
    id: string
    name: string
    email: string
    metrics: AgentMetric[]
}

function AgentsPage() {
    const [agents, setAgents] = useState<Agent[]>([])
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [pageSize, setPageSize] = useState(10)

    useEffect(() => {
        setLoading(true)
        fetch(`/api/agents?page=${page}&limit=${pageSize}`)
            .then((res) => res.json())
            .then((data) => {
                if (data.agents) setAgents(data.agents)
                if (data.totalPages) setTotalPages(data.totalPages)
            })
            .catch((err) => console.error('Error fetching agents:', err))
            .finally(() => setLoading(false))
    }, [page, pageSize])

    return (
        <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
            <div className="max-w-[1400px] mx-auto">
                {/* Header */}
                <div className="mb-5 flex justify-between items-start">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                            🤖 Agents
                        </h1>
                        <p className="text-[13px] text-gray-400 mt-0.5">
                            Home / Agents
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Select
                            className="w-32"
                            value={String(pageSize)}
                            onSelectionChange={(keys) => {
                                const selected = Array.from(keys)[0] as string;
                                setPageSize(parseInt(selected));
                                setPage(1);
                            }}
                            size="sm"
                            variant="bordered"
                            defaultSelectedKeys={['10']}
                        >
                            <SelectItem key="10">10 per page</SelectItem>
                            <SelectItem key="20">20 per page</SelectItem>
                            <SelectItem key="50">50 per page</SelectItem>
                        </Select>
                        <Select
                            className="w-32"
                            defaultSelectedKeys={['last-week']}
                            size="sm"
                            variant="bordered"
                        >
                            <SelectItem key="last-week">
                                Last Week
                            </SelectItem>
                            <SelectItem key="last-month">
                                Last Month
                            </SelectItem>
                            <SelectItem key="last-quarter">
                                Last Quarter
                            </SelectItem>
                        </Select>
                    </div>
                </div>

                {/* Table */}
                <Card className="p-0 shadow-none border border-[#e8ecf1] overflow-hidden">
                    <div className="px-5 py-3 border-b border-[#e8ecf1]">
                        <h3 className="text-[13px] font-semibold text-gray-900">All Agents</h3>
                    </div>
                    <CardBody className="p-0">
                        {loading ? (
                            <div className="flex justify-center py-12">
                                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                            </div>
                        ) : agents.length === 0 ? (
                            <div className="text-center py-12">
                                <p className="text-gray-500">No agents found.</p>
                            </div>
                        ) : (
                        <div className="overflow-x-auto pb-4 custom-scrollbar">
                            <Table
                                aria-label="Agents table"
                                classNames={{
                                    wrapper: 'shadow-none rounded-xl p-0 min-w-[800px]',
                                    tr: 'border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors',
                                    td: 'py-3 text-[13px]',
                                    th: 'py-3',
                                }}
                                bottomContent={
                                    <div className="flex w-full justify-center py-4 border-t border-[#f1f5f9]">
                                        <Pagination
                                            isCompact
                                            size='sm'
                                            showControls
                                            showShadow
                                            color="primary"
                                            page={page}
                                            total={totalPages}
                                            onChange={(p) => setPage(p)}
                                        />
                                    </div>
                                }
                            >
                                <TableHeader>
                                    {[
                                        'Name',
                                        'Quality Score',
                                        'Risk Rate',
                                        'Trend',
                                        // '',
                                        // '',
                                    ].map((label, idx) => (
                                        <TableColumn
                                            key={idx}
                                            className={`bg-transparent text-[11px] text-gray-400 font-semibold uppercase tracking-wider ${idx === 0 ? 'w-12' : ''}`}
                                        >
                                            {label}
                                        </TableColumn>
                                    ))}
                                </TableHeader>
                                <TableBody>
                                    {agents.map((agent) => {
                                        const current = agent.metrics[0] ?? null
                                        const previous = agent.metrics[1] ?? null
                                        const qualityScore = current?.quality_score ?? null
                                        const riskRate =
                                            current && current.risk_rate_denominator > 0
                                                ? (current.risk_rate_numerator / current.risk_rate_denominator) * 100
                                                : null
                                        const trend =
                                            current && previous
                                                ? current.quality_score >= previous.quality_score
                                                    ? 'up'
                                                    : 'down'
                                                : null

                                         return (
                                             <TableRow 
                                                 key={agent.id} 
                                             >
                                                <TableCell className="md:pr-6">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar
                                                            name={agent.name ?? agent.email}
                                                            size="sm"
                                                            showFallback
                                                            className='w-8 font-medium'
                                                        />
                                                        <span className='whitespace-nowrap'>
                                                            {agent.name ?? agent.email}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {qualityScore === null ? (
                                                        <span className="text-gray-400">--</span>
                                                    ) : (
                                                        <span className={
                                                            qualityScore >= 85
                                                                ? 'text-emerald-600'
                                                                : qualityScore >= 80
                                                                    ? 'text-yellow-600'
                                                                    : 'text-red-600'
                                                        }>
                                                            {qualityScore}
                                                        </span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    {riskRate === null ? (
                                                        <span className="text-gray-400">--</span>
                                                    ) : (
                                                        <span className={`font-semibold ${
                                                            riskRate <= 2
                                                                ? 'text-emerald-600'
                                                                : riskRate <= 4
                                                                    ? 'text-yellow-600'
                                                                    : 'text-red-600'
                                                        }`}>
                                                            {riskRate.toFixed(1)}%
                                                        </span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        {trend === 'up' ? (
                                                            <TrendingUp size={20} className="text-emerald-600" />
                                                        ) : trend === 'down' ? (
                                                            <TrendingDown size={20} className="text-red-600" />
                                                        ) : (
                                                            <span className="text-gray-400">--</span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                {/* <TableCell>
                                                     <Button
                                                         size="sm"
                                                         variant="light"
                                                         className="font-medium text-sm"
                                                         onPress={() => trackEvent('view_clicked', { page: 'agents', agent_id: agent.id })}
                                                     >
                                                         View Calls
                                                    </Button>
                                                </TableCell>
                                                <TableCell>
                                                    <Button
                                                        isIconOnly
                                                        variant="light"
                                                        size="sm"
                                                    >
                                                        <Settings size={18} />
                                                    </Button>
                                                </TableCell> */}
                                            </TableRow>
                                        )
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                        )}
                    </CardBody>
                </Card>
            </div>
        </main>
    )
}
