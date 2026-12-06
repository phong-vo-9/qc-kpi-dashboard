import { useState, useEffect, useCallback } from 'react'
import { api } from '../../lib/api.js'
import ReportFilterBar from './report/ReportFilterBar.jsx'
import ReportKpiCards from './report/ReportKpiCards.jsx'
import ReportTrendChart from './report/ReportTrendChart.jsx'
import ReportModuleHealth from './report/ReportModuleHealth.jsx'
import ReportCycleTable from './report/ReportCycleTable.jsx'
import ReportFlakyWatchlist from './report/ReportFlakyWatchlist.jsx'
import ReportRunLog from './report/ReportRunLog.jsx'
import {
  buildReportSummaryText,
  exportReportCsv,
  renderStabilityReportPng,
} from './report/report-utils.js'

export default function GmsStabilityReport({
  initialCategory = 'regression',
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl = 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright',
  allCycles = [],
  onOpenVideo,
  onToast,
}) {
  // Strictly separated: 'regression' | 'task' (never merged)
  const [category, setCategory] = useState(initialCategory === 'task' ? 'task' : 'regression')
  const [days, setDays] = useState(30)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [mode, setMode] = useState('first_run') // 'first_run' | 'final' | 'raw'
  const [sessionWindow, setSessionWindow] = useState('same_day') // 'same_day' | '2h' | 'none'
  const [includeManual, setIncludeManual] = useState(false)
  const [moduleId, setModuleId] = useState('all')
  const [sprint, setSprint] = useState('all')
  const [cycleKey, setCycleKey] = useState('all')

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [savingSnapshot, setSavingSnapshot] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [selectedSessionId, setSelectedSessionId] = useState(null)

  const isTask = category === 'task'

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        category,
        days: String(days),
        mode,
        sessionWindow,
        includeManual: includeManual ? '1' : '0',
      })
      if (fromDate) qs.set('fromDate', fromDate)
      if (toDate) qs.set('toDate', toDate)
      if (moduleId && moduleId !== 'all') qs.set('moduleId', moduleId)
      if (isTask && sprint && sprint !== 'all') qs.set('sprint', sprint)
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
  }, [
    category,
    days,
    fromDate,
    toDate,
    mode,
    sessionWindow,
    includeManual,
    moduleId,
    sprint,
    cycleKey,
    isTask,
    onToast,
  ])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const handleSwitchCategory = (nextCat) => {
    setCategory(nextCat)
    setModuleId('all')
    setSprint('all')
    setCycleKey('all')
    setSelectedSessionId(null)
  }

  const handleSelectDays = (nextDays) => {
    setDays(nextDays)
    setFromDate('')
    setToDate('')
    setSelectedSessionId(null)
  }

  const handleChangeDateRange = (nextFrom, nextTo) => {
    setFromDate(nextFrom)
    setToDate(nextTo)
    setSelectedSessionId(null)
  }

  const handleChangeModuleId = (nextMod) => {
    setModuleId(nextMod)
    setCycleKey('all')
    setSelectedSessionId(null)
  }

  const handleChangeSprint = (nextSprint) => {
    setSprint(nextSprint)
    setCycleKey('all')
    setSelectedSessionId(null)
  }

  const handleSaveSnapshot = async (note) => {
    setSavingSnapshot(true)
    try {
      const res = await api('/api/gms-automation/reports/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          cycleKey: cycleKey !== 'all' ? cycleKey : '',
          note,
        }),
      })
      if (res?.error) {
        onToast?.(res.error, 'error')
        return false
      }
      const label = isTask ? 'Task Automation' : 'Regression'
      onToast?.(`Đã chụp mốc báo cáo ${label} (${res?.savedCount || 0} bản ghi)!`)
      if (includeManual) loadReport()
      return true
    } catch (err) {
      onToast?.('Lỗi lưu báo cáo: ' + err.message, 'error')
      return false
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
        setSelectedSessionId(null)
        loadReport()
      }
    } catch (err) {
      onToast?.('Lỗi xóa bản ghi: ' + err.message, 'error')
    } finally {
      setDeletingId(null)
    }
  }

  const handleCopySummary = async () => {
    const text = buildReportSummaryText(report)
    if (!text) {
      onToast?.('Chưa có dữ liệu báo cáo để copy.', 'error')
      return false
    }
    try {
      await navigator.clipboard.writeText(text)
      onToast?.('Đã copy tóm tắt báo cáo (sẵn sàng dán vào Slack / Jira)!')
      return true
    } catch (e) {
      onToast?.('Không thể copy vào clipboard: ' + e.message, 'error')
      return false
    }
  }

  const handleExportPng = () => {
    const dataUrl = renderStabilityReportPng(report)
    if (!dataUrl) {
      onToast?.('Chưa có dữ liệu để xuất ảnh PNG.', 'error')
      return
    }
    const a = document.createElement('a')
    a.href = dataUrl
    const stamp = new Date().toISOString().slice(0, 10)
    a.download = `gms-${category}-stability-report-${stamp}.png`
    a.click()
    onToast?.('Đã tải ảnh PNG báo cáo độ ổn định!')
  }

  const handleExportCsv = () => {
    const ok = exportReportCsv(report)
    if (!ok) {
      onToast?.('Chưa có dữ liệu lịch sử để xuất CSV.', 'error')
    }
  }

  const overview = report?.overview || {}
  const trend = report?.trend || []
  const moduleBreakdown = report?.moduleBreakdown || []
  const cycleStability = report?.cycleStability || []
  const flakyCases = report?.flakyCases || []
  const sessions = report?.sessions || []
  const history = report?.history || []
  const cycleOptions = report?.cycleOptions || []
  const moduleOptions = report?.moduleOptions || []
  const sprintOptions = report?.sprintOptions || []
  const excludedLockedSuites = report?.excludedLockedSuites || []

  return (
    <div className="space-y-5">
      <ReportFilterBar
        category={category}
        onSwitchCategory={handleSwitchCategory}
        days={days}
        onSelectDays={handleSelectDays}
        fromDate={fromDate}
        toDate={toDate}
        onChangeDateRange={handleChangeDateRange}
        mode={mode}
        onChangeMode={(m) => {
          setMode(m)
          setSelectedSessionId(null)
        }}
        sessionWindow={sessionWindow}
        onChangeSessionWindow={(w) => {
          setSessionWindow(w)
          setSelectedSessionId(null)
        }}
        includeManual={includeManual}
        onToggleIncludeManual={setIncludeManual}
        moduleId={moduleId}
        onChangeModuleId={handleChangeModuleId}
        sprint={sprint}
        onChangeSprint={handleChangeSprint}
        cycleKey={cycleKey}
        onChangeCycleKey={(ck) => {
          setCycleKey(ck)
          setSelectedSessionId(null)
        }}
        moduleOptions={moduleOptions}
        sprintOptions={sprintOptions}
        cycleOptions={cycleOptions}
        excludedLockedSuites={excludedLockedSuites}
        loading={loading}
        onReload={loadReport}
        onSaveSnapshot={handleSaveSnapshot}
        savingSnapshot={savingSnapshot}
        onCopySummary={handleCopySummary}
        onExportPng={handleExportPng}
        onExportCsv={handleExportCsv}
      />

      <ReportKpiCards overview={overview} mode={mode} />

      <ReportTrendChart trend={trend} isTask={isTask} mode={mode} />

      <ReportModuleHealth
        modules={moduleBreakdown}
        activeModuleId={moduleId}
        onSelectModule={handleChangeModuleId}
        mode={mode}
      />

      <ReportCycleTable
        cycleStability={cycleStability}
        isTask={isTask}
        mode={mode}
        jiraUrl={jiraUrl}
        selectedSessionId={selectedSessionId}
        onSelectSession={setSelectedSessionId}
      />

      <ReportFlakyWatchlist
        flakyCases={flakyCases}
        isTask={isTask}
        jiraUrl={jiraUrl}
        allCycles={allCycles}
        onOpenVideo={onOpenVideo}
      />

      <ReportRunLog
        sessions={sessions}
        history={history}
        mode={mode}
        isTask={isTask}
        jiraUrl={jiraUrl}
        repoWebUrl={repoWebUrl}
        selectedSessionId={selectedSessionId}
        onClearSelectedSession={() => setSelectedSessionId(null)}
        deletingId={deletingId}
        onDeleteEntry={handleDeleteEntry}
      />
    </div>
  )
}
