import { createFileRoute } from '@tanstack/react-router'
import {
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Input,
    Button,
    CardBody,
    Drawer,
    Tooltip,
    Pagination,
    Select,
    SelectItem,
} from '@heroui/react'
import { Loader2, Search, TrendingUp, TrendingDown, Flag, HelpCircle } from 'lucide-react'
import { Card } from '@/components/Card'
import { useState, useEffect, useMemo } from 'react'
import { trackEvent } from '@/lib/mixpanel'
import { Chip } from '@/components/Chip'
import { CallDetailDrawer } from '@/components/CallDetailsDrawer'
import { userHasPermission } from '@/orpc/helpers'
import { P } from '@/lib/permissions'

export const Route = createFileRoute('/_protected/dashboard/conversations')({
    head: () => ({
        meta: [{ title: "Conversations | Vera Intelligence" }],
    }),
    component: ConversationsPage,
})

interface AgentMetric {
    quality_score: number
    risk_rate_numerator: number
    risk_rate_denominator: number
}

interface AgentStats {
    name: string
    email: string
    metrics: AgentMetric[]
}

interface Call {
    call_id: number
    source: 'manual' | 'google_meet' | 'teams' | 'exotel'
    status: 'pending' | 'processing' | 'retry' | 'completed'
    flagged: boolean
    created_at: string
    agent: { name: string; email: string }
}


function formatSource(source: Call['source']): string {
    const map: Record<Call['source'], string> = {
        google_meet: 'Google Meet',
        manual: 'Manual Upload',
        teams: 'Teams',
        exotel: 'Exotel',
    }
    return map[source] ?? source
}

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
}



