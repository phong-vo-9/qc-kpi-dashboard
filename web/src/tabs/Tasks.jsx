import { useMemo, useState, useEffect } from 'react'
import { Search, ExternalLink, Inbox, AlertTriangle, Star, RefreshCw, Zap, Bot, Table2, Clock, CheckCircle2, Circle, Users, RotateCcw } from 'lucide-react'
import TaskTimeManagement from './TaskTimeManagement.jsx'
import { Badge, EmptyState } from '../components/ui.jsx'
import { statusStyle } from '../lib/tokens.js'
import { jiraUrl } from '../lib/api.js'
import { getDevShortName, getDevDisplayName, isExcludedDev, getDevTheme } from '../lib/assignee.js'

const formatDateDMY = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return '—'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function Levels({ task, prefix, keys }) {
  const on = keys.map((k, i) => (task[k] ? i + 1 : null)).filter(Boolean)
  if (on.length === 0) return <span className="text-gray-300 dark:text-neutral-600">—</span>
  return (
    <div className="flex gap-1 justify-center">
      {on.map((n) => (
        <span key={n} className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-300">
          {prefix}{n}
        </span>
      ))}
    </div>
  )
}

const TH = ({ children, className = '' }) => (
  <th className={`py-2 px-2 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap text-[13.5px] ${className}`}>{children}</th>
)

const PAGE_SIZES = [10, 20, 50, 100]

const ENV_STYLE = {
  Dev: 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300 border border-green-100 dark:border-green-500/20',
  UAT: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-100 dark:border-sky-500/20',
  Canary: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-100 dark:border-amber-500/20',
  Staging: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 border border-violet-100 dark:border-violet-500/20',
  Production: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 border border-red-100 dark:border-red-500/20',
}

function EnvironmentBadge({ value }) {
  if (!value) return <span className="text-gray-300 dark:text-neutral-600">—</span>
  return (
    <span className={`px-1.5 py-0.5 rounded text-[13.5px] font-medium whitespace-nowrap ${ENV_STYLE[value] || 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-300'}`}>
      {value}
    </span>
  )
}

