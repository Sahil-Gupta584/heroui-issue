import { createFileRoute, redirect } from '@tanstack/react-router'
import { Tooltip, CardBody, CircularProgress } from '@heroui/react'
import { Info, Upload, Video, Shield, HelpCircle, CheckCircle2, Target, ChevronRight } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { authClient } from '@/lib/auth-client'
import AddBotModal from '@/components/AddBotModal'
import { Card } from '@/components/Card'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ChartTooltip,
  ResponsiveContainer,
} from 'recharts'
import { useState, useEffect } from 'react'
import { getSession } from '@/lib/auth-server'

export const Route = createFileRoute('/_protected/dashboard/')({
  head: () => ({
    meta: [{ title: "Dashboard | Vera Intelligence" }],
  }),
  beforeLoad: async () => {
    const session = await getSession()
    if (session?.user?.role === 'agent') {
      throw redirect({ to: '/dashboard/conversations' })
    }
  },
  component: DashboardPage,
})

interface TenantMetrics {
  tenant_id: number
  date: string
  green_flag_rate_numerator: number
  green_flag_rate_denominator: number
  unanswered_questions_numerator: number
  unanswered_questions_denominator: number
  compliance_rate_numerator: number
  compliance_rate_denominator: number
  resolution_rate_numerator: number
  resolution_rate_denominator: number
}

function computeRate(num: number, denom: number): number | null {
  return denom > 0 ? Math.round((num / denom) * 100) : null
}

function formatTrendDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function DashboardPage() {
  const [latest, setLatest] = useState<TenantMetrics | null>(null)
  const [trend, setTrend] = useState<{ date: string; value: number }[]>([])
  const [isAddBotOpen, setIsAddBotOpen] = useState(false)
  const { data: session } = authClient.useSession()
  
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

  useEffect(() => {
    fetch('/api/metrics')
      .then((res) => res.json())
      .then((data) => {
        if (data.latest) setLatest(data.latest)
        if (data.trend) {
          setTrend(
            data.trend.map((row: TenantMetrics) => ({
              date: formatTrendDate(row.date),
              value:
                row.green_flag_rate_denominator > 0
                  ? Math.round(
                      (row.green_flag_rate_numerator /
                        row.green_flag_rate_denominator) *
                        100
                    )
                  : 0,
            }))
          )
        }
      })
      .catch((err) => console.error('Error fetching metrics:', err))
  }, [])

  const greenFlagRate = latest
    ? computeRate(latest.green_flag_rate_numerator, latest.green_flag_rate_denominator)
    : null
  const unansweredRate = latest
    ? computeRate(latest.unanswered_questions_numerator, latest.unanswered_questions_denominator)
    : null
  const complianceRate = latest
    ? computeRate(latest.compliance_rate_numerator, latest.compliance_rate_denominator)
    : null
  const resolutionRate = latest
    ? computeRate(latest.resolution_rate_numerator, latest.resolution_rate_denominator)
    : null

  const kpis = [
    {
      label: 'Green Flag Rate',
      value: greenFlagRate,
      suffix: '%',
      tooltip: "Percentage of conversations where an overall positive ('Green Flag') outcome was determined.",
      icon: CheckCircle2,
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-500',
      ringColor: 'success' as const,
      ringTrack: 'stroke-emerald-100',
      ringIndicator: 'stroke-emerald-500',
    },
    {
      label: 'Unanswered',
      value: unansweredRate,
      suffix: '%',
      tooltip: 'The percentage of customer questions that agents failed to address during the conversation.',
      icon: HelpCircle,
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-500',
      ringColor: 'danger' as const,
      ringTrack: 'stroke-red-100',
      ringIndicator: 'stroke-red-400',
    },
    {
      label: 'Compliance',
      value: complianceRate,
      suffix: '%',
      tooltip: 'The overall pass rate for custom standard operating procedures defined in Custom Rules.',
      icon: Shield,
      iconBg: 'bg-orange-50',
      iconColor: 'text-orange-500',
      ringColor: 'success' as const,
      ringTrack: 'stroke-emerald-100',
      ringIndicator: 'stroke-emerald-500',
    },
    {
      label: 'Resolution',
      value: resolutionRate,
      suffix: '%',
      tooltip: 'The proportion of interactions where the customer\'s issues were marked fully resolved.',
      icon: Target,
      iconBg: 'bg-red-50',
      iconColor: 'text-red-500',
      ringColor: 'success' as const,
      ringTrack: 'stroke-emerald-100',
      ringIndicator: 'stroke-emerald-500',
    },
  ]

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-6 flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              <span className="text-lg">👋</span> Good {greeting}, {session?.user?.name?.split(' ')[0] || 'User'}
            </h1>
            <p className="text-[13px] text-gray-400 mt-0.5">Dashboard</p>
          </div>
          <p className="text-[13px] text-gray-400 mt-1">📅 {today}</p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {kpis.map((kpi) => (
            <Card key={kpi.label}>
              <CardBody className="p-5 !flex !flex-row items-center justify-between gap-3">
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1 mb-2">
                    <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">{kpi.label}</p>
                    <Tooltip content={kpi.tooltip} placement="top" className="max-w-[220px] text-xs">
                      <Info size={12} className="text-gray-300 cursor-pointer hover:text-gray-500 transition-colors" />
                    </Tooltip>
                  </div>
                  <p className="text-[28px] font-bold text-gray-900 leading-none">
                    {kpi.value !== null ? `${kpi.value}%` : '--'}
                  </p>
                </div>
                <div className="shrink-0">
                  <CircularProgress
                    value={kpi.value ?? 0}
                    color={kpi.ringColor}
                    showValueLabel={false}
                    size="lg"
                    classNames={{ svg: 'w-14 h-14', track: kpi.ringTrack, indicator: kpi.ringIndicator }}
                  />
                </div>
              </CardBody>
            </Card>
          ))}
        </div>

        {/* Quick Actions — side by side row */}
        <div className="mb-6">
          <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">Quick Actions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card>
              <CardBody className="p-0">
                <button
                  onClick={() => setIsAddBotOpen(true)}
                  className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors text-left group"
                >
                  <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                    <Video className="w-[18px] h-[18px] text-blue-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-gray-900">Add Bot to Meeting</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Invite Vera AI into your live Google Meet</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors shrink-0" />
                </button>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="p-0">
                <Link
                  to="/dashboard/upload-recordings"
                  className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors text-left group"
                >
                  <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center shrink-0">
                    <Upload className="w-[18px] h-[18px] text-orange-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-gray-900">Upload Recordings</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Bulk upload manual audio/video calls</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors shrink-0" />
                </Link>
              </CardBody>
            </Card>
          </div>
        </div>

        {/* Green Flag Trend Chart */}
        <Card>
          <CardBody className="p-5">
            <h3 className="text-[13px] font-semibold text-gray-900 mb-4">Green Flag Trend (Last 7 Days)</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.12} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    dy={8}
                  />
                  <YAxis
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                  />
                  <ChartTooltip
                    contentStyle={{
                      backgroundColor: '#fff',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorValue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
        
        <AddBotModal isOpen={isAddBotOpen} onClose={() => setIsAddBotOpen(false)} />
      </div>
    </main>
  )
}