function ConversationsPage() {
    const [calls, setCalls] = useState<Call[]>([])
    const [loading, setLoading] = useState(true)
    const [agentStats, setAgentStats] = useState<AgentStats | null>(null)
    const [viewCallId, setViewCallId] = useState<number | null>(null)
    const [activeFilter, setActiveFilter] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [totalCount, setTotalCount] = useState(0)
    const redFlagCount = useMemo(() => calls.filter(c => c.flagged).length, [calls])
    const greenFlagCount = useMemo(() => calls.length - redFlagCount, [calls, redFlagCount])
    // const manualUploadCount = useMemo(() => calls.filter(c => c.source === 'manual').length, [calls])
    // const googleMeetCount = useMemo(() => calls.filter(c => c.source === 'google_meet').length, [calls])
    const session = Route.useRouteContext()
    const isAgent = (() => {
      const u = session?.user as any
      if (!u) return true
      return !userHasPermission(u, P.CONVERSATIONS_VIEW_ALL_CALLS)
    })()

    useEffect(() => {
        if (isAgent && session?.user?.id) {
            fetch('/api/agents')
                .then((res) => res.json())
                .then((data) => {
                    const me = data.agents?.find((a: AgentStats & { id: number }) => a.id === session.user.id)
                    if (me) setAgentStats(me)
                })
                .catch(() => { })
        }
    }, [isAgent, session?.user?.id])

    useEffect(() => {
        setLoading(true)
        const params = new URLSearchParams({
            page: String(page),
            limit: String(pageSize),
        })
        if (activeFilter) params.append('filter', activeFilter)
        if (searchQuery) params.append('search', searchQuery)

        fetch(`/api/${session?.user?.tenant?.id}/calls?${params.toString()}`)
            .then((res) => res.json())
            .then((data) => {
                if (data.calls) setCalls(data.calls)
                if (data.totalPages) setTotalPages(data.totalPages)
                if (data.totalCount !== undefined) setTotalCount(data.totalCount)
            })
            .catch((err) => console.error('Error fetching calls:', err))
            .finally(() => setLoading(false))
    }, [page, pageSize, activeFilter, searchQuery])

    useEffect(() => {
        if (!searchQuery) return;

        const handler = setTimeout(() => {
            trackEvent('search_performed', { query: searchQuery, page: 'conversations' });
        }, 1000);

        return () => clearTimeout(handler);
    }, [searchQuery])


    return (
        <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
            <div className="max-w-[1400px] mx-auto">
                {/* Header */}
                <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                            <span className="text-lg">📋</span> Manage Conversations
                        </h1>
                        <p className="text-[13px] text-gray-400 mt-0.5">Home / Manage Conversations</p>
                    </div>
                    <div className="flex items-center gap-3">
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
                            classNames={{ trigger: "bg-white border-[#e8ecf1] shadow-none rounded-lg h-9" }}
                            defaultSelectedKeys={['10']}
                        >
                            <SelectItem key="10">10 per page</SelectItem>
                            <SelectItem key="20">20 per page</SelectItem>
                            <SelectItem key="50">50 per page</SelectItem>
                        </Select>
                        <div className="shrink-0">
                            <span className="text-[13px] text-gray-500 bg-white border border-[#e8ecf1] rounded-lg px-3 py-1.5 font-medium whitespace-nowrap">{totalCount} records</span>
                        </div>
                    </div>
                </div>

                {/* Filter Blocks - responsive grid */}
                <div className="grid grid-cols-2 gap-0 border border-gray-100 rounded-xl overflow-hidden mb-6 bg-white">
                    <button
                        onClick={() => {
                            const nextFilter = activeFilter === 'red_flag' ? null : 'red_flag';
                            setActiveFilter(nextFilter);
                            setPage(1);
                            trackEvent('filter_clicked', { filter: 'red_flag', page: 'conversations' });
                        }}
                        className={`flex-1 flex flex-col justify-center px-5 py-3.5 border-r border-[#e8ecf1] relative transition-colors ${activeFilter === 'red_flag' ? 'bg-red-50/50' : 'hover:bg-gray-50'}`}
                    >
                        <span className="text-xl font-bold text-gray-900 leading-none">{redFlagCount}</span>
                        <span className="text-[11px] text-gray-400 uppercase tracking-wide mt-1">Red Flag</span>
                        <div className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-b transition-opacity ${activeFilter === 'red_flag' ? 'bg-red-500 opacity-100' : 'bg-red-400 opacity-40'}`} />
                    </button>
                    <button
                        onClick={() => {
                            const nextFilter = activeFilter === 'green_flag' ? null : 'green_flag';
                            setActiveFilter(nextFilter);
                            setPage(1);
                            trackEvent('filter_clicked', { filter: 'green_flag', page: 'conversations' });
                        }}
                        className={`flex-1 flex flex-col justify-center px-5 py-3.5 border-r border-[#e8ecf1] relative transition-colors ${activeFilter === 'green_flag' ? 'bg-emerald-50/50' : 'hover:bg-gray-50'}`}
                    >
                        <span className="text-xl font-bold text-gray-900 leading-none">{greenFlagCount}</span>
                        <span className="text-[11px] text-gray-400 uppercase tracking-wide mt-1">Green Flag</span>
                        <div className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-b transition-opacity ${activeFilter === 'green_flag' ? 'bg-emerald-500 opacity-100' : 'bg-emerald-400 opacity-40'}`} />
                    </button>
                    {/* <button
                        onClick={() => {
                            const nextFilter = activeFilter === 'manual' ? null : 'manual';
                            setActiveFilter(nextFilter);
                            setPage(1);
                            trackEvent('filter_clicked', { filter: 'manual_upload', page: 'conversations' });
                        }}
                        className={`flex-1 flex flex-col justify-center px-5 py-3.5 border-r border-[#e8ecf1] relative transition-colors ${activeFilter === 'manual' ? 'bg-purple-50/50' : 'hover:bg-gray-50'}`}
                    >
                        <span className="text-xl font-bold text-gray-900 leading-none">{manualUploadCount}</span>
                        <span className="text-[11px] text-gray-400 uppercase tracking-wide mt-1">Manual Upload</span>
                        <div className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-b transition-opacity ${activeFilter === 'manual' ? 'bg-purple-500 opacity-100' : 'bg-purple-400 opacity-40'}`} />
                    </button>
                    <button
                        onClick={() => {
                            const nextFilter = activeFilter === 'google_meet' ? null : 'google_meet';
                            setActiveFilter(nextFilter);
                            setPage(1);
                            trackEvent('filter_clicked', { filter: 'google_meet', page: 'conversations' });
                        }}
                        className={`flex-1 flex flex-col justify-center px-5 py-3.5 border-r border-[#e8ecf1] relative transition-colors ${activeFilter === 'google_meet' ? 'bg-blue-50/50' : 'hover:bg-gray-50'}`}
                    >
                        <span className="text-xl font-bold text-gray-900 leading-none">{googleMeetCount}</span>
                        <span className="text-[11px] text-gray-400 uppercase tracking-wide mt-1">Google Meet</span>
                        <div className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-b transition-opacity ${activeFilter === 'google_meet' ? 'bg-blue-500 opacity-100' : 'bg-blue-400 opacity-40'}`} />
                    </button>
                    <button
                        onClick={() => {
                            const nextFilter = activeFilter === 'exotel' ? null : 'exotel';
                            setActiveFilter(nextFilter);
                            setPage(1);
                            trackEvent('filter_clicked', { filter: 'phone_call', page: 'conversations' });
                        }}
                        className={`flex-1 flex flex-col justify-center px-5 py-3.5 relative transition-colors ${activeFilter === 'exotel' ? 'bg-orange-50/50' : 'hover:bg-gray-50'}`}
                    >
                        <span className="text-xl font-bold text-gray-900 leading-none">{totalCount}</span>
                        <span className="text-[11px] text-gray-400 uppercase tracking-wide mt-1">Phone Call</span>
                        <div className={`absolute bottom-0 left-0 right-0 h-[3px] rounded-b transition-opacity ${activeFilter === 'exotel' ? 'bg-orange-500 opacity-100' : 'bg-orange-400 opacity-40'}`} />
                    </button> */}
                </div>

                {/* Agent Stats */}
                {isAgent && agentStats && (() => {
                    const current = agentStats.metrics[0] ?? null
                    const previous = agentStats.metrics[1] ?? null
                    const qualityScore = current?.quality_score ?? null
                    const riskRate = current && current.risk_rate_denominator > 0
                        ? (current.risk_rate_numerator / current.risk_rate_denominator) * 100
                        : null
                    const trend = current && previous
                        ? current.quality_score >= previous.quality_score ? 'up' : 'down'
                        : null
                    return (
                        <div className="grid grid-cols-3 gap-4 mb-4">
                            <Card>
                                <CardBody className="p-5">
                                    <div className="flex items-center gap-1 mb-1">
                                        <p className="text-sm text-gray-500">Quality Score</p>
                                        <Tooltip content="The average score across all agents" placement="top">
                                            <HelpCircle size={13} className="text-gray-300 cursor-pointer" />
                                        </Tooltip>
                                    </div>
                                    <p className={`text-3xl font-semibold ${qualityScore === null ? 'text-gray-400' : qualityScore >= 85 ? 'text-emerald-500' : qualityScore >= 70 ? 'text-yellow-500' : 'text-red-500'}`}>
                                        {qualityScore ?? '--'}
                                    </p>
                                </CardBody>
                            </Card>
                            <Card>
                                <CardBody className="p-5">
                                    <p className="text-sm text-gray-500 mb-1">Risk Rate</p>
                                    <p className={`text-3xl font-semibold ${riskRate === null ? 'text-gray-400' : riskRate <= 2 ? 'text-emerald-500' : riskRate <= 4 ? 'text-yellow-500' : 'text-red-500'}`}>
                                        {riskRate !== null ? `${riskRate.toFixed(1)}%` : '--'}
                                    </p>
                                </CardBody>
                            </Card>
                            <Card>
                                <CardBody className="p-5">
                                    <p className="text-sm text-gray-500 mb-1">Trend</p>
                                    <div className="mt-1">
                                        {trend === 'up' ? (
                                            <TrendingUp size={32} className="text-emerald-500" />
                                        ) : trend === 'down' ? (
                                            <TrendingDown size={32} className="text-red-500" />
                                        ) : (
                                            <span className="text-3xl font-semibold text-gray-400">--</span>
                                        )}
                                    </div>
                                </CardBody>
                            </Card>
                        </div>
                    )
                })()}

                {/* Search */}
                <div className="mb-4 flex gap-3">
                    <Input
                        isClearable
                        value={searchQuery}
                        onValueChange={(v) => {
                            setSearchQuery(v);
                            setPage(1);
                        }}
                        className="max-w-xs"
                        placeholder="Search conversations..."
                        startContent={<Search size={15} className="text-gray-400" />}
                        size="sm"
                        variant="bordered"
                        classNames={{ inputWrapper: "bg-white border-[#e8ecf1] shadow-none rounded-lg h-9" }}
                    />
                </div>

                {/* Table */}
                <Card>
                    <div className="p-0">
                        {loading ? (
                            <div className="flex justify-center py-16">
                                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                            </div>
                        ) : calls.length === 0 ? (
                            <div className="text-center py-16">
                                <p className="text-[13px] text-gray-400">No conversations yet. Upload a recording to get started.</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto pb-4 custom-scrollbar">
                                <Table
                                    aria-label="Conversations table"
                                    classNames={{
                                        wrapper: 'rounded-xl shadow-none p-0 min-w-[900px]',
                                        tr: 'border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors',
                                        td: 'py-3 text-[13px]',
                                        th: 'py-3',
                                    }}
                                    bottomContent={
                                        <div className="flex w-full justify-center py-4 border-t border-[#f1f5f9]">
                                            <Pagination
                                                isCompact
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
                                            { label: "ID", info: "Unique identifier for this conversation", width: "w-[70px]" },
                                            { label: "Agent", info: "Participant agent in this conversation", width: "w-[180px]" },
                                            { label: "Channel", info: "The source platform of the conversation", width: "w-[140px]" },
                                            { label: "Flag", info: "Any red flags or critical alerts triggered", width: "w-[100px]" },
                                            { label: "Date", info: "When the conversation took place", width: "w-[140px]" },
                                            { label: "Status", info: "The processing or completion status", width: "w-[120px]" },
                                            { label: "Actions", info: null, width: "w-[80px]" },
                                        ].map(({ label, info, width }) => (
                                            <TableColumn key={label || 'actions'} className={`bg-transparent text-[11px] text-gray-400 font-semibold uppercase tracking-wider ${width}`}>
                                                {info ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <span>{label}</span>
                                                        <Tooltip
                                                            content={info}
                                                            placement="top"
                                                            className="bg-white text-gray-700 border border-[#e8ecf1] shadow-lg rounded-xl p-3 max-w-[220px]"
                                                        >
                                                            <div className="cursor-help flex items-center" title={info}>
                                                                <HelpCircle size={13} className="text-gray-300 hover:text-gray-500 transition-colors" />
                                                            </div>
                                                        </Tooltip>
                                                    </div>
                                                ) : label}
                                            </TableColumn>))}
                                    </TableHeader>
                                    <TableBody>
                                        {calls.map((call) => (
                                            <TableRow
                                                key={call.call_id}
                                                className="border-l-[3px] border-l-transparent hover:border-l-blue-500"
                                            >
                                                <TableCell>
                                                    <button
                                                        type="button"
                                                        disabled={call.status !== 'completed'}
                                                        onClick={() => {
                                                            if (call.status !== 'completed') return
                                                            setViewCallId(call.call_id)
                                                        }}
                                                        className={`font-semibold text-[13px] ${call.status === 'completed'
                                                            ? 'text-blue-600 hover:underline cursor-pointer'
                                                            : 'text-gray-300 cursor-not-allowed'
                                                            }`}
                                                    >
                                                        {call.call_id}
                                                    </button>
                                                </TableCell>
                                                <TableCell className="text-[13px] text-gray-600 whitespace-nowrap overflow-hidden text-ellipsis max-w-[180px]" title={call.agent.name ?? call.agent.email}>
                                                    {call.agent.name ?? call.agent.email}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        size="sm"
                                                        variant="dot"
                                                        color={
                                                            call.source === 'google_meet' ? 'primary' :
                                                                call.source === 'manual' ? 'secondary' :
                                                                    call.source === 'exotel' ? 'warning' : 'default'
                                                        }
                                                        classNames={{ base: "border-none pl-0 bg-transparent", content: "text-[12px] text-gray-600" }}
                                                    >
                                                        {formatSource(call.source)}
                                                    </Chip>
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        size="sm"
                                                        variant={call.flagged ? undefined : "dot"}
                                                        color={call.flagged ? 'danger' : 'success'}
                                                    >
                                                        {call.flagged ?
                                                            <><Flag className="w-3 h-3 fill-red-500 text-red-500" /> RED</> : 'GREEN'}
                                                    </Chip>
                                                </TableCell>
                                                <TableCell className="text-[13px] text-gray-400">
                                                    {formatDate(call.created_at)}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        size="sm"
                                                        variant="flat"
                                                        radius='sm'
                                                        color={call.status}
                                                    >
                                                        ● {call.status}
                                                    </Chip>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button
                                                        size="sm"
                                                        variant="light"
                                                        isDisabled={call.status !== 'completed'}
                                                        className="font-semibold text-[12px] text-blue-600 hover:bg-blue-50 h-7 px-3 min-w-0 disabled:text-gray-300 disabled:bg-transparent"
                                                        onPress={() => {
                                                            if (call.status !== 'completed') return
                                                            setViewCallId(call.call_id);
                                                            trackEvent('view_clicked', { page: 'conversations', call_id: call.call_id });
                                                        }}
                                                    >
                                                        View
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </div>
                </Card>
            </div>

            {/* Call Detail Drawer */}
            <Drawer
                isOpen={viewCallId !== null}
                onClose={() => setViewCallId(null)}
                placement="right"
                size="full"
                backdrop="blur"
                classNames={{
                    base: "!w-full sm:!w-[70vw] !max-w-none sm:!max-w-[70vw]",
                    wrapper: "!justify-end",
                    backdrop: "bg-black/40 backdrop-blur-[2px]"
                }}
            >
                {viewCallId !== null && (
                    <CallDetailDrawer callId={viewCallId} onClose={() => setViewCallId(null)} />
                )}
            </Drawer>
        </main>
    )
}
