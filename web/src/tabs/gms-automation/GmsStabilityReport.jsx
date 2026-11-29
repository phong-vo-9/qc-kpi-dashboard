import { useState, useEffect, useCallback } from 'react'
import {
  ShieldCheck,
  ListChecks,
  Camera,
  Download,
  RotateCw,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Activity,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  X,
  Loader2,
  Lock,
} from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { api } from '../../lib/api.js'
import { formatGmsDateTime, formatDuration } from './gms-utils.js'

const PERIOD_OPTIONS = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' },
  { value: 0, label: 'Tất cả' },
]

function StabilityBadge({ rate }) {
  if (rate >= 90) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
        {rate}%
      </span>
    )
  }
  if (rate >= 70) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60 tabular-nums">
        {rate}%
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200/70 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60 tabular-nums">
      {rate}%
    </span>
  )
}

function TriggerBadge({ source }) {
  if (source === 'manual_snapshot') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60">
        Chụp thủ công
      </span>
    )
  }
  if (source === 'ci_complete') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
        CI hoàn tất
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200/70 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700">
      Đồng bộ Jira
    </span>
  )
}

export default function GmsStabilityReport({
  initialCategory = 'regression',
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl = 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright',
  onToast,
}) {
  // Strictly separated: 'regression' | 'task' (never merged)
  const [category, setCategory] = useState(initialCategory === 'task' ? 'task' : 'regression')
  const [days, setDays] = useState(30)
  const [cycleKey, setCycleKey] = useState('all')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)

  // Manual snapshot form
  const [isSnapshotOpen, setIsSnapshotOpen] = useState(false)
  const [snapshotNote, setSnapshotNote] = useState('')
  const [savingSnapshot, setSavingSnapshot] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [expandedHistoryIds, setExpandedHistoryIds] = useState({})

  const isTask = category === 'task'

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        category,
        days: String(days),
      })
      if (cycleKey && cycleKey !== 'all') qs.set('cycleKey', cycleKey)
      const res = await api(`/api/gms-automation/reports?${qs.toString()}`)
      if (res && !res.error) {
        setReport(res)
      }
    } catch (e) {
      onToast?.('Lỗi tải báo cáo ổn định: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [category, days, cycleKey, onToast])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const handleSwitchCategory = (nextCat) => {
    setCategory(nextCat)
    setCycleKey('all')
    setExpandedHistoryIds({})
  }

  const handleSaveSnapshot = async (e) => {
    e.preventDefault()
    setSavingSnapshot(true)
    try {
      const res = await api('/api/gms-automation/reports/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          cycleKey: cycleKey !== 'all' ? cycleKey : '',
          note: snapshotNote.trim(),
        }),
      })
      if (res?.error) {
        onToast?.(res.error, 'error')
      } else {
        const label = isTask ? 'Task Automation' : 'Regression'
        onToast?.(`Đã lưu báo cáo ${label} (${res?.savedCount || 0} bản ghi)!`)
        setSnapshotNote('')
        setIsSnapshotOpen(false)
        loadReport()
      }
    } catch (err) {
      onToast?.('Lỗi lưu báo cáo: ' + err.message, 'error')
    } finally {
      setSavingSnapshot(false)
    }
  }

  const handleDeleteEntry = async (id) => {
    setDeletingId(id)
    try {
      const res = await api(`/api/gms-automation/reports/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (res?.error) {
        onToast?.(res.error, 'error')
      } else {
        onToast?.('Đã xóa bản ghi lịch sử.')
        loadReport()
      }
    } catch (err) {
      onToast?.('Lỗi xóa bản ghi: ' + err.message, 'error')
    } finally {
      setDeletingId(null)
    }
  }

  const handleExportCsv = () => {
    const rows = report?.history || []
    if (rows.length === 0) {
      onToast?.('Chưa có dữ liệu lịch sử để xuất CSV.', 'error')
      return
    }
    const headers = isTask
      ? [
          'Thời gian chạy',
          'Module GMS',
          'Task Key',
          'Cycle Key',
          'Tên Task',
          'Pass',
          'Fail',
          'Blocked',
          'Chưa chạy',
          'Tổng TC',
          'Pass Rate (%)',
          'Thời lượng (ms)',
          'Pipeline',
          'Nguồn lưu',
          'Ghi chú',
        ]
      : [
          'Thời gian chạy',
          'Module GMS',
          'Cycle Key',
          'Tên Suite',
          'Pass',
          'Fail',
          'Chưa chạy',
          'Tổng TC',
          'Pass Rate (%)',
          'Thời lượng (ms)',
          'Pipeline',
          'Nguồn lưu',
          'Ghi chú',
        ]

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const csvLines = [headers.map(esc).join(',')]
    for (const h of rows) {
      const cols = isTask
        ? [
            formatGmsDateTime(h.runAt),
            h.moduleLabel,
            h.taskKey,
            h.cycleKey,
            h.suiteName,
            h.passCount,
            h.failCount,
            h.blockedCount,
            h.notExecutedCount,
            h.totalCases,
            h.passRate,
            h.durationMs,
            h.pipelineId ? `#${h.pipelineId}` : '',
            h.triggerSource,
            h.note,
          ]
        : [
            formatGmsDateTime(h.runAt),
            h.moduleLabel,
            h.cycleKey,
            h.suiteName,
            h.passCount,
            h.failCount,
            h.notExecutedCount,
            h.totalCases,
            h.passRate,
            h.durationMs,
            h.pipelineId ? `#${h.pipelineId}` : '',
            h.triggerSource,
            h.note,
          ]
      csvLines.push(cols.map(esc).join(','))
    }

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `gms-${category}-stability-report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const overview = report?.overview || {}
  const trend = report?.trend || []
  const cycleStability = report?.cycleStability || []
  const flakyCases = report?.flakyCases || []
  const history = report?.history || []
  const cycleOptions = report?.cycleOptions || []
  const excludedLockedSuites = report?.excludedLockedSuites || []

  return (
    <div className="space-y-5">
      {/* Top Bar: Strictly Separated Report Type Switcher + Filters + Save Snapshot */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Separated Report Category Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700/70 self-start">
            <button
              type="button"
              onClick={() => handleSwitchCategory('regression')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
                !isTask
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <ShieldCheck size={14} />
              <span>Báo cáo Regression</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchCategory('task')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
                isTask
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <ListChecks size={14} />
              <span>Báo cáo Task Automation</span>
            </button>
          </div>

          {/* Right Actions: Save Snapshot + Export CSV + Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSnapshotOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Camera size={14} />
              <span>
                {isTask ? 'Lưu báo cáo Task hiện tại' : 'Lưu báo cáo Regression hiện tại'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
            >
              <Download size={14} />
              <span>Xuất CSV</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={loadReport}
              title="Tải lại báo cáo"
              className="p-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all disabled:opacity-50 cursor-pointer"
            >
              <RotateCw size={14} className={loading ? 'animate-spin text-emerald-600' : ''} />
            </button>
          </div>
        </div>

        {/* Inline Manual Snapshot Save Drawer */}
        {isSnapshotOpen && (
          <form
            onSubmit={handleSaveSnapshot}
            className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <div className="flex-1 space-y-1">
              <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                Chụp &amp; lưu báo cáo trạng thái hiện tại của{' '}
                {cycleKey !== 'all'
                  ? cycleKey
                  : isTask
                  ? `toàn bộ ${cycleOptions.length} Task Automation`
                  : `toàn bộ ${cycleOptions.length} Regression Suites`}
              </div>
              <input
                type="text"
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
                placeholder="Ghi chú tùy chọn (VD: Sau release Sprint 20/10, kiểm tra trước deploy PROD...)"
                className="w-full px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={savingSnapshot}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingSnapshot ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                <span>Xác nhận lưu</span>
              </button>
              <button
                type="button"
                onClick={() => setIsSnapshotOpen(false)}
                className="p-2 rounded-lg text-gray-500 hover:bg-white/80 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </form>
        )}

        {/* Filter Row: Period + Specific Cycle/Task */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-gray-100 dark:border-neutral-800/80">
          <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-neutral-800 border border-gray-200/60 dark:border-neutral-700/60 text-xs">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  days === opt.value
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs font-semibold'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={cycleKey}
            onChange={(e) => setCycleKey(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 max-w-md focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
          >
            <option value="all">
              {isTask ? 'Tất cả Task Automation' : 'Tất cả Regression Suites'}
            </option>
            {cycleOptions.map((opt) => (
              <option key={opt.cycleKey} value={opt.cycleKey}>
                [{opt.moduleLabel}] {opt.label}
              </option>
            ))}
          </select>

          <span className="text-[11px] text-gray-400 dark:text-gray-500 ml-auto">
            Tự động ghi nhận mỗi lần đồng bộ / chạy CI có kết quả mới
          </span>
        </div>

        {/* Notice when locked Regression suites are excluded from the report */}
        {!isTask && excludedLockedSuites.length > 0 && (
          <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <Lock size={13} className="shrink-0" />
            <span className="font-semibold">
              Đang loại trừ {excludedLockedSuites.length} suite tạm khóa khỏi báo cáo:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {excludedLockedSuites.map((s) => (
                <span
                  key={s.cycleKey}
                  title={s.reason}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/80 dark:bg-neutral-900/70 border border-amber-200/70 dark:border-amber-800/60"
                >
                  {s.displayName} ({s.cycleKey})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4 Stability KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Tổng lượt chạy đã lưu
            </span>
            <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Activity size={15} />
            </span>
          </div>
          <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 tabular-nums">
            {overview.totalRuns || 0}
          </div>
          <div className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
            {isTask ? 'Phạm vi: Task Automation (PROD)' : 'Phạm vi: Regression Modules (PROD)'}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Độ ổn định (100% Pass)
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 size={15} />
            </span>
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {overview.stabilityRate || 0}%
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {overview.stableRuns || 0}/{overview.totalRuns || 0} lượt
            </span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${overview.stabilityRate || 0}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Pass Rate trung bình
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <TrendingUp size={15} />
            </span>
          </div>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {overview.avgPassRate || 0}%
          </div>
          <div className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
            Tính trung bình trên tất cả lượt chạy đã lưu
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Lượt lỗi &amp; TC hay Fail
            </span>
            <span className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
              <AlertTriangle size={15} />
            </span>
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-red-600 dark:text-red-400">
                {overview.failedRuns || 0}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">lượt Fail</span>
            </div>
            <span className="text-gray-300 dark:text-neutral-700">|</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                {overview.flakyCount || 0}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">TC lỗi</span>
            </div>
          </div>
          <div className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
            {overview.blockedRuns > 0 ? `${overview.blockedRuns} lượt có TC Blocked` : 'Theo dõi TC thiếu ổn định bên dưới'}
          </div>
        </div>
      </div>

      {/* Stability Trend Chart */}
      <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
              Xu hướng ổn định theo ngày ({isTask ? 'Task Automation' : 'Regression'})
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              So sánh số lượt chạy 100% Pass, lượt có lỗi và tỷ lệ Pass trung bình (%)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              Lượt 100% Pass
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
              Lượt có Fail/Blocked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-indigo-500" />
              Pass Rate (%)
            </span>
          </div>
        </div>

        {trend.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-gray-400 dark:text-gray-500">
            Chưa có dữ liệu lịch sử trong khoảng thời gian đã chọn. Hãy bấm &quot;Lưu báo cáo hiện tại&quot; hoặc đồng bộ Jira.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    fontSize: '12px',
                    border: '1px solid rgba(156,163,175,0.3)',
                  }}
                  formatter={(value, name) => {
                    if (name === 'passRate') return [`${value}%`, 'Pass Rate TB']
                    if (name === 'stableRuns') return [value, 'Lượt 100% Pass']
                    if (name === 'failedRuns') return [value, 'Lượt có lỗi']
                    return [value, name]
                  }}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.date || label}
                />
                <Bar
                  yAxisId="left"
                  dataKey="stableRuns"
                  stackId="runs"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  yAxisId="left"
                  dataKey="failedRuns"
                  stackId="runs"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="passRate"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#6366f1' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Per-Cycle / Per-Task Stability Matrix + 10-run Timeline */}
      <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
              Độ ổn định theo {isTask ? 'Task Automation' : 'Regression Suite'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Sắp xếp từ độ ổn định thấp nhất lên cao nhất · Dải màu thể hiện tối đa 10 lần chạy gần nhất (trái → phải)
            </p>
          </div>
        </div>

        {cycleStability.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-400">
            Chưa có dữ liệu chạy cho nhóm {isTask ? 'Task Automation' : 'Regression'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 dark:bg-neutral-800/60 text-gray-600 dark:text-gray-300 border-b border-gray-200/80 dark:border-neutral-800">
                  <th className="py-2.5 px-4 font-semibold">Module GMS</th>
                  <th className="py-2.5 px-4 font-semibold">
                    {isTask ? 'Task & Cycle' : 'Regression Suite'}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-center">Số lần chạy</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Pass Rate TB</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Độ ổn định</th>
                  <th className="py-2.5 px-4 font-semibold">10 lần chạy gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                {cycleStability.map((row) => (
                  <tr
                    key={row.cycleKey}
                    className="hover:bg-gray-50/70 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 text-gray-600 dark:text-gray-300 font-medium whitespace-nowrap">
                      {row.moduleLabel}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isTask && row.taskKey && (
                          <a
                            href={`${jiraUrl}/browse/${row.taskKey}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700"
                          >
                            {row.taskKey}
                          </a>
                        )}
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {row.cycleKey}
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                          {row.suiteName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums font-medium text-gray-700 dark:text-gray-300">
                      {row.totalRuns}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-gray-800 dark:text-gray-200">
                      {row.avgPassRate}%
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <StabilityBadge rate={row.stabilityRate} />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1">
                        {row.recentRuns.map((r) => {
                          const color =
                            r.status === 'pass'
                              ? 'bg-emerald-500'
                              : r.status === 'fail'
                              ? 'bg-red-500'
                              : r.status === 'blocked'
                              ? 'bg-amber-500'
                              : 'bg-sky-400'
                          return (
                            <span
                              key={r.id}
                              title={`${formatGmsDateTime(r.runAt)} · ${r.passCount}/${r.totalCases} Pass, ${r.failCount} Fail${
                                r.blockedCount ? `, ${r.blockedCount} Blocked` : ''
                              }${r.pipelineId ? ` · Pipeline #${r.pipelineId}` : ''}`}
                              className={`w-3.5 h-5 rounded-xs ${color} opacity-90 hover:opacity-100 hover:scale-110 transition-transform`}
                            />
                          )
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Flaky Test Cases Watchlist */}
      {flakyCases.length > 0 && (
        <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-red-200/70 dark:border-red-900/50 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-red-100 dark:border-red-950/60 bg-red-50/40 dark:bg-red-950/20">
            <h3 className="text-sm sm:text-base font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle size={16} />
              <span>
                Test Cases hay Fail / Blocked ({flakyCases.length} TC —{' '}
                {isTask ? 'Task Automation' : 'Regression'})
              </span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 dark:bg-neutral-800/60 text-gray-600 dark:text-gray-300 border-b border-gray-200/80 dark:border-neutral-800">
                  <th className="py-2.5 px-4 font-semibold">Test Case</th>
                  <th className="py-2.5 px-4 font-semibold">Thuộc Cycle / Module</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Số lần Fail</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Blocked</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Tần suất lỗi</th>
                  <th className="py-2.5 px-4 font-semibold">Lần lỗi gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                {flakyCases.map((tc) => (
                  <tr
                    key={`${tc.cycleKey}-${tc.key}`}
                    className="hover:bg-red-50/30 dark:hover:bg-red-950/15"
                  >
                    <td className="py-2.5 px-4">
                      <a
                        href={`${jiraUrl}/secure/Tests.jspa#/testCase/${tc.key}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <span>{tc.key}</span>
                        <ExternalLink size={10} />
                      </a>
                      <div className="text-gray-700 dark:text-gray-300 mt-0.5 line-clamp-1">
                        {tc.title}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-gray-800 dark:text-gray-200">
                        {isTask && tc.taskKey ? `${tc.taskKey} · ` : ''}
                        {tc.cycleKey}
                      </div>
                      <div className="text-[11px] text-gray-500 dark:text-gray-400">
                        {tc.moduleLabel}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {tc.failOccurrences}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      {tc.blockedOccurrences}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                        {tc.issueRate}% ({tc.failOccurrences + tc.blockedOccurrences}/{tc.cycleRuns})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-gray-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
                      {formatGmsDateTime(tc.lastFailedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Run History Log */}
      <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
              Nhật ký các lần chạy ({history.length})
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Lịch sử lưu chi tiết theo từng lần chạy của {isTask ? 'Task Automation' : 'Regression'}
            </p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-400">
            Chưa có bản ghi lịch sử nào. Bấm &quot;Lưu báo cáo hiện tại&quot; để tạo mốc báo cáo đầu tiên.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-neutral-800/70">
            {history.map((item) => {
              const hasIssues = (item.failedCases || []).length > 0
              const isOpen = Boolean(expandedHistoryIds[item.id])

              return (
                <div key={item.id} className="px-4 sm:px-5 py-3 hover:bg-gray-50/60 dark:hover:bg-neutral-800/30 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {hasIssues ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 cursor-pointer"
                          title="Xem danh sách TC Fail/Blocked của lượt chạy này"
                        >
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      ) : (
                        <span className="w-3.5" />
                      )}

                      <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                        {formatGmsDateTime(item.runAt)}
                      </span>

                      {isTask && item.taskKey && (
                        <a
                          href={`${jiraUrl}/browse/${item.taskKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                        >
                          {item.taskKey}
                        </a>
                      )}

                      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {item.cycleKey}
                      </span>

                      <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {item.suiteName}
                      </span>

                      <span className="text-[11px] text-gray-400 dark:text-gray-500 hidden sm:inline">
                        · {item.moduleLabel}
                      </span>

                      <TriggerBadge source={item.triggerSource} />

                      {item.note && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                          {item.note}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0 pl-5 lg:pl-0 tabular-nums text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={12} />
                        {item.passCount}/{item.totalCases}
                      </span>
                      {item.failCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                          <XCircle size={12} />
                          {item.failCount} Fail
                        </span>
                      )}
                      {item.blockedCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                          <AlertTriangle size={12} />
                          {item.blockedCount} Blocked
                        </span>
                      )}
                      <StabilityBadge rate={item.passRate} />

                      {item.durationMs > 0 && (
                        <span className="text-[11px] text-gray-400">
                          {formatDuration(item.durationMs)}
                        </span>
                      )}

                      {item.pipelineId && (
                        <a
                          href={`${repoWebUrl}/-/pipelines/${item.pipelineId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          #{item.pipelineId}
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDeleteEntry(item.id)}
                        title="Xóa bản ghi lịch sử này"
                        className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Failed/Blocked Cases in this Run */}
                  {isOpen && hasIssues && (
                    <div className="mt-2.5 ml-6 rounded-lg border border-red-200/70 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 p-2.5 space-y-1.5">
                      {item.failedCases.map((fc) => (
                        <div
                          key={fc.key}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                fc.status === 'Blocked'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                  : 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200'
                              }`}
                            >
                              {fc.status}
                            </span>
                            <a
                              href={`${jiraUrl}/secure/Tests.jspa#/testCase/${fc.key}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                            >
                              {fc.key}
                            </a>
                            <span className="text-gray-700 dark:text-gray-300 truncate">
                              {fc.title}
                            </span>
                          </div>
                          {fc.totalSteps > 0 && (
                            <span className="text-[11px] text-gray-500 tabular-nums shrink-0">
                              {fc.passedSteps}/{fc.totalSteps} bước Pass
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