export default function Tasks({
  tasks,
  highlightKey,
  sprintAnalysis = [],
  filters = {},
  onFilterChange,
}) {
  const [activeSubTab, setActiveSubTab] = useState('list') // 'list' | 'time'
  const timeAlertCount = useMemo(() => {
    return tasks.filter((t) => t.type !== 'Bug' && (t.isOverlogged || t.isMissingPlan)).length
  }, [tasks])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortField, setSortField] = useState('default')
  const [sortDirection, setSortDirection] = useState('asc')
  const [selectedDev, setSelectedDev] = useState(null)

  const taskIssues = useMemo(() => {
    // Show Task and Support types; Bug goes to the Bugs tab
    return tasks.filter((t) => t.type !== 'Bug')
  }, [tasks])

  const activeSprintNames = useMemo(() => {
    return (sprintAnalysis || [])
      .map((s) => s.sprintName)
      .filter(Boolean)
  }, [sprintAnalysis])

  const selectedSprints = useMemo(() => {
    return (filters?.sprint || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }, [filters?.sprint])

  // Current active sprint status
  const isActiveSprint = useMemo(() => {
    if (activeSprintNames.length === 0) return false
    if (selectedSprints.length > 0) {
      return selectedSprints.some((s) => activeSprintNames.includes(s))
    }
    return (
      taskIssues.length > 0 &&
      taskIssues.every((t) => t.sprint && activeSprintNames.includes(t.sprint))
    )
  }, [selectedSprints, activeSprintNames, taskIssues])

  const activeSprintKey = useMemo(() => {
    const match = selectedSprints.find((s) => activeSprintNames.includes(s))
    if (match) return match
    const fromTasks = taskIssues.find((t) => t.sprint && activeSprintNames.includes(t.sprint))
    return fromTasks?.sprint || activeSprintNames[0] || 'active'
  }, [selectedSprints, activeSprintNames, taskIssues])

  // Tự động dọn dẹp các sprint đã kết thúc (không còn active) khỏi localStorage
  useEffect(() => {
    if (!activeSprintNames || activeSprintNames.length === 0) return
    try {
      const PREFIXES = ['qc_scope_active_', 'qc_scope_reviewed_']
      const toRemove = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key) continue
        for (const prefix of PREFIXES) {
          if (key.startsWith(prefix)) {
            const sprint = key.slice(prefix.length)
            // Nếu sprint không còn nằm trong activeSprintNames thì dọn dẹp
            if (sprint && !activeSprintNames.includes(sprint)) {
              toRemove.push(key)
            }
          }
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k))
    } catch (err) {
      console.warn('Cleanup expired sprint scope error', err)
    }
  }, [activeSprintNames])

  const [reviewedScopeKeys, setReviewedScopeKeys] = useState(() => {
    if (!activeSprintKey || activeSprintKey === 'active') return {}
    try {
      const raw = localStorage.getItem(`qc_scope_active_${activeSprintKey}`) ||
                  localStorage.getItem(`qc_scope_reviewed_${activeSprintKey}`) ||
                  sessionStorage.getItem(`qc_scope_reviewed_${activeSprintKey}`)
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    if (!activeSprintKey || activeSprintKey === 'active') {
      setReviewedScopeKeys({})
      return
    }
    try {
      const raw = localStorage.getItem(`qc_scope_active_${activeSprintKey}`) ||
                  localStorage.getItem(`qc_scope_reviewed_${activeSprintKey}`) ||
                  sessionStorage.getItem(`qc_scope_reviewed_${activeSprintKey}`)
      setReviewedScopeKeys(raw ? JSON.parse(raw) : {})
    } catch {
      setReviewedScopeKeys({})
    }
  }, [activeSprintKey])

  const updateScopeKeys = (updater) => {
    if (!activeSprintKey || activeSprintKey === 'active') return
    setReviewedScopeKeys((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      try {
        localStorage.setItem(`qc_scope_active_${activeSprintKey}`, JSON.stringify(next))
      } catch (err) {
        console.warn('localStorage error', err)
      }
      return next
    })
  }

  const toggleScope = (key) => {
    updateScopeKeys((prev) => {
      const next = { ...prev }
      if (next[key]) {
        delete next[key]
      } else {
        next[key] = true
      }
      return next
    })
  }

  const resetAllScope = () => {
    updateScopeKeys({})
  }

  const reviewedCount = useMemo(() => {
    return taskIssues.filter((t) => !!reviewedScopeKeys[t.key]).length
  }, [taskIssues, reviewedScopeKeys])

  const percentReviewed = taskIssues.length > 0 ? Math.round((reviewedCount / taskIssues.length) * 100) : 0

  // Dev Summary Statistics for Tab Task (applies according to active filters, excludes QC Thành)
  const devStats = useMemo(() => {
    const groups = new Map()

    for (const t of taskIssues) {
      const rawName = (t.assignee || '').trim()
      // Exclude QC person (Nguyễn Phú Thành) as requested
      if (!rawName || isExcludedDev(rawName)) continue

      const key = rawName
      const displayName = getDevDisplayName(rawName)
      const current = groups.get(key) || {
        key,
        fullName: displayName,
        shortName: getDevShortName(rawName),
        taskCount: 0,
        spTotal: 0,
        qcWeightTotal: 0,
        goalCount: 0,
        bugSubtaskCount: 0,
      }

      current.taskCount += 1
      current.spTotal += Number(t.storyPoints) || 0
      current.qcWeightTotal += Number(t.qcWeight) || 0
      const isGoal = (t.labels || []).some((l) => ['sprintgoal', 'sprint-goal'].includes(l.toLowerCase()))
      if (isGoal) current.goalCount += 1
      current.bugSubtaskCount += Number(t.bugCount) || 0

      groups.set(key, current)
    }

    return [...groups.values()].sort((a, b) => b.taskCount - a.taskCount || b.spTotal - a.spTotal)
  }, [taskIssues])

  const devSummaryTotals = useMemo(() => {
    return devStats.reduce(
      (acc, d) => ({
        devCount: acc.devCount + (d.key !== '__unassigned__' ? 1 : 0),
        taskCount: acc.taskCount + d.taskCount,
        spTotal: Math.round((acc.spTotal + d.spTotal) * 10) / 10,
        qcWeightTotal: Math.round((acc.qcWeightTotal + d.qcWeightTotal) * 10) / 10,
        goalCount: acc.goalCount + d.goalCount,
        bugSubtaskCount: acc.bugSubtaskCount + d.bugSubtaskCount,
      }),
      { devCount: 0, taskCount: 0, spTotal: 0, qcWeightTotal: 0, goalCount: 0, bugSubtaskCount: 0 }
    )
  }, [devStats])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = taskIssues
    if (selectedDev) {
      if (selectedDev === '__unassigned__') {
        list = list.filter((t) => !t.assignee)
      } else {
        list = list.filter((t) => (t.assignee || '').trim() === selectedDev)
      }
    }
    if (!q) return list
    return list.filter((t) =>
      t.key.toLowerCase().includes(q) ||
      (t.summary || '').toLowerCase().includes(q) ||
      (t.environment || '').toLowerCase().includes(q) ||
      (t.assignee || '').toLowerCase().includes(q) ||
      getDevShortName(t.assignee).toLowerCase().includes(q)
    )
  }, [taskIssues, selectedDev, search])

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection(field === 'enddate' || field === 'duedate' || field === 'key' || field === 'scope' || field === 'assignee' ? 'asc' : 'desc')
    }
  }

  const sorted = useMemo(() => {
    const list = [...filtered]
    if (sortField === 'default') {
      return list.sort((a, b) => {
        const aGoal = (a.labels || []).some(l => ['sprintgoal', 'sprint-goal'].includes(l.toLowerCase()))
        const bGoal = (b.labels || []).some(l => ['sprintgoal', 'sprint-goal'].includes(l.toLowerCase()))
        if (aGoal !== bGoal) return aGoal ? -1 : 1

        if (a.duedate !== b.duedate) {
          if (!a.duedate) return 1
          if (!b.duedate) return -1
          return a.duedate.localeCompare(b.duedate)
        }

        if (a.updated !== b.updated) {
          if (!a.updated) return 1
          if (!b.updated) return -1
          return b.updated.localeCompare(a.updated)
        }
        return 0
      })
    }

    return list.sort((a, b) => {
      let valA = a[sortField]
      let valB = b[sortField]

      if (sortField === 'scope') {
        valA = reviewedScopeKeys[a.key] ? 1 : 0
        valB = reviewedScopeKeys[b.key] ? 1 : 0
      } else if (sortField === 'bug') {
        valA = a.bugCount || 0
        valB = b.bugCount || 0
      } else if (sortField === 'qcWeight') {
        valA = a.qcWeight || 0
        valB = b.qcWeight || 0
      } else if (sortField === 'storyPoints') {
        valA = a.storyPoints || 0
        valB = b.storyPoints || 0
      } else if (sortField === 'assignee') {
        valA = getDevShortName(a.assignee)
        valB = getDevShortName(b.assignee)
      }

      if (valA === valB) return 0
      if (valA == null || valA === '') return 1
      if (valB == null || valB === '') return -1

      let cmp = 0
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA - valB
      } else {
        cmp = String(valA).localeCompare(String(valB))
      }
      return sortDirection === 'asc' ? cmp : -cmp
    })
  }, [filtered, sortField, sortDirection, reviewedScopeKeys])

  const allVisibleKeys = useMemo(() => sorted.map((t) => t.key), [sorted])
  const isAllChecked = allVisibleKeys.length > 0 && allVisibleKeys.every((k) => !!reviewedScopeKeys[k])
  const isSomeChecked = allVisibleKeys.some((k) => !!reviewedScopeKeys[k])

  const toggleAllVisible = () => {
    updateScopeKeys((prev) => {
      const next = { ...prev }
      if (isAllChecked) {
        allVisibleKeys.forEach((k) => delete next[k])
      } else {
        allVisibleKeys.forEach((k) => {
          next[k] = true
        })
      }
      return next
    })
  }

  useEffect(() => setPage(1), [search, pageSize, tasks, sortField, selectedDev])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const start = (page - 1) * pageSize
  const rows = sorted.slice(start, start + pageSize)

  const SortableTH = ({ field, children, className = '' }) => {
    const active = sortField === field
    return (
      <th
        onClick={() => handleSort(field)}
        className={`py-2 px-2 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors select-none text-[13.5px] ${className}`}
      >
        <div className="flex items-center gap-0.5">
          {children}
          <span className="text-[10px] text-gray-400">
            {!active ? '↕' : sortDirection === 'asc' ? '▲' : '▼'}
          </span>
        </div>
      </th>
    )
  }

  const renderLabels = (labels = []) => {
    if (!labels || labels.length === 0) return <span className="text-gray-300 dark:text-neutral-600">—</span>
    return (
      <div className="flex flex-wrap gap-1">
        {labels.map((lbl) => {
          if (['sprintgoal', 'sprint-goal'].includes(lbl.toLowerCase())) {
            return (
              <span key={lbl} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[13.5px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35">
                <Star size={10} className="fill-amber-500 text-amber-500" /> SprintGoal
              </span>
            )
          }
          if (lbl.toLowerCase() === 'regression test') {
            return (
              <span key={lbl} className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 border border-teal-100 dark:border-teal-500/20">
                Regression test
              </span>
            )
          }
          if (lbl.toLowerCase() === 'đột xuất') {
            return (
              <span key={lbl} className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-100 dark:border-rose-500/20">
                Đột xuất
              </span>
            )
          }
          return (
            <span key={lbl} className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-300">
              {lbl}
            </span>
          )
        })}
      </div>
    )
  }

  const isOverdue = (t) => {
    if (!t.enddate || !t.duedate) return false
    const todayStr = new Date().toISOString().split('T')[0]
    return t.duedate < todayStr && t.status !== 'Done' && t.status !== 'Released'
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-neutral-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('list')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeSubTab === 'list'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Table2 size={16} />
          <span>Danh sách Task</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('time')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeSubTab === 'time'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Clock size={16} />
          <span>Quản lý Time</span>
          {timeAlertCount > 0 && (
            <span
              className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                activeSubTab === 'time'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
              }`}
            >
              {timeAlertCount}
            </span>
          )}
        </button>
      </div>

      {activeSubTab === 'time' ? (
        <TaskTimeManagement tasks={tasks} highlightKey={highlightKey} />
      ) : (
        <div className="space-y-4">
          {/* Dev Task Summary Panel */}
          {devStats.length > 0 && (
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 p-4 sm:p-5 shadow-xs transition-all">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/10 to-blue-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-500/20 shadow-2xs">
                    <Users size={16} strokeWidth={2.2} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                      <span>Thống kê Dev (Assignee)</span>
                      <span className="text-[11px] font-semibold px-2 py-0.2 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border border-blue-100 dark:border-blue-500/20">
                        {devSummaryTotals.devCount} Dev
                      </span>
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Tổng hợp theo bộ lọc hiện tại · Nhấp vào thẻ Dev để lọc nhanh danh sách task
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300 font-semibold border border-gray-200/70 dark:border-neutral-700">
                    📋 {devSummaryTotals.taskCount} task
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 font-semibold border border-teal-100 dark:border-teal-500/20">
                    🎯 {devSummaryTotals.spTotal} SP
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 font-semibold border border-indigo-100 dark:border-indigo-500/20">
                    ⚖️ {devSummaryTotals.qcWeightTotal} QCW
                  </span>
                  {devSummaryTotals.goalCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-500/20">
                      🏆 {devSummaryTotals.goalCount} Goal
                    </span>
                  )}
                  {devSummaryTotals.bugSubtaskCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 font-semibold border border-rose-100 dark:border-rose-500/20">
                      🐛 {devSummaryTotals.bugSubtaskCount} Bug sub
                    </span>
                  )}
                  {selectedDev && (
                    <button
                      type="button"
                      onClick={() => setSelectedDev(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                    >
                      <RotateCcw size={12} /> Bỏ lọc Dev
                    </button>
                  )}
                </div>
              </div>

              {/* Dev Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {devStats.map((dev) => {
                  const isSelected = selectedDev === dev.key
                  const theme = getDevTheme(dev.fullName)

                  return (
                    <button
                      key={dev.key}
                      type="button"
                      onClick={() => setSelectedDev(isSelected ? null : dev.key)}
                      title={`Họ tên: ${dev.fullName}\nNhấp để ${isSelected ? 'bỏ lọc' : 'lọc theo ' + dev.fullName}`}
                      className={`group relative text-left p-3.5 rounded-xl border transition-all duration-200 cursor-pointer overflow-hidden ${
                        isSelected
                          ? theme.cardSelected
                          : `bg-white dark:bg-neutral-800/80 ${theme.cardBorder} hover:-translate-y-0.5 hover:shadow-md shadow-2xs`
                      }`}
                    >
                      {/* Left accent indicator */}
                      <div className={`absolute left-0 top-0 bottom-0 w-1 ${theme.dot}`} />

                      {/* Header of Card */}
                      <div className="flex items-center justify-between gap-2 pl-1 mb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-7 h-7 rounded-lg ${theme.avatarBg} font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs`}>
                            {dev.shortName.charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                              {dev.fullName}
                            </div>
                            <div className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                              Dev · {dev.shortName}
                            </div>
                          </div>
                        </div>

                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-xs'
                            : `${theme.badge}`
                        }`}>
                          {dev.taskCount} task{dev.taskCount !== 1 ? 's' : ''}
                        </span>
                      </div>

                      {/* Metrics 4-cell Grid */}
                      <div className="grid grid-cols-2 gap-1.5 pl-1 text-[11.5px]">
                        <div className="flex items-center justify-between px-2 py-1 rounded-md bg-teal-50/70 dark:bg-teal-500/10 border border-teal-100/60 dark:border-teal-500/20">
                          <span className="text-teal-700 dark:text-teal-300 font-medium">SP</span>
                          <span className="font-bold text-teal-800 dark:text-teal-200 tabular-nums">{dev.spTotal}</span>
                        </div>

                        <div className="flex items-center justify-between px-2 py-1 rounded-md bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100/60 dark:border-indigo-500/20">
                          <span className="text-indigo-700 dark:text-indigo-300 font-medium">QCW</span>
                          <span className="font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">{dev.qcWeightTotal}</span>
                        </div>

                        <div className={`flex items-center justify-between px-2 py-1 rounded-md border ${
                          dev.goalCount > 0
                            ? 'bg-amber-50/80 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/25 text-amber-800 dark:text-amber-200'
                            : 'bg-gray-50/80 dark:bg-neutral-800/40 border-gray-100 dark:border-neutral-800 text-gray-400 dark:text-neutral-500'
                        }`}>
                          <span className="font-medium flex items-center gap-0.5">🏆 Goal</span>
                          <span className="font-bold tabular-nums">{dev.goalCount}</span>
                        </div>

                        <div className={`flex items-center justify-between px-2 py-1 rounded-md border ${
                          dev.bugSubtaskCount > 0
                            ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/25 text-rose-800 dark:text-rose-200'
                            : 'bg-gray-50/80 dark:bg-neutral-800/40 border-gray-100 dark:border-neutral-800 text-gray-400 dark:text-neutral-500'
                        }`}>
                          <span className="font-medium flex items-center gap-0.5">🐛 Bug sub</span>
                          <span className="font-bold tabular-nums">{dev.bugSubtaskCount}</span>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Table card */}
          <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-neutral-800 shadow-sm">
      {/* Search + count */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-gray-100 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã task, summary hoặc dev…"
              className="pl-9 pr-3 py-2 w-72 max-w-full text-sm rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
          {selectedDev && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200 text-xs font-semibold">
              <Users size={12} />
              <span>Dev: <strong>{devStats.find((d) => d.key === selectedDev)?.fullName || selectedDev}</strong></span>
              <button
                type="button"
                onClick={() => setSelectedDev(null)}
                className="hover:text-blue-950 dark:hover:text-white ml-0.5 font-bold cursor-pointer"
                title="Bỏ lọc Dev"
              >
                ×
              </button>
            </span>
          )}
          {!isActiveSprint && activeSprintNames[0] && onFilterChange && (
            <button
              type="button"
              onClick={() => onFilterChange((prev) => ({ ...prev, sprint: activeSprintNames[0] }))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20 border border-blue-200/60 dark:border-blue-500/20 transition-colors cursor-pointer"
              title="Nhấp để xem Sprint Active và chốt scope"
            >
              <span>⚡ Xem Sprint Active: <strong>{activeSprintNames[0]}</strong></span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {isActiveSprint && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 text-xs">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={13} className="stroke-[2.5]" /> Scope:
              </span>
              <span className="font-bold tabular-nums text-gray-800 dark:text-gray-100">
                {reviewedCount}/{taskIssues.length}
              </span>
              <span className="text-gray-500 dark:text-gray-400 text-[11px]">
                ({percentReviewed}%)
              </span>
              <span className="text-emerald-200 dark:text-neutral-700 mx-0.5">|</span>
              <button
                type="button"
                onClick={toggleAllVisible}
                className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline cursor-pointer"
                title={isAllChecked ? 'Bỏ chọn tất cả task hiển thị' : 'Chốt tất cả task hiển thị'}
              >
                {isAllChecked ? 'Bỏ chọn hết' : 'Chốt tất cả'}
              </button>
            </div>
          )}
          <div className="text-sm text-gray-500 dark:text-gray-400">
            {sorted.length} task{sorted.length !== 1 ? 's' : ''}
          </div>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon={Inbox} hint="Không tìm thấy task nào." />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-gray-100 dark:border-neutral-800">
                  <SortableTH field="key">Task</SortableTH>
                  {isActiveSprint && (
                    <th className="py-2 px-1 text-center font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap text-[13.5px] w-12">
                      <button
                        type="button"
                        onClick={() => handleSort('scope')}
                        className="inline-flex items-center justify-center gap-0.5 hover:text-gray-800 dark:hover:text-gray-200 transition-colors select-none font-medium mx-auto"
                        title="Sắp xếp theo Scope (click để đưa task chưa chốt lên đầu)"
                      >
                        <span>Scope</span>
                        <span className="text-[9px] text-gray-400">
                          {sortField !== 'scope' ? '↕' : sortDirection === 'asc' ? '▲' : '▼'}
                        </span>
                      </button>
                    </th>
                  )}
                  <TH>Summary</TH>
                  <SortableTH field="assignee">Dev</SortableTH>
                  <SortableTH field="type">Type</SortableTH>
                  <SortableTH field="status">Status</SortableTH>
                  <TH>Q</TH>
                  <TH>Sprint</TH>
                  <SortableTH field="environment">Env</SortableTH>
                  <SortableTH field="enddate">End</SortableTH>
                  <SortableTH field="duedate">Due</SortableTH>
                  <TH className="text-center">Rev</TH>
                  <TH className="text-center">TC</TH>
                  <TH className="text-center">TD</TH>
                  <SortableTH field="storyPoints" className="text-right">SP</SortableTH>
                  <SortableTH field="qcWeight" className="text-right">Weight</SortableTH>
                  <SortableTH field="bug" className="text-right">Bug</SortableTH>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const isGoal = (t.labels || []).some(l => ['sprintgoal', 'sprint-goal'].includes(l.toLowerCase()))
                  const isDotXuat = (t.labels || []).some(l => ['độtxuất', 'đột xuất', 'dotxuat', 'dot xuat'].includes(l.toLowerCase().trim()))
                  const isRegression = (t.labels || []).some(l => ['regressiontest', 'regression test'].includes(l.toLowerCase().trim()))
                  const isAutomation = (t.labels || []).some(l => l.toLowerCase().trim() === 'automationtest')
                  const isHighlighted = t.key === highlightKey
                  
                  return (
                    <tr
                      key={t.key}
                      id={`task-${t.key}`}
                      className={`border-b border-gray-50 dark:border-neutral-800/60 transition-all ${
                        isGoal
                          ? 'bg-amber-50/60 dark:bg-amber-500/[0.04] hover:bg-amber-100/40 dark:hover:bg-amber-500/[0.08]'
                          : isDotXuat
                          ? 'bg-orange-50/45 dark:bg-orange-500/[0.03] hover:bg-orange-100/30 dark:hover:bg-orange-500/[0.06]'
                          : 'hover:bg-gray-50 dark:hover:bg-neutral-800/50'
                      } ${
                        isHighlighted ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-neutral-900 bg-blue-500/10' : ''
                      }`}
                    >
                      <td className={`py-2 px-2 ${
                        isGoal 
                          ? 'border-l-[3.5px] border-l-amber-500 dark:border-l-amber-400 pl-2.5' 
                          : isDotXuat 
                          ? 'border-l-[3.5px] border-l-orange-500 dark:border-l-orange-400 pl-2.5' 
                          : ''
                      }`}>
                        <div className="inline-flex items-center gap-1.5">
                          {isGoal && <span className="text-base select-none">🏆</span>}
                          {isDotXuat && <Zap size={13} className="text-orange-500 fill-orange-500/10 flex-shrink-0" />}
                          {isRegression && (
                            <span className="p-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex-shrink-0 inline-flex items-center justify-center border border-purple-100/80 dark:border-purple-900/45 select-none" title="Regression Test">
                              <RefreshCw size={11} className="stroke-[2.5]" />
                            </span>
                          )}
                          {isAutomation && (
                            <span className="p-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-300 flex-shrink-0 inline-flex items-center justify-center border border-cyan-100/80 dark:border-cyan-900/45 select-none" title="Automation Test">
                              <Bot size={11} className="stroke-[2.5]" />
                            </span>
                          )}
                          <a href={jiraUrl(t.key)} target="_blank" rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap text-[13.5px]">
                            {t.key} <ExternalLink size={11} />
                          </a>
                        </div>
                      </td>
                      {isActiveSprint && (
                        <td className="py-2 px-1 text-center whitespace-nowrap w-12">
                          <button
                            type="button"
                            onClick={() => toggleScope(t.key)}
                            title={reviewedScopeKeys[t.key] ? 'Scope đã chốt (click để bỏ chọn)' : 'Click để chốt scope'}
                            className="group inline-flex items-center justify-center w-6 h-6 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-all active:scale-90 cursor-pointer"
                          >
                            {reviewedScopeKeys[t.key] ? (
                              <CheckCircle2
                                size={17}
                                className="text-emerald-500 fill-emerald-100 dark:text-emerald-400 dark:fill-emerald-950/70 stroke-[2.2] transition-transform group-hover:scale-110"
                              />
                            ) : (
                              <Circle
                                size={16}
                                className="text-gray-300 dark:text-neutral-700 stroke-[1.8] group-hover:text-emerald-500 dark:group-hover:text-emerald-400 transition-colors"
                              />
                            )}
                          </button>
                        </td>
                      )}
                      <td className="py-2 px-2 max-w-[200px] truncate text-gray-700 dark:text-gray-200 text-[13.5px]" title={t.summary}>
                        {t.summary}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap text-[13.5px]">
                        {t.assignee ? (() => {
                          const devTheme = getDevTheme(t.assignee)
                          return (
                            <span
                              title={getDevDisplayName(t.assignee)}
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[12px] font-semibold ${devTheme.badge} truncate max-w-[95px] cursor-default shadow-2xs`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${devTheme.dot} shrink-0`} />
                              <span>{getDevShortName(t.assignee)}</span>
                            </span>
                          )
                        })() : (
                          <span className="text-gray-300 dark:text-neutral-600">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        {t.type === 'Support'
                          ? <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300 border border-purple-100 dark:border-purple-500/20">Support</span>
                          : <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-100 dark:border-sky-500/20">Task</span>
                        }
                      </td>
                      <td className="py-2 px-2"><Badge className={`${statusStyle(t.status)} !text-[13.5px]`}>{t.status || '—'}</Badge></td>
                      <td className="py-2 px-2 text-gray-500 dark:text-gray-400 whitespace-nowrap text-[13.5px]">{t.quarter || '—'}</td>
                      <td className="py-2 px-2 text-gray-500 dark:text-gray-400 whitespace-nowrap truncate max-w-[100px] text-[13.5px]" title={t.sprint}>{t.sprint || '—'}</td>
                      <td className="py-2 px-2"><EnvironmentBadge value={t.environment} /></td>
                      <td className="py-2 px-2 whitespace-nowrap text-[13.5px]">
                        <span className="text-gray-500 dark:text-gray-400">{formatDateDMY(t.enddate)}</span>
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap text-[13.5px]">
                        {isOverdue(t) ? (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                            <AlertTriangle size={11} /> {formatDateDMY(t.duedate)}
                          </span>
                        ) : (
                          <span className="text-gray-500 dark:text-gray-400">{formatDateDMY(t.duedate)}</span>
                        )}
                      </td>
                      <td className="py-2 px-2"><Levels task={t} prefix="R" keys={['review1', 'review2', 'review3']} /></td>
                      <td className="py-2 px-2"><Levels task={t} prefix="TC" keys={['tc1', 'tc2', 'tc3']} /></td>
                      <td className="py-2 px-2"><Levels task={t} prefix="TD" keys={['td1', 'td2', 'td3']} /></td>
                      <td className="py-2 px-2 text-right">
                        <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300 tabular-nums">{t.storyPoints || 0}</span>
                      </td>
                      <td className="py-2 px-2 text-right">
                        <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300 tabular-nums">{t.qcWeight}</span>
                      </td>
                      <td className="py-2 px-2 text-right text-[13.5px]">
                        {t.bugCount > 0
                          ? <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300 tabular-nums">{t.bugCount}</span>
                          : <span className="text-gray-300 dark:text-neutral-600 tabular-nums">0</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-gray-100 dark:border-neutral-800 text-sm">
            <label className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              Task / trang
              <select
                value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}
                className="border border-gray-200 dark:border-neutral-700 rounded-lg px-2 py-1 bg-white dark:bg-neutral-800 text-gray-800 dark:text-gray-100"
              >
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-3">
              <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                {start + 1}–{Math.min(start + pageSize, sorted.length)} / {sorted.length}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                  className="px-3 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
                >Trước</button>
                <span className="px-3 py-1 text-gray-500 dark:text-gray-400 tabular-nums">{page}/{pageCount}</span>
                <button
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page === pageCount}
                  className="px-3 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
                >Sau</button>
              </div>
            </div>
          </div>
        </>
      )}
          </div>
        </div>
      )}
    </div>
  )
}
