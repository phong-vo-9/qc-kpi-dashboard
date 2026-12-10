import { useEffect, useState } from 'react'
import {
  Search, Bug, Filter, Layers3, Clock3, ExternalLink, RotateCcw,
  Flame, Bookmark, ShieldAlert, X, ChevronDown, ChevronUp, FolderKanban, ClipboardCheck,
} from 'lucide-react'
import { Badge, EmptyState } from '../../components/ui.jsx'
import { jiraUrl } from '../../lib/api.js'
import { statusStyle } from '../../lib/tokens.js'
import { isQcPushBug } from '../../lib/bugModules.js'
import {
  OPEN_BUG_STATUS_BUCKETS,
  SEVERITY_ORDER,
  SEVERITY_LABELS,
  severityBadgeStyle,
  formatDateDMY,
  isInActiveSprint,
  isReviewedOpenBug,
  REVIEWED_OPEN_LABEL,
} from './bug-backlog-utils.js'

const PAGE_SIZES = [10, 20, 50, 100]

const SortableTH = ({ activeField, direction, field, onSort, children, className = '' }) => (
  <th
    onClick={() => onSort(field)}
    className={`py-2.5 px-3 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors select-none ${className}`}
  >
    <div className="flex items-center gap-1">
      {children}
      <span className="text-[10px] text-gray-400">
        {activeField !== field ? '↕' : direction === 'asc' ? '▲' : '▼'}
      </span>
    </div>
  </th>
)

