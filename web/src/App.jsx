import { useEffect, useState, useCallback } from 'react'
import { LayoutDashboard, Table2, Bug, Layers3, Award, FileText, Headphones, Clock, Rocket, AlertCircle, PlayCircle, ClipboardCheck } from 'lucide-react'
import Header from './components/Header.jsx'
import Filters, { EMPTY_FILTERS } from './components/Filters.jsx'
import { Skeleton } from './components/ui.jsx'
import Overview from './tabs/Overview.jsx'
import BscStats from './tabs/BscStats.jsx'
import TimeManagement from './tabs/TimeManagement.jsx'
import ClearDoc from './tabs/ClearDoc.jsx'
import ItsManagement from './tabs/ItsManagement.jsx'
import IssuesManagement from './tabs/IssuesManagement.jsx'
import Tasks from './tabs/Tasks.jsx'
import Bugs from './tabs/Bugs.jsx'
import BugBacklog from './tabs/BugBacklog.jsx'
import Release from './tabs/Release.jsx'
import GmsAutomation from './tabs/GmsAutomation.jsx'
import TaskAcceptance from './tabs/TaskAcceptance.jsx'
import { api, query } from './lib/api.js'
import { useDarkMode } from './lib/useDarkMode.js'
import { refreshTempoData } from './components/TempoReminder.jsx'
import ScrollToTop from './components/ScrollToTop.jsx'
import TabBar from './components/TabBar.jsx'

