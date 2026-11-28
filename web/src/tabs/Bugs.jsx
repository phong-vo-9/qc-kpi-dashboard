import { useMemo, useState, useEffect } from 'react'
import { Search, ExternalLink, Inbox, AlertTriangle, Bug, CalendarOff, ChevronDown, Flame, RotateCcw, Users } from 'lucide-react'
import { Badge, EmptyState, Panel, Stat } from '../components/ui.jsx'
import { statusStyle } from '../lib/tokens.js'
import { jiraUrl } from '../lib/api.js'
import { isQcPushBug } from '../lib/bugModules.js'
import { compareSprints } from '../lib/sprints.js'
import { getDevShortName, getDevDisplayName, isExcludedDev, getDevTheme } from '../lib/assignee.js'

export function QcPushBadge({ className = '', showText = false }) {
  return (
    <span
      title="QC Push (Bug có label QC Push)"
      className={`inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/30 shrink-0 shadow-2xs ${className}`}
    >
      <Flame size={12} className="text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400" />
      {showText && <span className="ml-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">QC Push</span>}
    </span>
  )
}

const formatDateDMY = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return '—'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

const TH = ({ children, className = '' }) => (
  <th className={`py-2 px-3 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap ${className}`}>{children}</th>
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

const isFixedBug = (bug) => ['done', 'released'].includes(String(bug.status || '').trim().toLowerCase())

export function GmsSprintStatsPanel({ bugs }) {
  const [sprintsExpanded, setSprintsExpanded] = useState(false)
  const sprintStats = useMemo(() => {
    const grouped = new Map()
    for (const bug of bugs) {
      const sprint = String(bug.sprint || '').trim()
      // GMS is a sprint prefix, not a project/module label.
      if (!/^GMS(?:\s|$)/i.test(sprint)) continue
      const current = grouped.get(sprint) || { sprint, total: 0, fixed: 0 }
      current.total += 1
      if (isFixedBug(bug)) current.fixed += 1
      grouped.set(sprint, current)
    }
    return [...grouped.values()]
      .map((item) => ({ ...item, open: item.total - item.fixed, rate: item.total ? Math.round((item.fixed / item.total) * 100) : 0 }))
      .sort((a, b) => compareSprints(a.sprint, b.sprint))
  }, [bugs])

  const totals = useMemo(() => sprintStats.reduce(
    (acc, item) => ({ total: acc.total + item.total, fixed: acc.fixed + item.fixed }),
    { total: 0, fixed: 0 }
  ), [sprintStats])
  const overallRate = totals.total ? Math.round((totals.fixed / totals.total) * 100) : 0

  return (
    <Panel
      title="Bug GMS đã fix theo Sprint"
      right={(
        <Badge className="bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
          {sprintStats.length} sprint
        </Badge>
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2.5 dark:border-indigo-500/20 dark:bg-indigo-500/5">
          <div>
            <div className="text-sm font-medium text-indigo-900 dark:text-indigo-200">Tiến độ fix GMS</div>
            <div className="text-xs text-indigo-700/70 dark:text-indigo-300/70">Chỉ các sprint GMS có bug được assign cho bạn trong bộ lọc hiện tại</div>
          </div>
          <div className="flex items-baseline gap-1.5 text-indigo-900 dark:text-indigo-100">
            <span className="text-2xl font-bold tabular-nums">{overallRate}%</span>
            <span className="text-xs text-indigo-700/70 dark:text-indigo-300/70">đã fix</span>
          </div>
        </div>

        {sprintStats.length === 0 ? (
          <EmptyState icon={Bug} title="Chưa có sprint GMS" hint="Hãy chọn bộ lọc có bug GMS được assign cho bạn." />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-neutral-800/70">
                <div className="text-[11px] text-gray-500 dark:text-gray-400">Tổng bug</div>
                <div className="text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{totals.total}</div>
              </div>
              <div className="rounded-lg bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
                <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">Đã fix</div>
                <div className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{totals.fixed}</div>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2 dark:bg-amber-500/10">
                <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80">Còn lại</div>
                <div className="text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{totals.total - totals.fixed}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSprintsExpanded((expanded) => !expanded)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-300 dark:hover:text-indigo-200"
              aria-expanded={sprintsExpanded}
            >
              {sprintsExpanded ? 'Ẩn chi tiết sprint' : 'Xem chi tiết từng sprint'}
              <ChevronDown size={14} className={`transition-transform ${sprintsExpanded ? 'rotate-180' : ''}`} />
            </button>

            {sprintsExpanded && <div className="grid gap-2.5 md:grid-cols-2">
              {sprintStats.map((item) => (
                <div key={item.sprint} className="rounded-lg border border-gray-100 px-3 py-2.5 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium text-gray-700 dark:text-gray-200" title={item.sprint}>{item.sprint}</span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{item.rate}%</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-500" style={{ width: `${item.rate}%` }} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                    <span><strong className="font-semibold text-emerald-600 dark:text-emerald-400">{item.fixed}</strong> đã fix</span>
                    <span>{item.open} còn lại / {item.total} bug</span>
                  </div>
                </div>
              ))}
            </div>}
          </>
        )}
      </div>
    </Panel>
  )
}

function LateReportCard({ title, icon: Icon, count, tasks, onNavigate, colorClass }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className="p-4 bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-neutral-800 shadow-sm hover:shadow-md transition-all">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${colorClass}`}>
            <Icon size={18} />
          </span>
          <span className="font-medium text-sm text-gray-700 dark:text-gray-200">{title}</span>
        </div>
        <div className="text-2xl font-bold text-gray-900 dark:text-gray-50 tabular-nums">{count}</div>
      </div>
      {count > 0 && (
        <div className="mt-2">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            {expanded ? 'Ẩn danh sách' : 'Xem danh sách'}
          </button>
          {expanded && (
            <ul className="mt-2 max-h-40 overflow-y-auto space-y-1.5 divide-y divide-gray-100 dark:divide-neutral-800 text-xs">
              {tasks.map((t) => (
                <li key={t.key} className="pt-1.5 first:pt-0 flex items-center justify-between gap-2">
                  <span className="text-gray-600 dark:text-gray-400 truncate max-w-[200px] sm:max-w-md" title={t.summary}>
                    <span className="font-semibold text-gray-800 dark:text-gray-200">{t.key}</span>
                    {isQcPushBug(t) && (
                      <Flame size={12} className="inline ml-1 text-amber-500 fill-amber-500 align-text-bottom" title="QC Push" />
                    )}
                    : {t.summary}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onNavigate(t.key)}
                      className="text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 font-medium"
                    >
                      Xem
                    </button>
                    <a href={jiraUrl(t.key)} target="_blank" rel="noreferrer" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

const normalizePersonName = (value) => String(value || '')
  .trim()
  .toLocaleLowerCase('vi')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ')

const isReporterCurrentUser = (reporter, currentUser) => {
  const normalizedReporter = normalizePersonName(reporter)
  const normalizedUser = normalizePersonName(currentUser)
  if (!normalizedReporter || !normalizedUser) return false
  if (normalizedReporter === normalizedUser) return true

  // Jira may expose the configured account as an email while the issue field
  // contains the display name (for example, "phuthanh.nguyen" vs "Nguyễn Phú Thành (QC)").
  const emailLocalPart = normalizedUser.split('@')[0]
  const emailTokens = emailLocalPart.split(/[._-]+/).filter((token) => token.length >= 3)
  if (!normalizedUser.includes('@') || emailTokens.length === 0) return false
  const reporterCompact = normalizedReporter.replace(/[^a-z0-9]/g, '')
  return emailTokens.every((token) => reporterCompact.includes(token))
}

export default function Bugs({ tasks, highlightKey, onNavigateToTask, currentUser = '' }) {
  const [search, setSearch] = useState('')
  const [showMyBugs, setShowMyBugs] = useState(false)
  const [showQcPush, setShowQcPush] = useState(false)
  const [selectedDev, setSelectedDev] = useState(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortField, setSortField] = useState('key')
  const [sortDirection, setSortDirection] = useState('desc')

  // Filter tasks to only include bugs
  const bugs = useMemo(() => {
    return tasks.filter((x) => x.type === 'Bug')
  }, [tasks])

  // Dev Bug Statistics (applies according to active filters, excludes QC Thành)
  const devBugStats = useMemo(() => {
    const groups = new Map()

    for (const b of bugs) {
      const rawName = (b.assignee || '').trim()
      // Exclude QC person (Nguyễn Phú Thành) as requested
      if (!rawName || isExcludedDev(rawName)) continue

      const key = rawName
      const displayName = getDevDisplayName(rawName)
      const current = groups.get(key) || {
        key,
        fullName: displayName,
        shortName: getDevShortName(rawName),
        bugCount: 0,
        spTotal: 0,
        qcWeightTotal: 0,
      }

      current.bugCount += 1
      current.spTotal += Number(b.storyPoints) || 0
      current.qcWeightTotal += Number(b.qcWeight) || 0

      groups.set(key, current)
    }

    return [...groups.values()].sort((a, b) => b.bugCount - a.bugCount || b.qcWeightTotal - a.qcWeightTotal)
  }, [bugs])

  const devBugTotals = useMemo(() => {
    return devBugStats.reduce(
      (acc, d) => ({
        devCount: acc.devCount + (d.key !== '__unassigned__' ? 1 : 0),
        bugCount: acc.bugCount + d.bugCount,
        spTotal: Math.round((acc.spTotal + d.spTotal) * 10) / 10,
        qcWeightTotal: Math.round((acc.qcWeightTotal + d.qcWeightTotal) * 10) / 10,
      }),
      { devCount: 0, bugCount: 0, spTotal: 0, qcWeightTotal: 0 }
    )
  }, [devBugStats])

  const myBugCount = useMemo(() => {
    return bugs.filter((bug) => isReporterCurrentUser(bug.reporter, currentUser)).length
  }, [bugs, currentUser])

  const qcPushBugCount = useMemo(() => {
    return bugs.filter(isQcPushBug).length
  }, [bugs])

  const dueDateWarnings = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0]
    const isDone = (x) => x.status === 'Done' || x.status === 'Released'
    const missingEnd = bugs.filter((x) => !x.enddate)
    const overdueEnd = bugs.filter((x) => x.enddate && x.enddate < todayStr && !isDone(x))
    // A Due date is checked only when End date exists.
    const missingDue = bugs.filter((x) => x.enddate && !x.duedate)
    const overdueDue = bugs.filter((x) => x.enddate && x.duedate && x.duedate < todayStr && !isDone(x))
    return { missingEnd, overdueEnd, missingDue, overdueDue }
  }, [bugs])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    let source = bugs
    if (showMyBugs) {
      source = source.filter((bug) => isReporterCurrentUser(bug.reporter, currentUser))
    }
    if (showQcPush) {
      source = source.filter(isQcPushBug)
    }
    if (selectedDev) {
      if (selectedDev === '__unassigned__') {
        source = source.filter((b) => !b.assignee)
      } else {
        source = source.filter((b) => (b.assignee || '').trim() === selectedDev)
      }
    }
    if (!q) return source
    return source.filter((t) =>
      t.key.toLowerCase().includes(q) ||
      (t.summary || '').toLowerCase().includes(q) ||
      (t.assignee || '').toLowerCase().includes(q) ||
      getDevShortName(t.assignee).toLowerCase().includes(q)
    )
  }, [bugs, currentUser, search, showMyBugs, showQcPush, selectedDev])

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection(field === 'duedate' || field === 'key' || field === 'assignee' ? 'asc' : 'desc')
    }
  }

  const sorted = useMemo(() => {
    const list = [...filtered]
    return list.sort((a, b) => {
      let valA = a[sortField]
      let valB = b[sortField]

      if (sortField === 'storyPoints') {
        valA = a.storyPoints || 0
        valB = b.storyPoints || 0
      } else if (sortField === 'qcWeight') {
        valA = a.qcWeight || 0
        valB = b.qcWeight || 0
      } else if (sortField === 'qcPush') {
        valA = isQcPushBug(a) ? 1 : 0
        valB = isQcPushBug(b) ? 1 : 0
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
  }, [filtered, sortField, sortDirection])

  useEffect(() => setPage(1), [search, pageSize, bugs, sortField, showMyBugs, showQcPush, currentUser, selectedDev])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const start = (page - 1) * pageSize
  const rows = sorted.slice(start, start + pageSize)

  // Calculate Bug statistics (Total Bug, by Status, by Priority, by Project)
  const stats = useMemo(() => {
    const statusCounts = {}
    const priorityCounts = {}
    const projectCounts = {}

    bugs.forEach((b) => {
      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1
      priorityCounts[b.priority] = (priorityCounts[b.priority] || 0) + 1
      projectCounts[b.project] = (projectCounts[b.project] || 0) + 1
    })

    return {
      total: bugs.length,
      status: Object.entries(statusCounts).map(([k, v]) => ({ name: k, count: v })),
      priority: Object.entries(priorityCounts).map(([k, v]) => ({ name: k, count: v })),
      project: Object.entries(projectCounts).map(([k, v]) => ({ name: k, count: v })),
    }
  }, [bugs])

  const SortableTH = ({ field, children, className = '' }) => {
    const active = sortField === field
    return (
      <th
        onClick={() => handleSort(field)}
        className={`py-2 px-3 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors select-none ${className}`}
      >
        <div className="flex items-center gap-1">
          {children}
          <span className="text-[10px] text-gray-400">
            {!active ? '↕' : sortDirection === 'asc' ? '▲' : '▼'}
          </span>
        </div>
      </th>
    )
  }

  const isOverdue = (t) => {
    if (!t.enddate || !t.duedate) return false
    const todayStr = new Date().toISOString().split('T')[0]
    return t.duedate < todayStr && t.status !== 'Done' && t.status !== 'Released'
  }

  return (
    <div className="space-y-6">
      <GmsSprintStatsPanel bugs={bugs} />

      <Panel title="Cảnh báo ngày hạn" right={<AlertTriangle size={16} className="text-gray-400" />}>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
          <LateReportCard
            title="Thiếu End date"
            icon={CalendarOff}
            count={dueDateWarnings.missingEnd.length}
            tasks={dueDateWarnings.missingEnd}
            onNavigate={onNavigateToTask}
            colorClass="bg-slate-50 text-slate-600 dark:bg-slate-500/15 dark:text-slate-400"
          />
          <LateReportCard
            title="Trễ End date"
            icon={AlertTriangle}
            count={dueDateWarnings.overdueEnd.length}
            tasks={dueDateWarnings.overdueEnd}
            onNavigate={onNavigateToTask}
            colorClass="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
          />
          <LateReportCard
            title="Thiếu Due date"
            icon={CalendarOff}
            count={dueDateWarnings.missingDue.length}
            tasks={dueDateWarnings.missingDue}
            onNavigate={onNavigateToTask}
            colorClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
          />
          <LateReportCard
            title="Trễ Due date"
            icon={AlertTriangle}
            count={dueDateWarnings.overdueDue.length}
            tasks={dueDateWarnings.overdueDue}
            onNavigate={onNavigateToTask}
            colorClass="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
          />
        </div>
      </Panel>

      {/* KPI Cards for Bugs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 flex items-center gap-4 transition-shadow hover:shadow-md">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
            <Bug size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-gray-500 dark:text-gray-400">Tổng số Bug (Type)</div>
            <div className="text-3xl font-bold text-gray-900 dark:text-gray-50 tabular-nums">{stats.total}</div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => setShowMyBugs((active) => !active)}
                disabled={!currentUser}
                aria-pressed={showMyBugs}
                title="Lọc danh sách theo các bug do tôi report"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${showMyBugs
                  ? 'border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200 shadow-xs'
                  : 'border-gray-200 bg-gray-50 text-gray-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-300 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                  }`}
              >
                <span>Tôi report</span>
                <span className="rounded-full bg-white/80 px-1.5 py-0.2 tabular-nums dark:bg-neutral-900/70">{myBugCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowQcPush((active) => !active)}
                aria-pressed={showQcPush}
                title="Lọc danh sách theo bug QC Push"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${showQcPush
                  ? 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200 shadow-xs ring-1 ring-amber-400/40'
                  : 'border-gray-200 bg-gray-50 text-gray-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-300 dark:hover:border-amber-500/40 dark:hover:bg-amber-500/10 dark:hover:text-amber-300'
                  }`}
              >
                <Flame size={12} className={showQcPush ? 'text-amber-600 fill-amber-600 dark:text-amber-300' : 'text-amber-500 fill-amber-500'} />
                <span>QC Push</span>
                <span className="rounded-full bg-white/80 px-1.5 py-0.2 tabular-nums dark:bg-neutral-900/70">{qcPushBugCount}</span>
              </button>
            </div>
          </div>
        </div>

        <Panel title="Bug theo Status" className="md:col-span-1">
          <div className="flex flex-wrap gap-1.5 mt-1">
            {stats.status.length === 0 && <span className="text-xs text-gray-400">Không có dữ liệu</span>}
            {stats.status.map((s) => (
              <Badge key={s.name} className={statusStyle(s.name)}>
                {s.name}: {s.count}
              </Badge>
            ))}
          </div>
        </Panel>

        <Panel title="Bug theo Priority" className="md:col-span-1">
          <div className="flex flex-wrap gap-1.5 mt-1">
            {stats.priority.length === 0 && <span className="text-xs text-gray-400">Không có dữ liệu</span>}
            {stats.priority.map((p) => (
              <Badge key={p.name} className="bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300 border border-slate-200 dark:border-neutral-700">
                {p.name}: {p.count}
              </Badge>
            ))}
          </div>
        </Panel>

        <Panel title="Bug theo Project" className="md:col-span-1">
          <div className="flex flex-wrap gap-1.5 mt-1">
            {stats.project.length === 0 && <span className="text-xs text-gray-400">Không có dữ liệu</span>}
            {stats.project.map((pr) => (
              <Badge key={pr.name} className="bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 border border-blue-100 dark:border-blue-500/20">
                {pr.name}: {pr.count}
              </Badge>
            ))}
          </div>
        </Panel>
      </div>

      {/* Dev Bug Summary Panel */}
      {devBugStats.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 p-4 sm:p-5 shadow-xs transition-all">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-500/10 to-amber-500/15 text-red-600 dark:text-red-400 flex items-center justify-center border border-red-100 dark:border-red-500/20 shadow-2xs">
                <Users size={16} strokeWidth={2.2} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                  <span>Thống kê Bug theo Dev (Assignee)</span>
                  <span className="text-[11px] font-semibold px-2 py-0.2 rounded-full bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 border border-red-100 dark:border-red-500/20">
                    {devBugTotals.devCount} Dev
                  </span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Tổng hợp theo bộ lọc hiện tại · Nhấp vào thẻ Dev để lọc nhanh danh sách bug
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 font-semibold border border-red-100 dark:border-red-500/20">
                🐛 {devBugTotals.bugCount} Bug
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 font-semibold border border-teal-100 dark:border-teal-500/20">
                🎯 {devBugTotals.spTotal} SP
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 font-semibold border border-indigo-100 dark:border-indigo-500/20">
                ⚖️ {devBugTotals.qcWeightTotal} QCW
              </span>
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
            {devBugStats.map((dev) => {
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
                        <div className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate group-hover:text-red-600 dark:group-hover:text-red-400">
                          {dev.fullName}
                        </div>
                        <div className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                          Dev · {dev.shortName}
                        </div>
                      </div>
                    </div>

                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isSelected
                        ? 'bg-red-600 text-white shadow-xs'
                        : `${theme.badge}`
                    }`}>
                      {dev.bugCount} bug{dev.bugCount !== 1 ? 's' : ''}
                    </span>
                  </div>

                  {/* Metrics 2-cell Grid */}
                  <div className="grid grid-cols-2 gap-2 pl-1 text-[11.5px]">
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-teal-50/70 dark:bg-teal-500/10 border border-teal-100/60 dark:border-teal-500/20">
                      <span className="text-teal-700 dark:text-teal-300 font-medium">SP</span>
                      <span className="font-bold text-teal-800 dark:text-teal-200 tabular-nums">{dev.spTotal}</span>
                    </div>

                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100/60 dark:border-indigo-500/20">
                      <span className="text-indigo-700 dark:text-indigo-300 font-medium">QCW</span>
                      <span className="font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">{dev.qcWeightTotal}</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Bug Table */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-neutral-800 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-gray-100 dark:border-neutral-800">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã Bug, summary hoặc dev…"
              className="pl-9 pr-3 py-2 w-72 max-w-full text-sm rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMyBugs((active) => !active)}
              disabled={!currentUser}
              aria-pressed={showMyBugs}
              title={currentUser ? `Lọc các bug do ${currentUser} report` : 'Chưa cấu hình tên người dùng Jira'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${showMyBugs
                ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20'
                }`}
            >
              <Bug size={15} />
              Bug tôi report ({myBugCount})
            </button>

            <button
              type="button"
              onClick={() => setShowQcPush((active) => !active)}
              aria-pressed={showQcPush}
              title="Lọc các bug có label QC Push"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-all shadow-xs ${showQcPush
                ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600 shadow-sm ring-2 ring-amber-500/30'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20'
                }`}
            >
              <Flame size={15} className={showQcPush ? 'text-white fill-white' : 'text-amber-500 fill-amber-500'} />
              <span>QC Push ({qcPushBugCount})</span>
            </button>

            {(showMyBugs || showQcPush || selectedDev || search) && (
              <button
                type="button"
                onClick={() => {
                  setShowMyBugs(false)
                  setShowQcPush(false)
                  setSelectedDev(null)
                  setSearch('')
                }}
                title="Xóa tất cả bộ lọc tìm kiếm và nhanh"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 px-2.5 py-2 text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-neutral-800 dark:hover:text-gray-200 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                Bỏ lọc
              </button>
            )}

            <div className="text-sm text-gray-500 dark:text-gray-400 tabular-nums">
              {sorted.length} bug{sorted.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>

        {(showMyBugs || showQcPush || selectedDev) && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-amber-50/40 dark:bg-amber-500/5 border-b border-amber-100/60 dark:border-amber-500/10 text-xs text-gray-600 dark:text-gray-300">
            <span className="font-medium text-gray-500 dark:text-gray-400">Đang lọc theo:</span>
            {selectedDev && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200 text-xs font-semibold">
                <Users size={12} />
                <span>Dev: <strong>{devBugStats.find((d) => d.key === selectedDev)?.fullName || selectedDev}</strong></span>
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
            {showQcPush && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 font-medium">
                <Flame size={12} className="text-amber-600 fill-amber-600 dark:text-amber-400" /> Label QC Push
                <button
                  type="button"
                  onClick={() => setShowQcPush(false)}
                  className="hover:text-amber-950 dark:hover:text-white ml-0.5 font-bold cursor-pointer"
                  title="Bỏ lọc QC Push"
                >
                  ×
                </button>
              </span>
            )}
            {showMyBugs && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200 font-medium">
                <Bug size={12} /> Bug tôi report
                <button
                  type="button"
                  onClick={() => setShowMyBugs(false)}
                  className="hover:text-blue-950 dark:hover:text-white ml-0.5 font-bold cursor-pointer"
                  title="Bỏ lọc Bug tôi report"
                >
                  ×
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setShowQcPush(false)
                setShowMyBugs(false)
                setSelectedDev(null)
              }}
              className="ml-auto text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Hiển thị tất cả
            </button>
          </div>
        )}

        {sorted.length === 0 ? (
          <EmptyState icon={Inbox} hint="Không tìm thấy bug nào." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-gray-100 dark:border-neutral-800">
                    <SortableTH field="key">Bug ID</SortableTH>
                    <TH className="w-[260px] max-w-[260px]">Summary</TH>
                    <SortableTH field="status">Status</SortableTH>
                    <SortableTH field="assignee">Dev</SortableTH>
                    <SortableTH field="environment">Env</SortableTH>
                    <SortableTH field="storyPoints" className="text-right">SP</SortableTH>
                    <SortableTH field="qcWeight" className="text-right">Weight</SortableTH>
                    <SortableTH field="project">Project</SortableTH>
                    <SortableTH field="reporter">Reporter</SortableTH>
                    <SortableTH field="linkedTask">Linked Task</SortableTH>
                    <SortableTH field="created">Created</SortableTH>
                    <SortableTH field="duedate">Due date</SortableTH>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const isHighlighted = t.key === highlightKey
                    const isQcPush = isQcPushBug(t)
                    return (
                      <tr
                        key={t.key}
                        id={`task-${t.key}`}
                        className={`border-b border-gray-50 dark:border-neutral-800/60 transition-all ${
                          isQcPush
                            ? 'bg-amber-50/40 dark:bg-amber-500/[0.03] hover:bg-amber-100/30 dark:hover:bg-amber-500/[0.06]'
                            : 'hover:bg-gray-50 dark:hover:bg-neutral-800/50'
                        } ${
                          isHighlighted ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-neutral-900 bg-blue-500/10' : ''
                        }`}
                      >
                        <td className={`py-2 px-3 ${
                          isQcPush ? 'border-l-[3.5px] border-l-amber-500 dark:border-l-amber-400 pl-2.5' : ''
                        }`}>
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            {isQcPush && (
                              <Flame size={15} className="text-amber-500 fill-amber-500 shrink-0" title="QC Push" />
                            )}
                            <a href={jiraUrl(t.key)} target="_blank" rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">
                              {t.key} <ExternalLink size={12} />
                            </a>
                          </div>
                        </td>
                        <td className="py-2 px-3 w-[260px] max-w-[260px] truncate text-gray-700 dark:text-gray-200" title={t.summary}>{t.summary}</td>
                        <td className="py-2 px-3"><Badge className={statusStyle(t.status)}>{t.status || '—'}</Badge></td>
                        <td className="py-2 px-3 whitespace-nowrap text-[13.5px]">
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
                        <td className="py-2 px-3"><EnvironmentBadge value={t.environment} /></td>
                        <td className="py-2 px-3 text-right">
                          <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300 tabular-nums">
                            {t.storyPoints || 0}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <span className="px-1.5 py-0.5 rounded text-[13.5px] font-medium bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300 tabular-nums">
                            {t.qcWeight || 0}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{t.project || '—'}</td>
                        <td className="py-2 px-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{t.reporter || '—'}</td>
                        <td className="py-2 px-3">
                          {t.linkedTask ? (
                            <a href={jiraUrl(t.linkedTask)} target="_blank" rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">
                              {t.linkedTask} <ExternalLink size={10} />
                            </a>
                          ) : (
                            <span className="text-gray-300 dark:text-neutral-600">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">{formatDateDMY(t.created)}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {isOverdue(t) ? (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                              <AlertTriangle size={12} /> {formatDateDMY(t.duedate)}
                            </span>
                          ) : (
                            <span className="text-gray-500 dark:text-gray-400">{formatDateDMY(t.duedate)}</span>
                          )}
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
                Bug / trang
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
  )
}
