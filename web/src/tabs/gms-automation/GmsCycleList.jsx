import { useMemo, useState } from 'react'
import {
  Search,
  FolderKanban,
  List,
  ChevronDown,
  ChevronRight,
  X,
  ChevronsUpDown,
} from 'lucide-react'
import GmsRegressionCard from './GmsRegressionCard.jsx'

export default function GmsCycleList({
  allCycles = [],
  modules = [],
  search = '',
  onSearchChange,
  statusFilter = 'all',
  onStatusFilterChange,
  expandedCycles = {},
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  syncingCycleKey = null,
  lockingCycleKey = null,
  enqueuingKey = null,
  onSyncCycle,
  onToggleLock,
  onEnqueueCycle,
  onEnqueueCase,
  onOpenVideo,
  jiraUrl,
  repoWebUrl,
}) {
  const [groupBy, setGroupBy] = useState('module') // 'module' | 'flat'
  const [moduleFilter, setModuleFilter] = useState('all')
  const [collapsedGroups, setCollapsedGroups] = useState({})

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allCycles.filter((cycle) => {
      if (moduleFilter !== 'all' && (cycle.moduleId || 'other') !== moduleFilter) {
        return false
      }
      if (!q) return true

      const matchCycle =
        cycle.cycleKey.toLowerCase().includes(q) ||
        (cycle.displayName || '').toLowerCase().includes(q) ||
        (cycle.name || '').toLowerCase().includes(q) ||
        (cycle.moduleLabel || '').toLowerCase().includes(q) ||
        (cycle.specFile || '').toLowerCase().includes(q) ||
        String(cycle.pipelineId || '').includes(q)
      if (matchCycle) return true

      return (cycle.cases || []).some(
        (tc) =>
          tc.key.toLowerCase().includes(q) ||
          (tc.title || '').toLowerCase().includes(q) ||
          (tc.file || '').toLowerCase().includes(q)
      )
    })
  }, [allCycles, search, moduleFilter])

  const statusCounts = useMemo(() => {
    let fail = 0
    let pass = 0
    let pending = 0
    let blocked = 0
    for (const c of baseFiltered) {
      if (c.failCount > 0) fail += 1
      if (c.totalCases > 0 && c.passCount >= c.totalCases) pass += 1
      if (c.notExecutedCount > 0 && !c.blockedReason) pending += 1
      if (c.blockedReason) blocked += 1
    }
    return { all: baseFiltered.length, fail, pass, pending, blocked }
  }, [baseFiltered])

  const filteredCycles = useMemo(() => {
    return baseFiltered.filter((cycle) => {
      if (statusFilter === 'fail') return cycle.failCount > 0
      if (statusFilter === 'pass') return cycle.totalCases > 0 && cycle.passCount >= cycle.totalCases
      if (statusFilter === 'pending') return cycle.notExecutedCount > 0 && !cycle.blockedReason
      if (statusFilter === 'blocked') return Boolean(cycle.blockedReason)
      return true
    })
  }, [baseFiltered, statusFilter])

  const groups = useMemo(() => {
    if (groupBy === 'flat') {
      return [{ id: 'all', label: 'Tất cả Regression Suites', order: 0, items: filteredCycles }]
    }
    const map = new Map()
    for (const cycle of filteredCycles) {
      const key = cycle.moduleId || 'other'
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          label: cycle.moduleLabel || 'Khác',
          order: cycle.moduleOrder ?? 99,
          items: [],
        })
      }
      map.get(key).items.push(cycle)
    }
    return [...map.values()].sort((a, b) => a.order - b.order)
  }, [filteredCycles, groupBy])

  const allExpanded =
    filteredCycles.length > 0 && filteredCycles.every((c) => Boolean(expandedCycles[c.cycleKey]))

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'all' || moduleFilter !== 'all'

  const handleResetFilters = () => {
    onSearchChange?.('')
    onStatusFilterChange?.('all')
    setModuleFilter('all')
  }

  const toggleGroupCollapse = (groupId) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  const filterPills = [
    { id: 'all', label: 'Tất cả', count: statusCounts.all },
    { id: 'fail', label: 'Có Fail', count: statusCounts.fail },
    { id: 'pass', label: '100% Pass', count: statusCounts.pass },
    { id: 'pending', label: 'Chưa chạy', count: statusCounts.pending },
    { id: 'blocked', label: 'Tạm khóa', count: statusCounts.blocked },
  ]

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-6 space-y-5">
      {/* Header Row: Title + Group switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-gray-100 dark:border-neutral-800/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
            Danh sách Regression Modules
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
            {filteredCycles.length}/{allCycles.length} suite
          </span>
        </div>

        {/* Group By segmented control */}
        <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700/70 self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setGroupBy('module')
              setCollapsedGroups({})
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              groupBy === 'module'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <FolderKanban size={13} />
            <span>Theo Module GMS</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setGroupBy('flat')
              setCollapsedGroups({})
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              groupBy === 'flat'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <List size={13} />
            <span>Danh sách phẳng</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Tìm SSD-C494, tên suite, module, file spec, mã TC..."
              className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50/70 dark:bg-neutral-800/70 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                title="Xóa từ khóa"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {modules.length > 0 && (
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
            >
              <option value="all">Tất cả Module ({allCycles.length})</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.count})
                </option>
              ))}
            </select>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <X size={13} />
              <span>Xóa lọc</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap p-0.5 rounded-lg bg-gray-100 dark:bg-neutral-800 border border-gray-200/60 dark:border-neutral-700/60 text-xs">
            {filterPills.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onStatusFilterChange?.(f.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs font-semibold'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] tabular-nums ${
                    statusFilter === f.id
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-gray-200/70 text-gray-500 dark:bg-neutral-700 dark:text-gray-400'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => (allExpanded ? onCollapseAll?.() : onExpandAll?.(filteredCycles))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-all cursor-pointer"
          >
            <ChevronsUpDown size={13} />
            <span>{allExpanded ? 'Thu gọn TC' : 'Mở rộng TC'}</span>
          </button>
        </div>
      </div>

      {/* Grouped or Flat Regression List */}
      {filteredCycles.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
            Không tìm thấy Regression suite nào khớp với bộ lọc hiện tại.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
            >
              Đặt lại toàn bộ bộ lọc
            </button>
          )}
        </div>
      ) : groupBy === 'flat' ? (
        <div className="space-y-3">
          {filteredCycles.map((cycle) => (
            <GmsRegressionCard
              key={cycle.cycleKey}
              cycle={cycle}
              showModuleBadge
              isExpanded={Boolean(expandedCycles[cycle.cycleKey])}
              isSyncing={syncingCycleKey === cycle.cycleKey}
              isLocking={lockingCycleKey === cycle.cycleKey}
              enqueuingKey={enqueuingKey}
              onToggleExpand={onToggleExpand}
              onSyncCycle={onSyncCycle}
              onToggleLock={onToggleLock}
              onEnqueueCycle={onEnqueueCycle}
              onEnqueueCase={onEnqueueCase}
              onOpenVideo={onOpenVideo}
              jiraUrl={jiraUrl}
              repoWebUrl={repoWebUrl}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isGroupCollapsed = Boolean(collapsedGroups[group.id])
            const activeItems = group.items.filter((c) => !c.isLocked && !c.blockedReason)
            const lockedCount = group.items.length - activeItems.length
            const gCases = activeItems.reduce((s, c) => s + (c.totalCases || 0), 0)
            const gPass = activeItems.reduce((s, c) => s + (c.passCount || 0), 0)
            const gFail = activeItems.reduce((s, c) => s + (c.failCount || 0), 0)
            const gPassPct = gCases > 0 ? (gPass / gCases) * 100 : 0
            const gFailPct = gCases > 0 ? (gFail / gCases) * 100 : 0

            return (
              <div
                key={group.id}
                className="rounded-2xl border border-gray-200/80 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-950/40 overflow-hidden"
              >
                {/* Collapsible Module Header */}
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(group.id)}
                  className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-gray-50/90 dark:bg-neutral-900/70 hover:bg-gray-100/80 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-gray-400 dark:text-gray-500 shrink-0">
                      {isGroupCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <FolderKanban size={14} />
                    </span>
                    <span className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
                      {group.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-neutral-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-neutral-700 tabular-nums shrink-0">
                      {group.items.length} suite
                    </span>
                    {lockedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 tabular-nums shrink-0">
                        {lockedCount} tạm khóa
                      </span>
                    )}
                  </div>

                  {/* Mini Module KPI (only active suites) */}
                  <div className="flex items-center gap-3 pl-9 sm:pl-0 shrink-0 tabular-nums">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {activeItems.length === 0 ? (
                        <span className="text-amber-600 dark:text-amber-400">Tất cả đang tạm khóa</span>
                      ) : (
                        <>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {gPass}/{gCases} Pass
                          </span>
                          {gFail > 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              {gFail} Fail
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="hidden sm:flex w-24 h-2 rounded-full bg-gray-200/80 dark:bg-neutral-800 overflow-hidden">
                      {gPassPct > 0 && (
                        <div className="h-full bg-emerald-500" style={{ width: `${gPassPct}%` }} />
                      )}
                      {gFailPct > 0 && (
                        <div className="h-full bg-red-500" style={{ width: `${gFailPct}%` }} />
                      )}
                    </div>
                  </div>
                </button>

                {!isGroupCollapsed && (
                  <div className="p-3 sm:p-3.5 space-y-2.5 border-t border-gray-200/70 dark:border-neutral-800/80">
                    {group.items.map((cycle) => (
                      <GmsRegressionCard
                        key={cycle.cycleKey}
                        cycle={cycle}
                        showModuleBadge={false}
                        isExpanded={Boolean(expandedCycles[cycle.cycleKey])}
                        isSyncing={syncingCycleKey === cycle.cycleKey}
                        isLocking={lockingCycleKey === cycle.cycleKey}
                        enqueuingKey={enqueuingKey}
                        onToggleExpand={onToggleExpand}
                        onSyncCycle={onSyncCycle}
                        onToggleLock={onToggleLock}
                        onEnqueueCycle={onEnqueueCycle}
                        onEnqueueCase={onEnqueueCase}
                        onOpenVideo={onOpenVideo}
                        jiraUrl={jiraUrl}
                        repoWebUrl={repoWebUrl}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