const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', fullLabel: 'Danh sách Task', icon: Table2 },
  { id: 'bugs', label: 'Bugs', fullLabel: 'Danh sách Bug', icon: Bug },
  { id: 'bsc', label: 'BSC', fullLabel: 'Thống kê BSC', icon: Award },
  { id: 'time', label: 'Time', fullLabel: 'Quản lý Time & Log work', icon: Clock },
  { id: 'clear-doc', label: 'Clear Doc', fullLabel: 'Clear & Improve doc', icon: FileText },
  { id: 'release', label: 'Release', icon: Rocket },
  { id: 'acceptance', label: 'Nghiệm thu', fullLabel: 'Nghiệm thu Task', icon: ClipboardCheck },
  { id: 'gms-automation', label: 'Automation GMS', fullLabel: 'Automation GMS (Playwright CI/CD)', icon: PlayCircle },
  { id: 'its', label: 'ITS', fullLabel: 'Quản lý ITS & Feedback', icon: Headphones },
  { id: 'issues', label: 'Vấn đề', fullLabel: 'Quản lý Vấn đề', icon: AlertCircle },
  { id: 'bug-backlog', label: 'Bug Backlog', fullLabel: 'Danh sách Bug backlog', icon: Layers3 },
]

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-24" />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-4">
        {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40" />)}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}

export default function App() {
  const { isDark, toggle, theme } = useDarkMode()
  const [tab, setTab] = useState(() => {
    try {
      return sessionStorage.getItem('qc_dashboard_tab') || 'overview'
    } catch {
      return 'overview'
    }
  })
  const [filters, setFilters] = useState(() => {
    try {
      const raw = sessionStorage.getItem('qc_dashboard_filters')
      return raw ? { ...EMPTY_FILTERS, ...JSON.parse(raw) } : EMPTY_FILTERS
    } catch {
      return EMPTY_FILTERS
    }
  })
  const [options, setOptions] = useState({ projects: [], sprints: [], years: [], quarters: [], statuses: [], types: [], labels: [] })
  const [kpi, setKpi] = useState(null)
  const [tasks, setTasks] = useState([])
  const [bugBacklog, setBugBacklog] = useState([])
  const [meta, setMeta] = useState({})
  const [sprintAnalysis, setSprintAnalysis] = useState([])
  const [automationAnalysis, setAutomationAnalysis] = useState(null)
  const [regressionAnalysis, setRegressionAnalysis] = useState(null)
  const [syncStatus, setSyncStatus] = useState('idle') // idle | loading | success | error
  const [highlightKey, setHighlightKey] = useState(null)

  useEffect(() => {
    try {
      sessionStorage.setItem('qc_dashboard_tab', tab)
    } catch {}
  }, [tab])

  useEffect(() => {
    try {
      sessionStorage.setItem('qc_dashboard_filters', JSON.stringify(filters))
    } catch {}
  }, [filters])

  const loadFilterOptions = useCallback(async (project = '') => {
    const filterQ = project ? `?project=${encodeURIComponent(project)}` : ''
    const nextOptions = await api(`/api/filters${filterQ}`)
    setOptions(nextOptions)
  }, [])

  const load = useCallback(async () => {
    const q = query(filters)
    const filterQ = filters.project ? `?project=${encodeURIComponent(filters.project)}` : ''
    const automationQ = query({ ...filters, label: '' })
    const [k, t, o, m, sa, backlog, aa, ra] = await Promise.all([
      api(`/api/kpi?${q}`), api(`/api/tasks?${q}`), api(`/api/filters${filterQ}`), api('/api/meta'),
      api('/api/sprint-analysis').catch(() => []),
      api('/api/bug-backlog').catch(() => []),
      api(`/api/automation-analysis?${automationQ}`).catch(() => null),
      api(`/api/regression-analysis?${automationQ}`).catch(() => null),
    ])
    setKpi(k); setTasks(t); setBugBacklog(Array.isArray(backlog) ? backlog : []); setOptions(o); setMeta(m); setSprintAnalysis(Array.isArray(sa) ? sa : []); setAutomationAnalysis(aa); setRegressionAnalysis(ra)
  }, [filters])

  const handleNavigateToTask = (key) => {
    const issue = tasks.find((x) => x.key === key)
    if (issue) {
      if (issue.type === 'Bug') {
        setTab('bugs')
      } else {
        setTab('tasks')
      }
      setHighlightKey(key)
      setTimeout(() => {
        const el = document.getElementById(`task-${key}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }, 300)
      setTimeout(() => setHighlightKey(null), 4000)
    }
  }

  useEffect(() => { load() }, [load])

  const refresh = async () => {
    setSyncStatus('loading')
    try {
      const r = await api('/api/refresh' + (filters.project ? `?project=${encodeURIComponent(filters.project)}` : ''), { method: 'POST' })
      if (r.error) {
        setSyncStatus('error')
        alert('Lỗi đồng bộ Jira:\n' + r.error)
      } else {
        await Promise.all([load(), refreshTempoData(true)])
        setSyncStatus('success')
        setTimeout(() => setSyncStatus('idle'), 2500)
      }
    } catch (e) {
      setSyncStatus('error')
      alert('Không kết nối được backend: ' + e.message)
    }
  }

  const mode = isDark ? 'dark' : 'light'
  const qcName = meta.qcName

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-800 dark:text-gray-100">
      <Header
        lastRefresh={meta.lastRefresh} syncStatus={syncStatus} onRefresh={refresh}
        isDark={isDark} onToggleTheme={toggle} qcName={qcName}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Tabs (§1) */}
        <TabBar tabs={TABS} activeTab={tab} onSelectTab={setTab} />

        {/* Global filters (§3) */}
        {tab !== 'bug-backlog' && tab !== 'bsc' && tab !== 'clear-doc' && tab !== 'release' && tab !== 'acceptance' && tab !== 'gms-automation' && tab !== 'its' && tab !== 'time' && tab !== 'issues' && (
          <Filters
            options={options}
            applied={filters}
            onApply={setFilters}
            onProjectChange={loadFilterOptions}
            sprintAnalysis={sprintAnalysis}
          />
        )}

        {/* Tab content */}
        {tab === 'gms-automation' ? (
          <div key={theme}><GmsAutomation /></div>
        ) : !kpi ? (
          <LoadingSkeleton />
        ) : tab === 'overview' ? (
          <div key={theme}><Overview kpi={kpi} tasks={tasks} onNavigateToTask={handleNavigateToTask} sprintAnalysis={sprintAnalysis} /></div>
        ) : tab === 'bsc' ? (
          <div key={theme}><BscStats mode={mode} onNavigateToTask={handleNavigateToTask} onNavigateTab={setTab} /></div>
        ) : tab === 'time' ? (
          <div key={theme}><TimeManagement mode={mode} onNavigateToTask={handleNavigateToTask} /></div>
        ) : tab === 'release' ? (
          <div key={theme}><Release tasks={tasks} sprintAnalysis={sprintAnalysis} options={options} /></div>
        ) : tab === 'acceptance' ? (
          <div key={theme}><TaskAcceptance tasks={tasks} /></div>
        ) : tab === 'clear-doc' ? (
          <div key={theme}><ClearDoc tasks={tasks} mode={mode} onNavigateToTask={handleNavigateToTask} /></div>
        ) : tab === 'its' ? (
          <div key={theme}><ItsManagement /></div>
        ) : tab === 'issues' ? (
          <div key={theme}><IssuesManagement mode={mode} currentUser={qcName} /></div>
        ) : tab === 'tasks' ? (
          <Tasks
            tasks={tasks}
            highlightKey={highlightKey}
            sprintAnalysis={sprintAnalysis}
            filters={filters}
            onFilterChange={setFilters}
          />
        ) : tab === 'bugs' ? (
          <Bugs tasks={tasks} highlightKey={highlightKey} onNavigateToTask={handleNavigateToTask} currentUser={qcName} />
        ) : (
          <div key={theme}>
            <BugBacklog
              bugs={bugBacklog}
              highlightKey={highlightKey}
              mode={mode}
              lastRefresh={meta.lastRefresh}
              onBugBacklogSynced={(nextBugs, nextRefresh) => {
                setBugBacklog(nextBugs)
                if (nextRefresh) setMeta((m) => ({ ...m, lastRefresh: nextRefresh }))
              }}
            />
          </div>
        )}
      </main>
      <ScrollToTop />
    </div>
  )
}