export default function BugBacklogTable({
  totalOpen,
  sorted,
  epicStats,
  severityStats,
  qcPushCount,
  reviewedCounts,
  scopeCounts,
  filters,
  setFilters,
  onClearFilters,
  sortField,
  sortDirection,
  onSort,
  highlightKey,
}) {
  const [expanded, setExpanded] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const {
    search,
    scopeFilter,
    reviewedFilter,
    epicFilter,
    severityFilter,
    statusFilter,
    qcPushOnly,
    highSeverityOnly,
    recentOnly,
  } = filters

  useEffect(() => {
    setPage(1)
  }, [
    search, scopeFilter, reviewedFilter, epicFilter, severityFilter, statusFilter,
    qcPushOnly, highSeverityOnly, recentOnly, pageSize, sortField, sortDirection,
  ])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const start = (page - 1) * pageSize
  const rows = sorted.slice(start, start + pageSize)

  const activeFilterCount =
    Number(Boolean(search)) +
    Number(scopeFilter !== 'all') +
    Number(reviewedFilter !== 'all') +
    Number(epicFilter !== 'all') +
    Number(severityFilter !== 'all') +
    Number(statusFilter !== 'all') +
    Number(qcPushOnly) +
    Number(highSeverityOnly) +
    Number(recentOnly)

  const hasActiveFilters = activeFilterCount > 0

  const isOverdue = (bug) => {
    if (!bug.duedate) return false
    const todayStr = new Date().toISOString().split('T')[0]
    return bug.duedate < todayStr
  }

  return (
    <section className="rounded-xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xs overflow-hidden">
      {/* Collapsible Header */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded((v) => !v) } }}
        aria-expanded={expanded}
        className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 cursor-pointer select-none hover:bg-gray-50/80 dark:hover:bg-neutral-800/40 transition-colors ${
          expanded ? 'border-b border-gray-100 dark:border-neutral-800' : ''
        }`}
      >
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Danh sách bug open
            </h3>
            <Badge className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700 dark:bg-red-500/15 dark:text-red-300 font-semibold tabular-nums">
              {sorted.length} / {totalOpen} bug
            </Badge>
            {hasActiveFilters && (
              <Badge className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 text-[11px]">
                Đang lọc ({activeFilterCount})
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {totalOpen} bug đang mở của GMS · Click Epic hoặc Severity trong bảng để lọc nhanh
          </p>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200">
          <span>{expanded ? 'Thu gọn' : 'Mở rộng'}</span>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </div>

      {expanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Integrated Filter Bar */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-7">
            <label className="block lg:col-span-2">
              <span className="flex h-5 items-center text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Tìm kiếm
              </span>
              <span className="relative mt-1 block">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="ID, summary, epic, sprint, assignee..."
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                />
              </span>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <ClipboardCheck size={13} className="text-teal-500" /> Review tồn
              </span>
              <select
                value={reviewedFilter}
                onChange={(e) => setFilters((f) => ({ ...f, reviewedFilter: e.target.value }))}
                className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
              >
                <option value="all">Tất cả ({totalOpen})</option>
                <option value="reviewed">Đã review - còn lỗi ({reviewedCounts.reviewed})</option>
                <option value="unreviewed">Chưa review ({reviewedCounts.unreviewed})</option>
              </select>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <FolderKanban size={13} className="text-emerald-500" /> Phạm vi
              </span>
              <select
                value={scopeFilter}
                onChange={(e) => setFilters((f) => ({ ...f, scopeFilter: e.target.value }))}
                className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
              >
                <option value="all">Tất cả ({totalOpen})</option>
                <option value="backlog">Chỉ Bug Backlog ({scopeCounts.backlog})</option>
                <option value="sprint">Đang trong Sprint ({scopeCounts.sprint})</option>
              </select>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <Bookmark size={13} className="text-indigo-500" /> Epic
              </span>
              <select
                value={epicFilter}
                onChange={(e) => setFilters((f) => ({ ...f, epicFilter: e.target.value }))}
                className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100 truncate"
              >
                <option value="all">Tất cả Epic ({totalOpen})</option>
                {epicStats.list.map((e) => (
                  <option key={e.key} value={e.key}>
                    [{e.key}] {e.name} ({e.count})
                  </option>
                ))}
                {epicStats.unassignedCount > 0 && (
                  <option value="__none__">Chưa gán Epic ({epicStats.unassignedCount})</option>
                )}
              </select>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <ShieldAlert size={13} className="text-red-500" /> Severity
              </span>
              <select
                value={severityFilter}
                onChange={(e) => setFilters((f) => ({ ...f, severityFilter: e.target.value, highSeverityOnly: false }))}
                className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
              >
                <option value="all">Tất cả Severity</option>
                {SEVERITY_ORDER.map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]} ({severityStats[sev] || 0})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <label className="block min-w-0">
                <span className="flex h-5 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  <Layers3 size={13} /> Trạng thái
                </span>
                <select
                  value={statusFilter}
                  onChange={(e) => setFilters((f) => ({ ...f, statusFilter: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                >
                  <option value="all">Tất cả</option>
                  <option value="__in_progress_group__">Đang xử lý</option>
                  {OPEN_BUG_STATUS_BUCKETS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <div className="block">
                <span className="flex h-5 items-center text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Push
                </span>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, qcPushOnly: !f.qcPushOnly }))}
                  title={`Lọc bug QC Push (${qcPushCount})`}
                  className={`mt-1 h-10 inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                    qcPushOnly
                      ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                      : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                  }`}
                >
                  <Flame size={14} className={qcPushOnly ? 'text-white fill-white' : 'text-amber-500 fill-amber-500'} />
                  <span className="tabular-nums">{qcPushCount}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Active Filter Chips */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 dark:border-blue-500/20 dark:bg-blue-500/10">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                <Filter size={13} /> Đang lọc ({activeFilterCount})
              </span>

              {search && (
                <Badge className="bg-white text-blue-700 shadow-2xs dark:bg-neutral-900 dark:text-blue-300">
                  <span className="truncate max-w-[180px]">Tìm: {search}</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, search: '' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {scopeFilter !== 'all' && (
                <Badge className="bg-white text-emerald-700 shadow-2xs dark:bg-neutral-900 dark:text-emerald-300">
                  <span>Phạm vi: {scopeFilter === 'backlog' ? 'Chỉ Bug Backlog' : 'Đang trong Sprint'}</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, scopeFilter: 'all' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {reviewedFilter !== 'all' && (
                <Badge className="bg-teal-50 text-teal-700 border border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30">
                  <ClipboardCheck size={11} />
                  <span>
                    {reviewedFilter === 'reviewed'
                      ? `Đã review còn lỗi (${REVIEWED_OPEN_LABEL})`
                      : 'Chưa review tồn'}
                  </span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, reviewedFilter: 'all' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {epicFilter !== 'all' && (
                <Badge className="bg-white text-indigo-700 shadow-2xs dark:bg-neutral-900 dark:text-indigo-300">
                  <Bookmark size={11} className="text-indigo-500" />
                  <span className="truncate max-w-[220px]">
                    Epic: {epicFilter === '__none__'
                      ? 'Chưa gán Epic'
                      : (epicStats.list.find((e) => e.key === epicFilter)?.name || epicFilter)}
                  </span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, epicFilter: 'all' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {highSeverityOnly && (
                <Badge className="bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300">
                  <ShieldAlert size={11} />
                  <span>Critical &amp; Major</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, highSeverityOnly: false }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {severityFilter !== 'all' && (
                <Badge className={severityBadgeStyle(severityFilter)}>
                  <ShieldAlert size={11} />
                  <span>Severity: {SEVERITY_LABELS[severityFilter] || severityFilter}</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, severityFilter: 'all' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {statusFilter !== 'all' && (
                <Badge className="bg-white text-blue-700 shadow-2xs dark:bg-neutral-900 dark:text-blue-300">
                  <span>Trạng thái: {statusFilter === '__in_progress_group__' ? 'Đang xử lý' : statusFilter}</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, statusFilter: 'all' }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {recentOnly && (
                <Badge className="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                  <span>Mới tạo (14 ngày)</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, recentOnly: false }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              {qcPushOnly && (
                <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                  <Flame size={11} className="text-amber-500 fill-amber-500" />
                  <span>QC Push</span>
                  <button type="button" onClick={() => setFilters((f) => ({ ...f, qcPushOnly: false }))} className="hover:text-red-500 ml-0.5">
                    <X size={12} />
                  </button>
                </Badge>
              )}

              <button
                type="button"
                onClick={onClearFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-gray-500 hover:bg-white hover:text-blue-600 dark:text-gray-400 dark:hover:bg-neutral-900 dark:hover:text-blue-300 transition-colors"
              >
                <RotateCcw size={12} /> Xoá tất cả
              </button>
            </div>
          )}

          {/* Table */}
          {sorted.length === 0 ? (
            <EmptyState icon={Bug} hint="Không có bug open nào khớp bộ lọc hiện tại." />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-gray-100 dark:border-neutral-800">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-900">
                    <tr className="text-left border-b border-gray-100 dark:border-neutral-800">
                      <SortableTH field="key" activeField={sortField} direction={sortDirection} onSort={onSort}>Bug ID</SortableTH>
                      <SortableTH field="summary" activeField={sortField} direction={sortDirection} onSort={onSort} className="w-[300px] min-w-[230px]">Summary</SortableTH>
                      <SortableTH field="epic" activeField={sortField} direction={sortDirection} onSort={onSort} className="w-[230px] min-w-[190px]">Epic</SortableTH>
                      <SortableTH field="severity" activeField={sortField} direction={sortDirection} onSort={onSort}>Severity</SortableTH>
                      <SortableTH field="priority" activeField={sortField} direction={sortDirection} onSort={onSort}>Priority</SortableTH>
                      <SortableTH field="status" activeField={sortField} direction={sortDirection} onSort={onSort}>Status</SortableTH>
                      <SortableTH field="sprint" activeField={sortField} direction={sortDirection} onSort={onSort}>Sprint</SortableTH>
                      <SortableTH field="assignee" activeField={sortField} direction={sortDirection} onSort={onSort}>Assignee</SortableTH>
                      <SortableTH field="created" activeField={sortField} direction={sortDirection} onSort={onSort}>Created</SortableTH>
                      <SortableTH field="duedate" activeField={sortField} direction={sortDirection} onSort={onSort}>Due date</SortableTH>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((bug) => {
                      const highlighted = bug.key === highlightKey
                      const inSprint = isInActiveSprint(bug)
                      return (
                        <tr
                          key={bug.key}
                          id={`task-${bug.key}`}
                          className={`border-b border-gray-50 dark:border-neutral-800/60 transition-all ${
                            isQcPushBug(bug)
                              ? 'bg-amber-50/40 dark:bg-amber-500/[0.03] hover:bg-amber-100/30 dark:hover:bg-amber-500/[0.06]'
                              : 'hover:bg-blue-50/50 dark:hover:bg-blue-500/5'
                          } ${highlighted ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-neutral-900 bg-blue-500/10' : ''}`}
                        >
                          <td className={`py-2.5 px-3 ${isQcPushBug(bug) ? 'border-l-[3px] border-l-amber-500 dark:border-l-amber-400 pl-2.5' : ''}`}>
                            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              {isQcPushBug(bug) && (
                                <Flame size={14} className="text-amber-500 fill-amber-500 shrink-0" title="QC Push" />
                              )}
                              <a
                                href={jiraUrl(bug.key)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                              >
                                {bug.key} <ExternalLink size={11} />
                              </a>
                              {isReviewedOpenBug(bug) && (
                                <button
                                  type="button"
                                  onClick={() => setFilters((f) => ({ ...f, reviewedFilter: f.reviewedFilter === 'reviewed' ? 'all' : 'reviewed' }))}
                                  title={`Đã review — còn lỗi (${REVIEWED_OPEN_LABEL}). Click để lọc`}
                                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/80 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 dark:hover:bg-teal-500/25 transition-colors shrink-0"
                                >
                                  <ClipboardCheck size={10} />
                                  <span>Đã review</span>
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[320px] truncate text-gray-700 dark:text-gray-200" title={bug.summary}>
                            {bug.summary}
                          </td>
                          <td className="py-2.5 px-3 max-w-[240px]">
                            {bug.epic ? (
                              <div className="flex items-center gap-1 group/epic">
                                <button
                                  type="button"
                                  onClick={() => setFilters((f) => ({ ...f, epicFilter: bug.epic }))}
                                  title={`Lọc theo Epic: [${bug.epic}] ${bug.epicName || ''}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors text-left truncate max-w-[205px]"
                                >
                                  <Bookmark size={11} className="shrink-0 text-indigo-500" />
                                  <span className="truncate">{bug.epicName || bug.epic}</span>
                                </button>
                                <a
                                  href={jiraUrl(bug.epic)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={`Mở Epic ${bug.epic} trên Jira`}
                                  className="opacity-0 group-hover/epic:opacity-100 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity p-0.5 shrink-0"
                                >
                                  <ExternalLink size={11} />
                                </a>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400 dark:text-gray-500 italic">Chưa gán</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {bug.severity && bug.severity !== 'None' ? (
                              <button
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, severityFilter: bug.severity, highSeverityOnly: false }))}
                                title={`Lọc theo Severity: ${bug.severity}`}
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold cursor-pointer hover:opacity-85 transition-opacity ${severityBadgeStyle(bug.severity)}`}
                              >
                                {bug.severity}
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400 dark:text-gray-500">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-1.5 py-0.5 rounded text-xs bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300">
                              {bug.priority || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <Badge className={statusStyle(bug.bugStatus)}>{bug.bugStatus}</Badge>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {inSprint ? (
                              <span
                                title={bug.sprint}
                                className="inline-flex items-center max-w-[140px] truncate rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                              >
                                {bug.sprint}
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400 dark:text-gray-500">
                                {bug.sprint || 'Backlog'}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">
                            {bug.assignee || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap tabular-nums">
                            {formatDateDMY(bug.created)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                            {isOverdue(bug) ? (
                              <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                                <Clock3 size={12} /> {formatDateDMY(bug.duedate)}
                              </span>
                            ) : (
                              <span className="text-gray-500 dark:text-gray-400">{formatDateDMY(bug.duedate)}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-neutral-800 text-sm">
                <label className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                  Bug / trang
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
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
                      type="button"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
                    >
                      Trước
                    </button>
                    <span className="px-3 py-1 text-gray-500 dark:text-gray-400 tabular-nums">
                      {page}/{pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                      disabled={page === pageCount}
                      className="px-3 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
