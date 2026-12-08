import { useState, useEffect, useCallback, useRef } from 'react'
import {
  RotateCw,
  Settings,
  GitBranch,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ListChecks,
  ShieldCheck,
  BarChart3,
  ClipboardList,
  Plus,
} from 'lucide-react'
import { api } from '../../lib/api.js'
import { Skeleton } from '../../components/ui.jsx'
import GmsQueueBanner from './GmsQueueBanner.jsx'
import GmsRegressionSummaryCards from './GmsRegressionSummaryCards.jsx'
import GmsCycleList from './GmsCycleList.jsx'
import GmsTaskSummaryCards from './GmsTaskSummaryCards.jsx'
import GmsTaskList from './GmsTaskList.jsx'
import GmsStabilityReport from './GmsStabilityReport.jsx'
import GmsVideoModal from './GmsVideoModal.jsx'
import GmsConfigModal from './GmsConfigModal.jsx'
import GmsRegressionTaskPanel from './GmsRegressionTaskPanel.jsx'
import GmsRegressionTaskModal from './GmsRegressionTaskModal.jsx'
import GmsRegressionReportModal from './GmsRegressionReportModal.jsx'

export default function GmsAutomationTab() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeSubTab, setActiveSubTab] = useState('regression') // 'regression' | 'task' | 'report'
  const [lastWorkTab, setLastWorkTab] = useState('regression') // 'regression' | 'task'
  const [syncingAll, setSyncingAll] = useState(false)
  const [syncingCycleKey, setSyncingCycleKey] = useState(null)
  const [lockingCycleKey, setLockingCycleKey] = useState(null)
  const [enqueuingKey, setEnqueuingKey] = useState(null)
  const [enqueuingBatch, setEnqueuingBatch] = useState(false)
  const [busyRunId, setBusyRunId] = useState(null)
  const autoSyncedTasksRef = useRef(false)

  // Filters & expansion state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [expandedCycles, setExpandedCycles] = useState({})

  // Modals
  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [videoModal, setVideoModal] = useState({ isOpen: false, cycle: null, testCase: null })
  const [regTaskModal, setRegTaskModal] = useState({ isOpen: false, mode: 'create', task: null })
  const [regReportModal, setRegReportModal] = useState({ isOpen: false, taskId: null })
  const [busyTaskAction, setBusyTaskAction] = useState(null) // { taskId, action }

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

  // Sync all cycles for the active sub-tab from Jira Zephyr
  const handleSyncAll = useCallback(async (targetGroup = activeSubTab) => {
    setSyncingAll(true)
    try {
      const res = await api('/api/gms-automation/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group: targetGroup }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        const count =
          targetGroup === 'task'
            ? res?.taskAutomation?.summary?.totalCycles || 25
            : res?.summary?.totalCycles || 15
        showToast(
          targetGroup === 'task'
            ? `Đã đồng bộ toàn bộ ${count} Task Cycle từ Jira Zephyr!`
            : `Đã đồng bộ toàn bộ ${count} Regression Cycle từ Jira Zephyr!`
        )
      }
    } catch (e) {
      showToast('Lỗi đồng bộ Jira: ' + e.message, 'error')
    } finally {
      setSyncingAll(false)
    }
  }, [activeSubTab, showToast])

  // Auto-sync task cycles once on first visit if none have been saved yet
  useEffect(() => {
    if (activeSubTab !== 'task' || !data || syncingAll || autoSyncedTasksRef.current) return
    const taskList = data?.taskAutomation?.cycles || []
    const hasAnyTaskSnap = taskList.some((c) => Boolean(c.savedAt))
    if (taskList.length > 0 && !hasAnyTaskSnap) {
      autoSyncedTasksRef.current = true
      handleSyncAll('task')
    }
  }, [activeSubTab, data, syncingAll, handleSyncAll])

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

  // Toggle lock / unlock for a Regression suite
  const handleToggleLock = async (cycle) => {
    const nextLocked = !Boolean(cycle.isLocked || cycle.blockedReason)
    setLockingCycleKey(cycle.cycleKey)
    try {
      const res = await api('/api/gms-automation/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cycleKey: cycle.cycleKey,
          locked: nextLocked,
        }),
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        setData(res)
        const name = cycle.displayName || cycle.cycleKey
        showToast(
          nextLocked
            ? `Đã tạm khóa ${name} (${cycle.cycleKey}) — không tính vào báo cáo.`
            : `Đã mở khóa ${name} (${cycle.cycleKey}).`
        )
      }
    } catch (e) {
      showToast(`Lỗi cập nhật trạng thái khóa: ${e.message}`, 'error')
    } finally {
      setLockingCycleKey(null)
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

  // Enqueue multiple selected task cycles in batch
  const handleEnqueueBatch = async (cycleKeys = []) => {
    if (!Array.isArray(cycleKeys) || cycleKeys.length === 0) return null
    setEnqueuingBatch(true)
    try {
      const res = await api('/api/gms-automation/enqueue-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cycleKeys, continueOnFail: true }),
      })
      if (res?.error) {
        if (res.needConfig) {
          setIsConfigOpen(true)
        }
        showToast(res.error, 'error')
        return null
      }
      if (res?.state) setData(res.state)
      const count = res?.enqueuedCount || res?.enqueued?.length || 0
      const skippedCount = res?.skipped?.length || 0
      const errorCount = res?.errors?.length || 0
      const notes = []
      if (skippedCount > 0) notes.push(`bỏ qua ${skippedCount} task`)
      if (errorCount > 0) notes.push(`${errorCount} task lỗi`)
      const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : ''
      showToast(
        `Đã thêm ${count} task vào hàng chờ GitLab CI${suffix}!`,
        errorCount > 0 && count === 0 ? 'error' : 'success'
      )
      return res
    } catch (e) {
      showToast(e.message, 'error')
      return null
    } finally {
      setEnqueuingBatch(false)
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

  const handleScrollToCycle = useCallback(
    (cycleKey) => {
      const isTaskCycle = (data?.taskAutomation?.cycles || []).some(
        (c) => c.cycleKey === cycleKey
      )
      setActiveSubTab(isTaskCycle ? 'task' : 'regression')
      setExpandedCycles((prev) => ({ ...prev, [cycleKey]: true }))
      setTimeout(() => {
        const el = document.getElementById(`gms-cycle-${cycleKey}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }, 120)
    },
    [data?.taskAutomation?.cycles]
  )

  const isTaskView = activeSubTab === 'task'
  const isReportView = activeSubTab === 'report'
  const isRegTasksView = activeSubTab === 'regression_tasks'

  const handleSwitchSubTab = (tab) => {
    if (tab === 'regression' || tab === 'task') {
      setLastWorkTab(tab)
    }
    setActiveSubTab(tab)
    setSearch('')
    setStatusFilter('all')
    setExpandedCycles({})
  }

  // Sprint Regression Task handlers
  const handleRegressionTaskSaved = (res, savedMode) => {
    if (res?.state) setData(res.state)
    const key = res?.task?.issueKey || ''
    const linkedValues = Object.values(res?.linkedCycles || {})
    const linkedOk = linkedValues.filter((v) => v?.ok).length
    if (savedMode === 'create') {
      showToast(
        `Đã tạo Task Regression ${key} trên Jira${
          linkedValues.length > 0 ? ` (gắn ${linkedOk}/${linkedValues.length} cycle)` : ''
        }!`
      )
      setActiveSubTab('regression_tasks')
    } else if (savedMode === 'link') {
      showToast(`Đã liên kết Task ${key} vào danh sách Regression!`)
      setActiveSubTab('regression_tasks')
    } else {
      showToast(`Đã cập nhật Task Regression ${key}!`)
    }
  }

  const handleRunRegressionTaskBatch = async (taskId, options = {}) => {
    const actionName = options.mode === 'failed_cases' ? 'run_failed_cases' : 'run_all'
    setBusyTaskAction({ taskId, action: actionName })
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/run`, {
        method: 'POST',
        body: JSON.stringify(options),
      })
      if (res?.error) {
        if (res.needConfig) setIsConfigOpen(true)
        showToast(res.error, 'error')
      } else {
        if (res?.state) setData(res.state)
        const skippedMsg =
          res?.skipped?.length > 0 ? ` (bỏ qua ${res.skipped.length} module tạm khóa)` : ''
        showToast(
          `Đã đưa ${res.enqueuedCount} lượt chạy vào hàng chờ GitLab CI${skippedMsg}!`
        )
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyTaskAction(null)
    }
  }

  const handleSyncRegressionTask = async (taskId) => {
    setBusyTaskAction({ taskId, action: 'sync' })
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/sync`, {
        method: 'POST',
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        if (res?.state) setData(res.state)
        showToast('Đã đồng bộ kết quả mới nhất từ Jira Zephyr cho Task Regression!')
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyTaskAction(null)
    }
  }

  const handleRelinkRegressionTaskCycles = async (taskId) => {
    setBusyTaskAction({ taskId, action: 'relink' })
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/relink`, {
        method: 'POST',
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        if (res?.state) setData(res.state)
        const vals = Object.values(res?.linkedCycles || {})
        const okCount = vals.filter((v) => v?.ok).length
        showToast(`Đã thử gắn lại cycle lên Jira: ${okCount}/${vals.length} cycle thành công.`)
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyTaskAction(null)
    }
  }

  const handleDeleteRegressionTask = async (task) => {
    const ok = window.confirm(
      `Gỡ Task ${task.issueKey} khỏi danh sách theo dõi trên dashboard?\n(Issue trên Jira sẽ không bị xóa)`
    )
    if (!ok) return
    setBusyTaskAction({ taskId: task.id, action: 'delete' })
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${task.id}`, {
        method: 'DELETE',
      })
      if (res?.error) {
        showToast(res.error, 'error')
      } else {
        if (res?.state) setData(res.state)
        showToast(`Đã gỡ ${task.issueKey} khỏi danh sách theo dõi.`)
      }
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyTaskAction(null)
    }
  }

  const handleExpandAll = (list = []) => {
    const next = {}
    for (const c of list) next[c.cycleKey] = true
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

  const regressionSummary = data?.summary || {}
  const taskSummary = data?.taskAutomation?.summary || {}
  const regressionTasks = data?.regressionTasks || []
  const hasRunningRegTask = regressionTasks.some((t) => t.isRunning)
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

      {/* Sub-tab Switcher: Regression Modules vs Task Automation vs Stability Report */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-neutral-900 p-1.5 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs w-fit">
        <button
          type="button"
          onClick={() => handleSwitchSubTab('regression')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
            activeSubTab === 'regression'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <ShieldCheck size={15} />
          <span>Regression Modules</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
              activeSubTab === 'regression'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400'
            }`}
          >
            {regressionSummary.totalCycles || 15}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchSubTab('regression_tasks')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
            isRegTasksView
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <ClipboardList size={15} />
          <span>Task Regression (Sprint)</span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
              isRegTasksView
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400'
            }`}
          >
            {hasRunningRegTask && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            )}
            {regressionTasks.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchSubTab('task')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
            isTaskView
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <ListChecks size={15} />
          <span>Task Automation (Released PROD)</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
              isTaskView
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400'
            }`}
          >
            {taskSummary.totalCycles || 25}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchSubTab('report')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
            isReportView
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <BarChart3 size={15} />
          <span>Báo cáo ổn định</span>
        </button>
      </div>

      {/* Top Toolbar & Summary Bar (for Regression & Task views) */}
      {!isReportView && !isRegTasksView && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
                {isTaskView ? 'GMS Task Automation' : 'GMS Regression Automation'}
              </h1>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60">
                {isTaskView
                  ? `PROD Released · ${taskSummary.totalCycles || 25} Task Cycles`
                  : 'PROD · SSD-C494..C508'}
              </span>
              <a
                href={
                  isTaskView
                    ? config.productKbUrl || 'https://gitlab.vexere.net/SuongVXR/product-kb'
                    : config.repoWebUrl || 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright'
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <GitBranch size={13} />
                <span>
                  {isTaskView
                    ? 'SuongVXR/product-kb'
                    : config.repoPath || 'anhduy.nguyen/vxr-playwright'}
                </span>
                <ExternalLink size={11} />
              </a>
            </div>

            <p className="text-xs text-gray-500 dark:text-gray-400">
              {isTaskView
                ? 'Theo dõi kết quả automation các task đã release PROD, phân nhóm theo Module GMS và Sprint.'
                : 'Theo dõi kết quả Regression PROD trên 5 module GMS cốt lõi, hỗ trợ kích hoạt CI/CD và đồng bộ Jira Zephyr.'}
            </p>
          </div>

          {/* Right buttons: Create Regression Task + Sync All + GitLab CI Settings */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isTaskView && (
              <button
                type="button"
                onClick={() => setRegTaskModal({ isOpen: true, mode: 'create', task: null })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>Tạo Task Regression</span>
              </button>
            )}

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
              onClick={() => handleSyncAll(activeSubTab)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
            >
              <RotateCw size={14} className={syncingAll ? 'animate-spin' : ''} />
              <span>
                {syncingAll
                  ? 'Đang đồng bộ Jira...'
                  : isTaskView
                  ? `Đồng bộ ${taskSummary.totalCycles || 25} cycle Task`
                  : `Đồng bộ ${regressionSummary.totalCycles || 15} cycle Regression`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Top Queue & Needs-Check Banner */}
      {!isReportView && (
        <GmsQueueBanner
          activeQueue={activeQueue}
          repoWebUrl={config.repoWebUrl}
          busyRunId={busyRunId}
          onRecheck={handleRecheck}
          onFinishError={handleFinishError}
          onPlayJob={handlePlayJob}
          onScrollToCycle={handleScrollToCycle}
        />
      )}

      {/* Main Content */}
      {isReportView ? (
        <GmsStabilityReport
          initialCategory={lastWorkTab}
          jiraUrl={config.jiraUrl}
          repoWebUrl={config.repoWebUrl}
          allCycles={[...(data?.cycles || []), ...(data?.taskAutomation?.cycles || [])]}
          onOpenVideo={(cycle, tc) =>
            setVideoModal({ isOpen: true, cycle, testCase: tc })
          }
          onToast={showToast}
        />
      ) : isRegTasksView ? (
        <GmsRegressionTaskPanel
          regressionTasks={regressionTasks}
          allCycles={data?.cycles || []}
          busyTaskAction={busyTaskAction}
          onOpenCreateModal={() => setRegTaskModal({ isOpen: true, mode: 'create', task: null })}
          onOpenLinkModal={() => setRegTaskModal({ isOpen: true, mode: 'link', task: null })}
          onOpenEditModal={(task) => setRegTaskModal({ isOpen: true, mode: 'edit', task })}
          onOpenReportModal={(taskId) => setRegReportModal({ isOpen: true, taskId })}
          onRunTaskBatch={handleRunRegressionTaskBatch}
          onSyncTask={handleSyncRegressionTask}
          onRelinkCycles={handleRelinkRegressionTaskCycles}
          onDeleteTask={handleDeleteRegressionTask}
          onRunSingleCycle={(cycleKey) => handleEnqueue(cycleKey, 'ALL')}
          onRunSingleCase={(cycleKey, tcKey) => handleEnqueue(cycleKey, tcKey)}
          onOpenVideo={(cycle, tc) =>
            setVideoModal({ isOpen: true, cycle, testCase: tc })
          }
        />
      ) : isTaskView ? (
        <>
          <GmsTaskSummaryCards
            summary={taskSummary}
            statusFilter={statusFilter}
            onSelectStatusFilter={setStatusFilter}
          />
          <GmsTaskList
            allCycles={data?.taskAutomation?.cycles || []}
            modules={taskSummary.modules || []}
            sprints={taskSummary.sprints || []}
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            expandedCycles={expandedCycles}
            onToggleExpand={handleToggleExpand}
            onExpandAll={handleExpandAll}
            onCollapseAll={handleCollapseAll}
            syncingCycleKey={syncingCycleKey}
            lockingCycleKey={lockingCycleKey}
            enqueuingKey={enqueuingKey}
            enqueuingBatch={enqueuingBatch}
            onSyncCycle={handleSyncCycle}
            onToggleLock={handleToggleLock}
            onEnqueueCycle={(cycleKey) => handleEnqueue(cycleKey, 'ALL')}
            onEnqueueCase={(cycleKey, tcKey) => handleEnqueue(cycleKey, tcKey)}
            onEnqueueBatch={handleEnqueueBatch}
            onOpenVideo={(cycle, tc) =>
              setVideoModal({ isOpen: true, cycle, testCase: tc })
            }
            jiraUrl={config.jiraUrl}
            repoWebUrl={config.repoWebUrl}
          />
        </>
      ) : (
        <>
          <GmsRegressionSummaryCards
            summary={regressionSummary}
            statusFilter={statusFilter}
            onSelectStatusFilter={setStatusFilter}
          />
          <GmsCycleList
            allCycles={data?.cycles || []}
            modules={regressionSummary.modules || []}
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            expandedCycles={expandedCycles}
            onToggleExpand={handleToggleExpand}
            onExpandAll={handleExpandAll}
            onCollapseAll={handleCollapseAll}
            syncingCycleKey={syncingCycleKey}
            lockingCycleKey={lockingCycleKey}
            enqueuingKey={enqueuingKey}
            onSyncCycle={handleSyncCycle}
            onToggleLock={handleToggleLock}
            onEnqueueCycle={(cycleKey) => handleEnqueue(cycleKey, 'ALL')}
            onEnqueueCase={(cycleKey, tcKey) => handleEnqueue(cycleKey, tcKey)}
            onOpenVideo={(cycle, tc) =>
              setVideoModal({ isOpen: true, cycle, testCase: tc })
            }
            jiraUrl={config.jiraUrl}
            repoWebUrl={config.repoWebUrl}
          />
        </>
      )}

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

      {/* Sprint Regression Task Create / Link / Edit Modal */}
      <GmsRegressionTaskModal
        isOpen={regTaskModal.isOpen}
        mode={regTaskModal.mode}
        editingTask={regTaskModal.task}
        allCycles={data?.cycles || []}
        jiraUrl={config.jiraUrl}
        onClose={() => setRegTaskModal({ isOpen: false, mode: 'create', task: null })}
        onSuccess={handleRegressionTaskSaved}
      />

      {/* Consolidated Regression Report & Confirmed Jira Comment Modal */}
      <GmsRegressionReportModal
        isOpen={regReportModal.isOpen}
        taskId={regReportModal.taskId}
        allCycles={data?.cycles || []}
        onClose={() => setRegReportModal({ isOpen: false, taskId: null })}
        onSyncTask={(nextState) => {
          if (nextState) setData(nextState)
        }}
        onRerunSingleCase={(cycleKey, tcKey) => handleEnqueue(cycleKey, tcKey)}
        onRerunFailedCases={(taskId) =>
          handleRunRegressionTaskBatch(taskId, { mode: 'failed_cases', continueOnFail: true })
        }
        onOpenVideo={(cycle, tc) =>
          setVideoModal({ isOpen: true, cycle, testCase: tc })
        }
        onCommentPosted={(res) => {
          if (res?.state) setData(res.state)
          showToast(`Đã gửi comment báo cáo lên Jira ${res?.task?.issueKey || ''}!`)
        }}
      />
    </div>
  )
}

