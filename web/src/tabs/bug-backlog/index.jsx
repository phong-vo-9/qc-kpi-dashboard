import { useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { canonicalBugStatus, bugStatusOrder, isQcPushBug } from '../../lib/bugModules.js'
import BugBacklogHeader from './BugBacklogHeader.jsx'
import BugBacklogKpiCards from './BugBacklogKpiCards.jsx'
import BugBacklogCharts from './BugBacklogCharts.jsx'
import SprintPlanningPanel from './SprintPlanningPanel.jsx'
import BugBacklogTable from './BugBacklogTable.jsx'
import {
  isOpenGmsBug,
  isReviewedOpenBug,
  isInBacklogSprint,
  isInActiveSprint,
  isCreatedWithinDays,
  severityRank,
  priorityRank,
  toTime,
} from './bug-backlog-utils.js'

const INITIAL_FILTERS = {
  search: '',
  scopeFilter: 'all',
  reviewedFilter: 'all',
  epicFilter: 'all',
  severityFilter: 'all',
  statusFilter: 'all',
  qcPushOnly: false,
  highSeverityOnly: false,
  recentOnly: false,
}

export default function BugBacklog({
  bugs = [],
  highlightKey,
  mode = 'light',
  lastRefresh = '',
  onBugBacklogSynced,
}) {
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [sortField, setSortField] = useState('updated')
  const [sortDirection, setSortDirection] = useState('desc')
  const [syncState, setSyncState] = useState('idle') // idle | loading | success | error
  const [syncError, setSyncError] = useState('')
  const [localLastRefresh, setLocalLastRefresh] = useState('')

  // Only include genuinely open GMS bugs (excluding Done, Released, Not Reproducible, Won't Do)
  const openBugs = useMemo(() => (
    bugs
      .filter(isOpenGmsBug)
      .map((bug) => ({
        ...bug,
        bugStatus: canonicalBugStatus(bug.status),
        epic: bug.epic || '',
        epicName: bug.epicName || bug.epic || '',
        severity: bug.severity || 'None',
      }))
  ), [bugs])

  const epicStats = useMemo(() => {
    const map = new Map()
    let unassignedCount = 0

    for (const bug of openBugs) {
      if (!bug.epic) {
        unassignedCount++
        continue
      }
      const existing = map.get(bug.epic) || {
        key: bug.epic,
        name: bug.epicName || bug.epic,
        count: 0,
      }
      existing.count++
      map.set(bug.epic, existing)
    }

    const list = [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
    return { list, unassignedCount }
  }, [openBugs])

  const severityStats = useMemo(() => {
    const counts = {
      Critical: 0,
      Major: 0,
      Moderate: 0,
      Minor: 0,
      Low: 0,
      None: 0,
    }
    for (const bug of openBugs) {
      const s = bug.severity || 'None'
      if (counts[s] !== undefined) counts[s]++
      else counts.None++
    }
    return counts
  }, [openBugs])

  const kpiStats = useMemo(() => {
    let backlogSprintCount = 0
    let activeSprintCount = 0
    let reviewedOpenCount = 0
    let todoCount = 0
    let inProgressCount = 0
    let readyAndTestingCount = 0
    let recentCount = 0
    let qcPushCount = 0

    for (const bug of openBugs) {
      if (isInActiveSprint(bug)) activeSprintCount++
      else backlogSprintCount++

      if (isReviewedOpenBug(bug)) reviewedOpenCount++

      if (bug.bugStatus === 'Todo') todoCount++
      else if (bug.bugStatus === 'In Progress') inProgressCount++
      else if (bug.bugStatus === 'Ready to Test' || bug.bugStatus === 'Testing') readyAndTestingCount++

      if (isCreatedWithinDays(bug, 14)) recentCount++
      if (isQcPushBug(bug)) qcPushCount++
    }

    const criticalCount = severityStats.Critical || 0
    const majorCount = severityStats.Major || 0

    return {
      totalOpen: openBugs.length,
      backlogSprintCount,
      activeSprintCount,
      reviewedOpenCount,
      unreviewedOpenCount: Math.max(0, openBugs.length - reviewedOpenCount),
      criticalCount,
      majorCount,
      highSeverityCount: criticalCount + majorCount,
      todoCount,
      inProgressCount,
      readyAndTestingCount,
      inProgressGroupCount: inProgressCount + readyAndTestingCount,
      recentCount,
      qcPushCount,
    }
  }, [openBugs, severityStats])

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase()
    return openBugs.filter((bug) => {
      if (filters.scopeFilter === 'backlog' && !isInBacklogSprint(bug)) return false
      if (filters.scopeFilter === 'sprint' && !isInActiveSprint(bug)) return false
      if (filters.reviewedFilter === 'reviewed' && !isReviewedOpenBug(bug)) return false
      if (filters.reviewedFilter === 'unreviewed' && isReviewedOpenBug(bug)) return false
      if (filters.qcPushOnly && !isQcPushBug(bug)) return false
      if (filters.recentOnly && !isCreatedWithinDays(bug, 14)) return false

      if (filters.highSeverityOnly) {
        const s = (bug.severity || '').toLowerCase()
        if (s !== 'critical' && s !== 'major') return false
      }

      if (filters.statusFilter === '__in_progress_group__') {
        if (!['In Progress', 'Ready to Test', 'Testing'].includes(bug.bugStatus)) return false
      } else if (filters.statusFilter !== 'all' && bug.bugStatus !== filters.statusFilter) {
        return false
      }

      if (filters.epicFilter === '__none__') {
        if (bug.epic) return false
      } else if (filters.epicFilter !== 'all' && bug.epic !== filters.epicFilter) {
        return false
      }

      if (filters.severityFilter !== 'all') {
        const bugSev = bug.severity || 'None'
        if (bugSev.toLowerCase() !== filters.severityFilter.toLowerCase()) return false
      }

      if (!q) return true
      const epicText = `${bug.epic} ${bug.epicName}`.toLowerCase()
      return (
        bug.key.toLowerCase().includes(q) ||
        (bug.summary || '').toLowerCase().includes(q) ||
        epicText.includes(q) ||
        (bug.severity || '').toLowerCase().includes(q) ||
        (bug.priority || '').toLowerCase().includes(q) ||
        (bug.sprint || '').toLowerCase().includes(q) ||
        (bug.assignee || '').toLowerCase().includes(q) ||
        (bug.reporter || '').toLowerCase().includes(q)
      )
    })
  }, [openBugs, filters])

  const sorted = useMemo(() => {
    const list = [...filtered]
    return list.sort((a, b) => {
      let cmp = 0
      if (sortField === 'epic') {
        const nameA = a.epicName || a.epic || ''
        const nameB = b.epicName || b.epic || ''
        cmp = nameA.localeCompare(nameB, 'vi', { numeric: true, sensitivity: 'base' })
      } else if (sortField === 'severity') {
        cmp = severityRank(a.severity) - severityRank(b.severity)
      } else if (sortField === 'priority') {
        cmp = priorityRank(a.priority) - priorityRank(b.priority)
      } else if (sortField === 'status') {
        cmp = bugStatusOrder(a.bugStatus) - bugStatusOrder(b.bugStatus)
      } else if (sortField === 'created' || sortField === 'updated' || sortField === 'duedate') {
        cmp = toTime(a[sortField]) - toTime(b[sortField])
      } else {
        cmp = String(a[sortField] ?? '').localeCompare(String(b[sortField] ?? ''), 'vi', { numeric: true, sensitivity: 'base' })
      }
      return sortDirection === 'asc' ? cmp : -cmp
    })
  }, [filtered, sortDirection, sortField])

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection(field === 'status' || field === 'severity' || field === 'priority' ? 'asc' : 'desc')
    }
  }

  const clearFilters = () => setFilters(INITIAL_FILTERS)

  const handleSelectSeverity = (sevKey) => {
    setFilters((f) => ({
      ...f,
      highSeverityOnly: false,
      severityFilter: f.severityFilter.toLowerCase() === sevKey.toLowerCase() ? 'all' : sevKey,
    }))
  }

  const handleSelectEpic = (epicKey) => {
    setFilters((f) => ({
      ...f,
      epicFilter: f.epicFilter === epicKey ? 'all' : epicKey,
    }))
  }

  const handleSync = async () => {
    setSyncState('loading')
    setSyncError('')
    try {
      const res = await api('/api/bug-backlog/refresh', { method: 'POST' })
      if (res?.error) {
        setSyncState('error')
        setSyncError(res.error)
      } else {
        if (Array.isArray(res?.bugs)) {
          onBugBacklogSynced?.(res.bugs, res.lastRefresh)
        }
        if (res?.lastRefresh) setLocalLastRefresh(res.lastRefresh)
        setSyncState('success')
        window.setTimeout(() => setSyncState('idle'), 2500)
      }
    } catch (e) {
      setSyncState('error')
      setSyncError(e?.message || 'Không kết nối được backend')
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. Header & Info Banner */}
      <BugBacklogHeader
        lastRefresh={localLastRefresh || lastRefresh}
        syncState={syncState}
        syncError={syncError}
        onSync={handleSync}
        totalOpen={kpiStats.totalOpen}
        reviewedOpenCount={kpiStats.reviewedOpenCount}
      />

      {/* 2. KPI Summary Cards (Click-to-Filter) */}
      <BugBacklogKpiCards
        stats={kpiStats}
        activeFilters={filters}
        onSelectAllOpen={clearFilters}
        onToggleReviewedOpen={() => setFilters((f) => ({
          ...f,
          reviewedFilter: f.reviewedFilter === 'reviewed' ? 'all' : 'reviewed',
        }))}
        onToggleHighSeverity={() => setFilters((f) => ({
          ...f,
          severityFilter: 'all',
          highSeverityOnly: !f.highSeverityOnly,
        }))}
        onToggleTodo={() => setFilters((f) => ({
          ...f,
          statusFilter: f.statusFilter === 'Todo' ? 'all' : 'Todo',
        }))}
        onToggleInProgressGroup={() => setFilters((f) => ({
          ...f,
          statusFilter: f.statusFilter === '__in_progress_group__' ? 'all' : '__in_progress_group__',
        }))}
        onToggleRecent={() => setFilters((f) => ({
          ...f,
          recentOnly: !f.recentOnly,
        }))}
        onToggleQcPush={() => setFilters((f) => ({
          ...f,
          qcPushOnly: !f.qcPushOnly,
        }))}
      />

      {/* 3. Donut Charts: Severity & Epic */}
      <BugBacklogCharts
        totalOpen={kpiStats.totalOpen}
        severityStats={severityStats}
        epicStats={epicStats}
        severityFilter={filters.severityFilter}
        epicFilter={filters.epicFilter}
        onSelectSeverity={handleSelectSeverity}
        onSelectEpic={handleSelectEpic}
        mode={mode}
      />

      {/* 4. Collapsible Sprint Planning */}
      <SprintPlanningPanel backlog={openBugs} filtered={filtered} />

      {/* 5. Collapsible Filter & Open Bug List */}
      <BugBacklogTable
        totalOpen={kpiStats.totalOpen}
        sorted={sorted}
        epicStats={epicStats}
        severityStats={severityStats}
        qcPushCount={kpiStats.qcPushCount}
        reviewedCounts={{
          reviewed: kpiStats.reviewedOpenCount,
          unreviewed: kpiStats.unreviewedOpenCount,
        }}
        scopeCounts={{
          backlog: kpiStats.backlogSprintCount,
          sprint: kpiStats.activeSprintCount,
        }}
        filters={filters}
        setFilters={setFilters}
        onClearFilters={clearFilters}
        sortField={sortField}
        sortDirection={sortDirection}
        onSort={handleSort}
        highlightKey={highlightKey}
      />
    </div>
  )
}
