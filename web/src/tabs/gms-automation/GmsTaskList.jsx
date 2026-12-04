import { useEffect, useMemo, useState } from 'react'
import {
  Search,
  FolderKanban,
  Calendar,
  List,
  ChevronDown,
  ChevronRight,
  X,
  ChevronsUpDown,
  Check,
  Minus,
  ListPlus,
  Loader2,
} from 'lucide-react'
import GmsTaskCard from './GmsTaskCard.jsx'

function isCycleSelectable(cycle) {
  return Boolean(cycle?.ciReady) && !cycle?.blockedReason && !cycle?.activeQueueItem
}

function getSelectDisabledReason(cycle) {
  if (!cycle?.ciReady) return 'Chờ port script CI PROD'
  if (cycle?.blockedReason) return cycle.blockedReason
  if (cycle?.activeQueueItem) return 'Task này đang có lượt chạy trong hàng chờ'
  return ''
}

function TriCheckbox({
  checked = false,
  indeterminate = false,
  disabled = false,
  onClick,
  ariaLabel,
  title,
}) {
  const isActive = checked || indeterminate
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-all ${
        disabled
          ? 'border-gray-200 dark:border-neutral-700 bg-gray-100 dark:bg-neutral-800/80 text-gray-300 dark:text-neutral-600 cursor-not-allowed'
          : isActive
          ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700 cursor-pointer'
          : 'border-gray-300 dark:border-neutral-600 bg-white dark:bg-neutral-900 hover:border-emerald-500 dark:hover:border-emerald-500 cursor-pointer'
      }`}
    >
      {indeterminate ? (
        <Minus size={12} strokeWidth={3} />
      ) : checked ? (
        <Check size={12} strokeWidth={3} />
      ) : null}
    </button>
  )
}

function parseSprintSortScore(sprintName = '') {
  // Parse "GMS 20/10/2026 - 02/11/2026" -> start date timestamp for descending sort
  const m = String(sprintName || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (!m) return 0
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() || 0
}

export default function GmsTaskList({
  allCycles = [],
  modules = [],
  sprints = [],
  search = '',
  onSearchChange,
  statusFilter = 'all',
  onStatusFilterChange,
  expandedCycles = {},
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  syncingCycleKey = null,
  enqueuingKey = null,
  enqueuingBatch = false,
  onSyncCycle,
  onEnqueueCycle,
  onEnqueueCase,
  onEnqueueBatch,
  onOpenVideo,
  jiraUrl,
  repoWebUrl,
}) {
  // Default grouping: by GMS Module (as requested)
  const [groupBy, setGroupBy] = useState('module') // 'module' | 'sprint' | 'flat'
  const [moduleFilter, setModuleFilter] = useState('all')
  const [sprintFilter, setSprintFilter] = useState('all')
  const [collapsedGroups, setCollapsedGroups] = useState({})
  const [selectedKeys, setSelectedKeys] = useState([])

  // Automatically remove any task that is no longer selectable (e.g. just entered queue)
  useEffect(() => {
    const selectableSet = new Set(allCycles.filter(isCycleSelectable).map((c) => c.cycleKey))
    setSelectedKeys((prev) => {
      if (prev.length === 0) return prev
      const next = prev.filter((k) => selectableSet.has(k))
      return next.length === prev.length ? prev : next
    })
  }, [allCycles])

  // Filter by search + module + sprint first (to calculate accurate status pill counts)
  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allCycles.filter((cycle) => {
      if (moduleFilter !== 'all' && (cycle.moduleId || 'other') !== moduleFilter) {
        return false
      }
      if (sprintFilter !== 'all') {
        const sp = cycle.taskInfo?.sprint || 'Chưa gắn Sprint'
        if (sp !== sprintFilter) return false
      }
      if (!q) return true

      const matchTask =
        cycle.cycleKey.toLowerCase().includes(q) ||
        (cycle.name || '').toLowerCase().includes(q) ||
        (cycle.primaryTaskKey || '').toLowerCase().includes(q) ||
        (cycle.taskInfo?.summary || '').toLowerCase().includes(q) ||
        (cycle.moduleLabel || '').toLowerCase().includes(q) ||
        (cycle.specFile || '').toLowerCase().includes(q) ||
        String(cycle.pipelineId || '').includes(q) ||
        (cycle.taskKeys || []).some((tk) => tk.toLowerCase().includes(q))

      if (matchTask) return true

      return (cycle.cases || []).some(
        (tc) =>
          tc.key.toLowerCase().includes(q) ||
          (tc.title || '').toLowerCase().includes(q) ||
          (tc.file || '').toLowerCase().includes(q)
      )
    })
  }, [allCycles, search, moduleFilter, sprintFilter])

  // Status counts for filter pills
  const statusCounts = useMemo(() => {
    let fail = 0
    let blocked = 0
    let pass = 0
    let pending = 0
    for (const c of baseFiltered) {
      if (c.failCount > 0) fail += 1
      if ((c.blockedCount || 0) > 0) blocked += 1
      if (c.totalCases > 0 && c.passCount >= c.totalCases) pass += 1
      if (c.notExecutedCount > 0 || c.totalCases === 0) pending += 1
    }
    return { all: baseFiltered.length, fail, blocked, pass, pending }
  }, [baseFiltered])

  // Apply status filter
  const filteredCycles = useMemo(() => {
    return baseFiltered.filter((cycle) => {
      if (statusFilter === 'fail') return cycle.failCount > 0
      if (statusFilter === 'blocked') return (cycle.blockedCount || 0) > 0
      if (statusFilter === 'pass') return cycle.totalCases > 0 && cycle.passCount >= cycle.totalCases
      if (statusFilter === 'pending') return cycle.notExecutedCount > 0 || cycle.totalCases === 0
      return true
    })
  }, [baseFiltered, statusFilter])

  // Build groups
  const groups = useMemo(() => {
    if (groupBy === 'flat') {
      return [{ id: 'all', label: 'Tất cả Task Automation', order: 0, items: filteredCycles }]
    }

    const map = new Map()
    for (const cycle of filteredCycles) {
      let key
      let label
      let order = 0
      if (groupBy === 'module') {
        key = cycle.moduleId || 'other'
        label = cycle.moduleLabel || 'Khác'
        order = cycle.moduleOrder ?? 999
      } else {
        key = cycle.taskInfo?.sprint || 'Chưa gắn Sprint'
        label = key
        order = -parseSprintSortScore(key)
      }

      if (!map.has(key)) {
        map.set(key, { id: key, label, order, items: [] })
      }
      map.get(key).items.push(cycle)
    }

    const list = [...map.values()]
    if (groupBy === 'module') {
      // Sort modules by task count desc, then module number asc
      list.sort((a, b) => b.items.length - a.items.length || a.order - b.order)
    } else {
      // Sort sprints newest first
      list.sort((a, b) => a.order - b.order)
    }
    return list
  }, [filteredCycles, groupBy])

  const allExpanded =
    filteredCycles.length > 0 && filteredCycles.every((c) => Boolean(expandedCycles[c.cycleKey]))

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    moduleFilter !== 'all' ||
    sprintFilter !== 'all'

  const handleResetFilters = () => {
    onSearchChange?.('')
    onStatusFilterChange?.('all')
    setModuleFilter('all')
    setSprintFilter('all')
  }

  const toggleGroupCollapse = (groupId) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  // Selection helpers
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys])

  const selectableFiltered = useMemo(
    () => filteredCycles.filter(isCycleSelectable),
    [filteredCycles]
  )
  const nonSelectableFilteredCount = filteredCycles.length - selectableFiltered.length

  const selectedInFilteredCount = useMemo(
    () => selectableFiltered.filter((c) => selectedSet.has(c.cycleKey)).length,
    [selectableFiltered, selectedSet]
  )

  const allFilteredSelected =
    selectableFiltered.length > 0 && selectedInFilteredCount === selectableFiltered.length
  const someFilteredSelected = selectedInFilteredCount > 0 && !allFilteredSelected

  const selectedCycles = useMemo(() => {
    const byKey = new Map(allCycles.map((c) => [c.cycleKey, c]))
    return selectedKeys.map((k) => byKey.get(k)).filter(Boolean)
  }, [allCycles, selectedKeys])

  const totalSelectedCases = useMemo(
    () => selectedCycles.reduce((sum, c) => sum + (c.totalCases || 0), 0),
    [selectedCycles]
  )

  const hiddenSelectedCount = Math.max(0, selectedKeys.length - selectedInFilteredCount)

  const handleToggleSelectOne = (cycleKey) => {
    setSelectedKeys((prev) =>
      prev.includes(cycleKey) ? prev.filter((k) => k !== cycleKey) : [...prev, cycleKey]
    )
  }

  const handleSelectAllFiltered = () => {
    const visibleOrderKeys = groups
      .flatMap((g) => g.items)
      .filter(isCycleSelectable)
      .map((c) => c.cycleKey)
    if (visibleOrderKeys.length === 0) return
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      for (const k of visibleOrderKeys) next.add(k)
      return Array.from(next)
    })
  }

  const handleDeselectAll = () => {
    setSelectedKeys([])
  }

  const handleToggleMasterSelect = () => {
    const visibleKeys = selectableFiltered.map((c) => c.cycleKey)
    if (visibleKeys.length === 0) return
    if (allFilteredSelected) {
      const removeSet = new Set(visibleKeys)
      setSelectedKeys((prev) => prev.filter((k) => !removeSet.has(k)))
    } else {
      handleSelectAllFiltered()
    }
  }

  const handleToggleGroupSelect = (groupItems) => {
    const selectableInGroup = groupItems.filter(isCycleSelectable).map((c) => c.cycleKey)
    if (selectableInGroup.length === 0) return
    const allInGroupSelected = selectableInGroup.every((k) => selectedSet.has(k))
    if (allInGroupSelected) {
      const removeSet = new Set(selectableInGroup)
      setSelectedKeys((prev) => prev.filter((k) => !removeSet.has(k)))
    } else {
      setSelectedKeys((prev) => {
        const next = new Set(prev)
        for (const k of selectableInGroup) next.add(k)
        return Array.from(next)
      })
    }
  }

  const handleRunSelectedBatch = async () => {
    if (selectedKeys.length === 0 || enqueuingBatch || !onEnqueueBatch) return
    // Preserve current displayed top-to-bottom order for visible tasks, then append any hidden selected tasks
    const visibleOrdered = groups
      .flatMap((g) => g.items)
      .map((c) => c.cycleKey)
      .filter((k) => selectedSet.has(k))
    const visibleSet = new Set(visibleOrdered)
    const remainingHidden = selectedKeys.filter((k) => !visibleSet.has(k))
    const orderedToRun = [...visibleOrdered, ...remainingHidden]

    const res = await onEnqueueBatch(orderedToRun)
    if (res && !res.error) {
      const doneKeys = new Set([
        ...(res.enqueued || []).map((i) => i.cycleKey),
        ...(res.skipped || []).map((s) => s.cycleKey),
      ])
      setSelectedKeys((prev) => prev.filter((k) => !doneKeys.has(k)))
    }
  }

  const filterPills = [
    { id: 'all', label: 'Tất cả', count: statusCounts.all },
    { id: 'fail', label: 'Có Fail', count: statusCounts.fail },
    { id: 'blocked', label: 'Có Blocked', count: statusCounts.blocked },
    { id: 'pass', label: '100% Pass', count: statusCounts.pass },
    { id: 'pending', label: 'Chưa chạy', count: statusCounts.pending },
  ]

  const groupModes = [
    { id: 'module', label: 'Theo Module GMS', icon: FolderKanban },
    { id: 'sprint', label: 'Theo Sprint', icon: Calendar },
    { id: 'flat', label: 'Danh sách phẳng', icon: List },
  ]

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-6 space-y-5">
      {/* Header Row: Title + Group By switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-gray-100 dark:border-neutral-800/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
            Danh sách Task Automation
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
            {filteredCycles.length}/{allCycles.length} task
          </span>
        </div>

        {/* Group By segmented control */}
        <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700/70 self-start md:self-auto">
          {groupModes.map((mode) => {
            const Icon = mode.icon
            const active = groupBy === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setGroupBy(mode.id)
                  setCollapsedGroups({})
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                <Icon size={13} />
                <span>{mode.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        {/* Left: Search + Module/Sprint Dropdowns */}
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
              placeholder="Tìm GOP-4520, GMS-C1337, tên task, module, TC..."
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

          {sprints.length > 0 && (
            <select
              value={sprintFilter}
              onChange={(e) => setSprintFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
            >
              <option value="all">Tất cả Sprint</option>
              {sprints.map((sp) => (
                <option key={sp.name} value={sp.name}>
                  {sp.name} ({sp.count})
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

        {/* Right: Status Filter Pills + Expand/Collapse */}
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

      {/* Batch Selection Toolbar */}
      {filteredCycles.length > 0 && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 transition-colors ${
            selectedKeys.length > 0
              ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200/90 dark:border-emerald-800/70'
              : 'bg-gray-50/90 dark:bg-neutral-800/45 border-gray-200/80 dark:border-neutral-800'
          }`}
        >
          {/* Left: Master checkbox + Select all / Deselect all quick actions */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-2">
              <TriCheckbox
                checked={allFilteredSelected}
                indeterminate={someFilteredSelected}
                disabled={selectableFiltered.length === 0 || enqueuingBatch}
                onClick={handleToggleMasterSelect}
                ariaLabel={
                  allFilteredSelected
                    ? 'Bỏ chọn tất cả task đang hiển thị'
                    : 'Chọn tất cả task khả dụng'
                }
                title={
                  selectableFiltered.length === 0
                    ? 'Không có task khả dụng để chọn'
                    : allFilteredSelected
                    ? 'Bỏ chọn tất cả task đang hiển thị'
                    : 'Chọn tất cả task khả dụng'
                }
              />
              <button
                type="button"
                disabled={selectableFiltered.length === 0 || enqueuingBatch}
                onClick={handleToggleMasterSelect}
                className="font-semibold text-gray-800 dark:text-gray-200 hover:text-emerald-700 dark:hover:text-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {allFilteredSelected
                  ? hasActiveFilters
                    ? `Đã chọn hết ${selectableFiltered.length} task đang lọc`
                    : `Đã chọn hết ${selectableFiltered.length} task`
                  : hasActiveFilters
                  ? `Chọn tất cả đang lọc (${selectableFiltered.length})`
                  : `Chọn tất cả (${selectableFiltered.length})`}
              </button>
            </div>

            {selectedKeys.length > 0 && (
              <button
                type="button"
                disabled={enqueuingBatch}
                onClick={handleDeselectAll}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-neutral-800 border border-gray-200/90 dark:border-neutral-700 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800/70 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Bỏ chọn tất cả
              </button>
            )}

            {nonSelectableFilteredCount > 0 && (
              <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                · {nonSelectableFilteredCount} task đang chạy/chờ hoặc chưa mở CI
              </span>
            )}
          </div>

          {/* Right: Selection count + Batch Enqueue CTA */}
          <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
            {selectedKeys.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Đã chọn {selectedKeys.length} task · {totalSelectedCases} TC
                </span>
                {hiddenSelectedCount > 0 && (
                  <span
                    title="Số task bạn đã chọn nhưng hiện đang ẩn bởi bộ lọc tìm kiếm / module / sprint"
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  >
                    +{hiddenSelectedCount} ngoài bộ lọc
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={selectedKeys.length === 0 || enqueuingBatch}
              onClick={handleRunSelectedBatch}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                selectedKeys.length === 0 || enqueuingBatch
                  ? 'bg-gray-200 dark:bg-neutral-800 text-gray-400 dark:text-neutral-500 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs active:scale-[0.99] cursor-pointer'
              }`}
            >
              {enqueuingBatch ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <ListPlus size={14} />
              )}
              <span>
                {enqueuingBatch
                  ? `Đang thêm ${selectedKeys.length} task vào hàng chờ...`
                  : selectedKeys.length > 0
                  ? `Thêm ${selectedKeys.length} task vào hàng chờ`
                  : 'Thêm vào hàng chờ'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Grouped Task List */}
      {filteredCycles.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
            Không tìm thấy Task Automation nào khớp với bộ lọc hiện tại.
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
            <GmsTaskCard
              key={cycle.cycleKey}
              cycle={cycle}
              showModuleBadge
              showSprintBadge
              isExpanded={Boolean(expandedCycles[cycle.cycleKey])}
              isSyncing={syncingCycleKey === cycle.cycleKey}
              enqueuingKey={enqueuingKey}
              enqueuingBatch={enqueuingBatch}
              isSelected={selectedSet.has(cycle.cycleKey)}
              isSelectable={isCycleSelectable(cycle)}
              selectDisabledReason={getSelectDisabledReason(cycle)}
              onToggleSelect={handleToggleSelectOne}
              onToggleExpand={onToggleExpand}
              onSyncCycle={onSyncCycle}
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
            const gCases = group.items.reduce((s, c) => s + (c.totalCases || 0), 0)
            const gPass = group.items.reduce((s, c) => s + (c.passCount || 0), 0)
            const gFail = group.items.reduce((s, c) => s + (c.failCount || 0), 0)
            const gBlocked = group.items.reduce((s, c) => s + (c.blockedCount || 0), 0)
            const gPassPct = gCases > 0 ? (gPass / gCases) * 100 : 0
            const gFailPct = gCases > 0 ? (gFail / gCases) * 100 : 0
            const gBlockedPct = gCases > 0 ? (gBlocked / gCases) * 100 : 0

            const gSelectable = group.items.filter(isCycleSelectable)
            const gSelectedCount = gSelectable.filter((c) => selectedSet.has(c.cycleKey)).length
            const gAllSelected = gSelectable.length > 0 && gSelectedCount === gSelectable.length
            const gSomeSelected = gSelectedCount > 0 && !gAllSelected

            const GroupIcon = groupBy === 'module' ? FolderKanban : Calendar

            return (
              <div
                key={group.id}
                className="rounded-2xl border border-gray-200/80 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-950/40 overflow-hidden"
              >
                {/* Collapsible Group Header with Tri-state Select Checkbox */}
                <div className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-gray-50/90 dark:bg-neutral-900/70 hover:bg-gray-100/80 dark:hover:bg-neutral-800/70 transition-colors">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <TriCheckbox
                      checked={gAllSelected}
                      indeterminate={gSomeSelected}
                      disabled={gSelectable.length === 0 || enqueuingBatch}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggleGroupSelect(group.items)
                      }}
                      ariaLabel={`Chọn tất cả task trong nhóm ${group.label}`}
                      title={
                        gSelectable.length === 0
                          ? 'Không có task khả dụng trong nhóm này'
                          : gAllSelected
                          ? `Bỏ chọn tất cả task trong ${group.label}`
                          : `Chọn tất cả ${gSelectable.length} task khả dụng trong ${group.label}`
                      }
                    />

                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(group.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="text-gray-400 dark:text-gray-500 shrink-0">
                        {isGroupCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                      </span>
                      <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <GroupIcon size={14} />
                      </span>
                      <span className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
                        {group.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-neutral-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-neutral-700 tabular-nums shrink-0">
                        {group.items.length} task
                      </span>
                      {gSelectedCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 tabular-nums shrink-0">
                          {gSelectedCount}/{gSelectable.length} đã chọn
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Group Mini KPI & Progress */}
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.id)}
                    className="flex items-center gap-3 pl-9 sm:pl-0 shrink-0 tabular-nums cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {gPass}/{gCases} Pass
                      </span>
                      {gFail > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          {gFail} Fail
                        </span>
                      )}
                      {gBlocked > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          {gBlocked} Blocked
                        </span>
                      )}
                    </div>

                    <div className="hidden sm:flex w-24 h-2 rounded-full bg-gray-200/80 dark:bg-neutral-800 overflow-hidden">
                      {gPassPct > 0 && (
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${gPassPct}%` }}
                        />
                      )}
                      {gFailPct > 0 && (
                        <div className="h-full bg-red-500" style={{ width: `${gFailPct}%` }} />
                      )}
                      {gBlockedPct > 0 && (
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${gBlockedPct}%` }}
                        />
                      )}
                    </div>
                  </button>
                </div>

                {/* Group Items */}
                {!isGroupCollapsed && (
                  <div className="p-3 sm:p-3.5 space-y-2.5 border-t border-gray-200/70 dark:border-neutral-800/80">
                    {group.items.map((cycle) => (
                      <GmsTaskCard
                        key={cycle.cycleKey}
                        cycle={cycle}
                        showModuleBadge={groupBy !== 'module'}
                        showSprintBadge={groupBy !== 'sprint'}
                        isExpanded={Boolean(expandedCycles[cycle.cycleKey])}
                        isSyncing={syncingCycleKey === cycle.cycleKey}
                        enqueuingKey={enqueuingKey}
                        enqueuingBatch={enqueuingBatch}
                        isSelected={selectedSet.has(cycle.cycleKey)}
                        isSelectable={isCycleSelectable(cycle)}
                        selectDisabledReason={getSelectDisabledReason(cycle)}
                        onToggleSelect={handleToggleSelectOne}
                        onToggleExpand={onToggleExpand}
                        onSyncCycle={onSyncCycle}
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

      {/* Sticky Floating Batch Action Bar */}
      {selectedKeys.length > 0 && (
        <div className="sticky bottom-4 z-30 pt-1">
          <div className="rounded-2xl border border-emerald-300/90 dark:border-emerald-700/80 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md shadow-lg shadow-emerald-950/10 dark:shadow-black/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-600 text-white text-xs font-bold tabular-nums shrink-0">
                {selectedKeys.length}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  <span>Đã chọn {selectedKeys.length} task</span>
                  <span className="text-gray-300 dark:text-neutral-700">•</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {totalSelectedCases} TC
                  </span>
                  {hiddenSelectedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                      +{hiddenSelectedCount} ngoài bộ lọc
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Các task sẽ được xếp hàng và chạy tuần tự trên GitLab CI (tự tiếp tục khi có TC Fail).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={enqueuingBatch}
                onClick={handleDeselectAll}
                className="px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Bỏ chọn tất cả
              </button>

              <button
                type="button"
                disabled={enqueuingBatch}
                onClick={handleRunSelectedBatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
              >
                {enqueuingBatch ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ListPlus size={15} />
                )}
                <span>
                  {enqueuingBatch
                    ? `Đang thêm ${selectedKeys.length} task vào hàng chờ...`
                    : `Thêm ${selectedKeys.length} task vào hàng chờ`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
