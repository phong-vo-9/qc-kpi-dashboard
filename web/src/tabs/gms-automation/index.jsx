import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  RotateCw,
  Settings,
  GitBranch,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Layers,
  Clock,
} from 'lucide-react'
import { api } from '../../lib/api.js'
import { Skeleton } from '../../components/ui.jsx'
import { formatGmsDateTime } from './gms-utils.js'
import GmsQueueBanner from './GmsQueueBanner.jsx'
import GmsCycleList from './GmsCycleList.jsx'
import GmsVideoModal from './GmsVideoModal.jsx'
import GmsConfigModal from './GmsConfigModal.jsx'

export default function GmsAutomationTab() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncingAll, setSyncingAll] = useState(false)
  const [syncingCycleKey, setSyncingCycleKey] = useState(null)
  const [enqueuingKey, setEnqueuingKey] = useState(null)
  const [busyRunId, setBusyRunId] = useState(null)

  // Filters & expansion state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [expandedCycles, setExpandedCycles] = useState({})

  // Modals
  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [videoModal, setVideoModal] = useState({ isOpen: false, cycle: null, testCase: null })

  // Toast message
  const [toast, setToast] = useState(null) // { type: 'success' | 'error', text: string }

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type })
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev))
    }, 4000)
  }, [])

  const loadState = useCallback(async (autoSync = true) => {
    try {
      const res = await api(`/api/gms-automation/state?autoSync=${autoSync ? '1' : '0'}`)
      if (res && !res.error) {
        setData(res)
      }
    } catch (e) {
      console.error('Lỗi tải trạng thái GMS Automation:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadState(true)
  }, [loadState])

  // Auto-poll when there is an active running/queued job in the queue
  useEffect(() => {
    const active = data?.activeQueue || []
    const hasRunning = active.some((q) => q.status === 'running' || q.status === 'queued')
    if (!hasRunning) return

    const timer = setInterval(async () => {
      try {
        const res = await api('/api/gms-automation/recheck', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        if (res && !res.error) setData(res)
      } catch {}
    }, 12000)

    return () => clearInterval(timer)
  }, [data?.activeQueue])

  // Sync all cycles from Jira Zephyr
  const handleSyncAll = async () => {
    setSyncingAll(true)
    try {
      const res = await api('/api/gms-automation/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        showToast('Đã đồng bộ toàn bộ 15 Cycle GMS từ Jira Zephyr!')
      }
    } catch (e) {
      showToast('Lỗi đồng bộ Jira: ' + e.message, 'error')
    } finally {
      setSyncingAll(false)
    }
  }

  // Sync a single cycle
  const handleSyncCycle = async (cycleKey) => {
    setSyncingCycleKey(cycleKey)
    try {
      const res = await api('/api/gms-automation/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cycleKey }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        showToast(`Đã cập nhật kết quả cycle ${cycleKey}!`)
      }
    } catch (e) {
      showToast(`Lỗi đồng bộ ${cycleKey}: ${e.message}`, 'error')
    } finally {
      setSyncingCycleKey(null)
    }
  }

  // Enqueue full cycle or single test case
  const handleEnqueue = async (cycleKey, caseKey = 'ALL') => {
    const busyKey = `${cycleKey}:${caseKey}`
    setEnqueuingKey(busyKey)
    try {
      const res = await api('/api/gms-automation/enqueue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cycleKey, caseKey }),
      })
      if (res?.error) {
        if (res.needConfig) {
          setIsConfigOpen(true)
        }
        showToast(res.error, 'error')
      } else {
        if (res?.state) setData(res.state)
        const targetLabel = caseKey === 'ALL' ? `Cycle ${cycleKey}` : `TC ${caseKey} (${cycleKey})`
        showToast(
          `Đã thêm ${targetLabel} vào hàng chờ${
            res?.item?.pipelineId ? ` (Pipeline #${res.item.pipelineId})` : ''
          }!`
        )
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setEnqueuingKey(null)
    }
  }

  // Recheck queue item sync
  const handleRecheck = async (item) => {
    setBusyRunId(item.runId)
    try {
      const res = await api('/api/gms-automation/recheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: item.runId, cycleKey: item.cycleKey }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        showToast(`Đã kiểm tra lại đồng bộ cho ${item.cycleKey}!`)
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyRunId(null)
    }
  }

  // Play manual job
  const handlePlayJob = async (item) => {
    setBusyRunId(item.runId)
    try {
      const res = await api('/api/gms-automation/play-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: item.runId }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        showToast(`Đã gửi lệnh bắt đầu job cho Pipeline #${item.pipelineId}!`)
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyRunId(null)
    }
  }

  // Finish / dismiss error run
  const handleFinishError = async (item) => {
    setBusyRunId(item.runId)
    try {
      const res = await api('/api/gms-automation/finish-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: item.runId }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        showToast(`Đã kết thúc lượt lỗi của ${item.cycleKey}.`)
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyRunId(null)
    }
  }

  const handleToggleExpand = useCallback((cycleKey) => {
    setExpandedCycles((prev) => ({ ...prev, [cycleKey]: !prev[cycleKey] }))
  }, [])

  const handleScrollToCycle = useCallback((cycleKey) => {
    setExpandedCycles((prev) => ({ ...prev, [cycleKey]: true }))
    setTimeout(() => {
      const el = document.getElementById(`gms-cycle-${cycleKey}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 100)
  }, [])

  // Filter cycles by search query & status filter
  const filteredCycles = useMemo(() => {
    const list = data?.cycles || []
    const q = search.trim().toLowerCase()

    return list.filter((cycle) => {
      if (statusFilter === 'fail' && cycle.failCount === 0) return false
      if (
        statusFilter === 'pass' &&
        (cycle.passCount === 0 || cycle.passCount < cycle.totalCases)
      ) {
        return false
      }
      if (statusFilter === 'pending' && cycle.notExecutedCount === 0) return false

      if (!q) return true
      const matchCycle =
        cycle.cycleKey.toLowerCase().includes(q) ||
        cycle.name.toLowerCase().includes(q) ||
        cycle.id.toLowerCase().includes(q) ||
        String(cycle.pipelineId || '').includes(q)
      if (matchCycle) return true

      return (cycle.cases || []).some(
        (tc) =>
          tc.key.toLowerCase().includes(q) ||
          (tc.title || '').toLowerCase().includes(q) ||
          (tc.file || '').toLowerCase().includes(q)
      )
    })
  }, [data?.cycles, search, statusFilter])

  const handleExpandAll = () => {
    const next = {}
    for (const c of filteredCycles) next[c.cycleKey] = true
    setExpandedCycles(next)
  }

  const handleCollapseAll = () => {
    setExpandedCycles({})
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-96" />
      </div>
    )
  }

  const summary = data?.summary || {}
  const config = data?.config || {}
  const activeQueue = data?.activeQueue || []

  return (
    <div className="space-y-5">
      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-medium flex items-center gap-2 animate-fade-in ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-800'
          }`}
        >
          {toast.type === 'error' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Toolbar & Summary Bar */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
              GMS Automation CI/CD
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60">
              PROD · SSD-C494..C508
            </span>
            <a
              href={config.repoWebUrl || 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              <GitBranch size={13} />
              <span>{config.repoPath || 'anhduy.nguyen/vxr-playwright'}</span>
              <ExternalLink size={11} />
            </a>
          </div>

          {/* Compact KPI metrics */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Layers size={13} className="text-gray-400" />
              <strong className="text-gray-800 dark:text-gray-200">{summary.totalCycles || 15}</strong> Cycles ·{' '}
              <strong className="text-gray-800 dark:text-gray-200">{summary.totalCases || 120}</strong> TC
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 size={13} />
              {summary.totalPass || 0}/{summary.totalCases || 120} Pass ({summary.passRate || 0}%)
            </span>
            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
              <XCircle size={13} />
              {summary.totalFail || 0} Fail
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={13} className="text-gray-400" />
              Chưa chạy: {summary.totalNotExecuted || 0} TC
            </span>
            {summary.lastSync && (
              <span>Đồng bộ cuối · {formatGmsDateTime(summary.lastSync)}</span>
            )}
          </div>
        </div>

        {/* Right buttons: Sync All + GitLab CI Settings */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs sm:text-[13px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                config.hasToken ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              title={
                config.hasToken
                  ? 'Đã cấu hình GitLab Token'
                  : 'Chưa cấu hình GitLab Token'
              }
            />
            <Settings size={14} />
            <span>Cấu hình CI</span>
          </button>

          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            <RotateCw size={14} className={syncingAll ? 'animate-spin' : ''} />
            <span>{syncingAll ? 'Đang đồng bộ Jira...' : 'Đồng bộ tất cả cycle'}</span>
          </button>
        </div>
      </div>

      {/* Top Queue & Needs-Check Banner (matches top section of reference screenshot) */}
      <GmsQueueBanner
        activeQueue={activeQueue}
        repoWebUrl={config.repoWebUrl}
        busyRunId={busyRunId}
        onRecheck={handleRecheck}
        onFinishError={handleFinishError}
        onPlayJob={handlePlayJob}
        onScrollToCycle={handleScrollToCycle}
      />

      {/* Main Card: "Kết quả theo cycle" (matches main section of reference screenshot) */}
      <GmsCycleList
        cycles={filteredCycles}
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        expandedCycles={expandedCycles}
        onToggleExpand={handleToggleExpand}
        onExpandAll={handleExpandAll}
        onCollapseAll={handleCollapseAll}
        syncingCycleKey={syncingCycleKey}
        enqueuingKey={enqueuingKey}
        onSyncCycle={handleSyncCycle}
        onEnqueueCycle={(cycleKey) => handleEnqueue(cycleKey, 'ALL')}
        onEnqueueCase={(cycleKey, tcKey) => handleEnqueue(cycleKey, tcKey)}
        onOpenVideo={(cycle, tc) =>
          setVideoModal({ isOpen: true, cycle, testCase: tc })
        }
        jiraUrl={config.jiraUrl}
        repoWebUrl={config.repoWebUrl}
      />

      {/* Video Player Modal */}
      <GmsVideoModal
        isOpen={videoModal.isOpen}
        onClose={() => setVideoModal({ isOpen: false, cycle: null, testCase: null })}
        cycle={videoModal.cycle}
        testCase={videoModal.testCase}
      />

      {/* GitLab CI Config Modal */}
      <GmsConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        onSaved={() => loadState(false)}
      />
    </div>
  )
}

