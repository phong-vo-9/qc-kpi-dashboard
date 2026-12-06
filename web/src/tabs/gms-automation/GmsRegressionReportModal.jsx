import { useEffect, useRef, useState } from 'react'
import {
  X,
  FileBarChart2,
  RotateCw,
  Send,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Play,
  Video,
  Image as ImageIcon,
  Loader2,
  History,
  Sparkles,
  Copy,
  Check,
} from 'lucide-react'
import { api } from '../../lib/api.js'
import { formatDuration, formatGmsDateTime } from './gms-utils.js'

/**
 * Render a crisp 1200px PNG summary image on HTML5 Canvas (similar to GOP-4602 report image)
 * without external dependencies.
 */
function renderReportPngBase64(report) {
  if (!report) return null
  const modules = report.modules || []
  const issueCases = report.issueCases || []
  const summary = report.summary || {}
  const task = report.task || {}

  const width = 1200
  const headerH = 110
  const kpiH = 92
  const tableHeaderH = 40
  const rowH = 38
  const tableH = tableHeaderH + Math.max(1, modules.length) * rowH + 20
  const issuesCount = Math.min(issueCases.length, 10)
  const issuesH = issuesCount > 0 ? 46 + issuesCount * 28 + 20 : 0
  const footerH = 44
  const height = headerH + kpiH + tableH + issuesH + footerH + 30

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const drawRoundRect = (x, y, w, h, r) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  // Background
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, width, height)

  // Header Banner
  const grad = ctx.createLinearGradient(0, 0, width, 0)
  grad.addColorStop(0, '#047857')
  grad.addColorStop(1, '#059669')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, headerH)

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `AUTO REGRESSION REPORT — ${task.issueKey || 'GMS'}`,
    32,
    44
  )

  ctx.fillStyle = '#d1fae5'
  ctx.font = '14px "Segoe UI", Arial, sans-serif'
  const subTitle = `${task.summary || ''}   |   Env: ${task.environment || 'Production'}   |   Cập nhật: ${formatGmsDateTime(report.generatedAt)}`
  ctx.fillText(subTitle.slice(0, 130), 32, 74)

  ctx.fillStyle = '#a7f3d0'
  ctx.font = '12px "Segoe UI", Arial, sans-serif'
  ctx.fillText('Pass Rate tính theo TC Pass / TC đã chạy (lần cuối cùng của từng Test Case trên Jira Zephyr Scale)', 32, 95)

  // KPI Cards
  const totalExecuted =
    summary.totalExecuted ?? (summary.totalPass || 0) + (summary.totalFail || 0) + (summary.totalBlocked || 0)
  const kpis = [
    { label: 'TỔNG MODULE', value: `${summary.totalModules || 0}`, color: '#0f172a', bg: '#ffffff' },
    { label: 'ĐÃ CHẠY / TỔNG', value: `${totalExecuted}/${summary.totalCases || 0}`, color: '#0f172a', bg: '#ffffff' },
    { label: 'PASS', value: `${summary.totalPass || 0}`, color: '#059669', bg: '#ecfdf5' },
    { label: 'FAIL', value: `${summary.totalFail || 0}`, color: '#dc2626', bg: '#fef2f2' },
    { label: 'BLOCKED', value: `${summary.totalBlocked || 0}`, color: '#d97706', bg: '#fffbeb' },
    { label: 'PASS RATE', value: `${summary.passRate ?? 0}%`, color: (summary.passRate ?? 0) >= 95 ? '#059669' : (summary.passRate ?? 0) >= 80 ? '#d97706' : '#dc2626', bg: '#eff6ff' },
  ]
  const cardGap = 14
  const cardW = (width - 64 - cardGap * (kpis.length - 1)) / kpis.length
  const kpiY = headerH + 16
  kpis.forEach((k, idx) => {
    const x = 32 + idx * (cardW + cardGap)
    drawRoundRect(x, kpiY, cardW, 72, 10)
    ctx.fillStyle = k.bg
    ctx.fill()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.label, x + 14, kpiY + 24)

    ctx.fillStyle = k.color
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.value, x + 14, kpiY + 57)
  })

  // Module Table
  let y = kpiY + 92
  drawRoundRect(32, y, width - 64, tableHeaderH + Math.max(1, modules.length) * rowH, 10)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#cbd5e1'
  ctx.stroke()

  // Table header
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(33, y + 1, width - 66, tableHeaderH - 1)

  const cols = [
    { label: '#', x: 48 },
    { label: 'CYCLE', x: 84 },
    { label: 'MODULE REGRESSION', x: 190 },
    { label: 'TỔNG TC', x: 540 },
    { label: 'PASS', x: 635 },
    { label: 'FAIL', x: 715 },
    { label: 'BLOCKED', x: 790 },
    { label: 'PASS RATE', x: 895 },
    { label: 'PIPELINE', x: 1030 },
  ]
  ctx.fillStyle = '#475569'
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'
  cols.forEach((c) => ctx.fillText(c.label, c.x, y + 25))

  y += tableHeaderH
  modules.forEach((m, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(33, y, width - 66, rowH)
    }
    ctx.strokeStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.moveTo(32, y)
    ctx.lineTo(width - 32, y)
    ctx.stroke()

    const textY = y + 24
    ctx.fillStyle = '#64748b'
    ctx.font = '13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(idx + 1), 48, textY)

    ctx.fillStyle = '#047857'
    ctx.font = 'bold 13px Consolas, monospace'
    ctx.fillText(m.cycleKey || '', 84, textY)

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.displayName || '').slice(0, 38), 190, textY)

    ctx.fillStyle = '#334155'
    ctx.font = '13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.totalCases || 0), 555, textY)

    ctx.fillStyle = '#059669'
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.passCount || 0), 645, textY)

    ctx.fillStyle = m.failCount > 0 ? '#dc2626' : '#94a3b8'
    ctx.font = m.failCount > 0 ? 'bold 13px "Segoe UI", Arial, sans-serif' : '13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.failCount || 0), 725, textY)

    ctx.fillStyle = m.blockedCount > 0 ? '#d97706' : '#94a3b8'
    ctx.fillText(String(m.blockedCount || 0), 810, textY)

    // Pass rate bar + text
    const pct = Number(m.passRate) || 0
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(895, y + 14, 70, 10)
    ctx.fillStyle = m.failCount > 0 ? '#ef4444' : '#10b981'
    ctx.fillRect(895, y + 14, Math.round((pct / 100) * 70), 10)
    ctx.fillStyle = '#334155'
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'
    ctx.fillText(`${pct}%`, 972, textY)

    ctx.fillStyle = '#475569'
    ctx.font = '12px Consolas, monospace'
    ctx.fillText(m.pipelineId ? `#${m.pipelineId}` : '—', 1030, textY)

    y += rowH
  })

  // Failed / Blocked cases section
  if (issuesCount > 0) {
    y += 22
    ctx.fillStyle = '#991b1b'
    ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif'
    ctx.fillText(
      `CÁC TEST CASE FAIL / BLOCKED CẦN THEO DÕI (${issueCases.length} case):`,
      32,
      y + 18
    )
    y += 32
    issueCases.slice(0, 10).forEach((ic) => {
      ctx.fillStyle = ic.status === 'Fail' ? '#dc2626' : '#d97706'
      ctx.font = 'bold 12px Consolas, monospace'
      ctx.fillText(`[${ic.status.toUpperCase()}] ${ic.key}`, 40, y + 16)

      ctx.fillStyle = '#1e293b'
      ctx.font = '12px "Segoe UI", Arial, sans-serif'
      const line = `${ic.moduleName}: ${ic.title}${ic.reason ? ' — ' + ic.reason : ''}`
      ctx.fillText(line.slice(0, 118), 195, y + 16)
      y += 28
    })
  }

  // Footer
  ctx.fillStyle = '#64748b'
  ctx.font = '12px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `Generated by QC KPI Dashboard · GMS Auto Regression · ${formatGmsDateTime(report.generatedAt)}`,
    32,
    height - 16
  )

  return canvas.toDataURL('image/png')
}

export default function GmsRegressionReportModal({
  isOpen,
  taskId,
  onClose,
  onSyncTask,
  onRerunSingleCase,
  onRerunFailedCases,
  onOpenVideo,
  onCommentPosted,
  allCycles = [],
}) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [posting, setPosting] = useState(false)
  const [rerunningKey, setRerunningKey] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Comment editor & confirmation
  const [commentBody, setCommentBody] = useState('')
  const [isCommentEdited, setIsCommentEdited] = useState(false)
  const [attachPng, setAttachPng] = useState(true)
  const [previewPng, setPreviewPng] = useState('')
  const [showPngPreview, setShowPngPreview] = useState(false)
  const [confirmChecked, setConfirmChecked] = useState(false)
  const [copied, setCopied] = useState(false)

  const loadedTaskIdRef = useRef(null)

  const loadReport = async (preserveUserEdits = false) => {
    if (!taskId) return
    setLoading(true)
    setErrorMsg('')
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/report`)
      if (res?.error) {
        setErrorMsg(res.error)
      } else {
        setReport(res)
        if (!preserveUserEdits || !isCommentEdited) {
          setCommentBody(res.suggestedComment || '')
          setIsCommentEdited(false)
        }
        const png = renderReportPngBase64(res)
        setPreviewPng(png || '')
      }
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isOpen || !taskId) return
    const isNewTask = loadedTaskIdRef.current !== taskId
    loadedTaskIdRef.current = taskId
    setSuccessMsg('')
    setConfirmChecked(false)
    setShowPngPreview(false)
    loadReport(!isNewTask)
  }, [isOpen, taskId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-refresh report numbers whenever parent allCycles snapshots change while modal is open
  useEffect(() => {
    if (!isOpen || !taskId || !report) return
    loadReport(true)
  }, [allCycles]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null

  const handleSyncLatest = async () => {
    if (!taskId) return
    setSyncing(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/sync`, {
        method: 'POST',
      })
      if (res?.error) {
        setErrorMsg(res.error)
      } else if (res?.report) {
        setReport(res.report)
        // Always refresh comment with latest numbers when user explicitly clicks Sync Latest
        setCommentBody(res.report.suggestedComment || '')
        setIsCommentEdited(false)
        setPreviewPng(renderReportPngBase64(res.report) || '')
        setSuccessMsg('Đã đồng bộ kết quả chạy mới nhất từ Jira Zephyr và cập nhật báo cáo!')
        onSyncTask?.(res.state)
      }
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setSyncing(false)
    }
  }

  const handleRerunCase = async (ic) => {
    setRerunningKey(`${ic.cycleKey}:${ic.key}`)
    setErrorMsg('')
    try {
      await onRerunSingleCase?.(ic.cycleKey, ic.key)
      setSuccessMsg(`Đã đưa ${ic.key} (${ic.cycleKey}) vào hàng chờ chạy lại. Sau khi chạy xong bấm "Đồng bộ kết quả mới nhất" để cập nhật báo cáo!`)
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setRerunningKey(null)
    }
  }

  const handleRerunAllFailed = async () => {
    if (!taskId) return
    setRerunningKey('ALL_FAILED')
    setErrorMsg('')
    try {
      await onRerunFailedCases?.(taskId)
      setSuccessMsg('Đã đưa toàn bộ TC Fail/Blocked vào hàng chờ chạy lại!')
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setRerunningKey(null)
    }
  }

  const handleCopyComment = async () => {
    try {
      await navigator.clipboard.writeText(commentBody)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handleConfirmPostComment = async () => {
    if (!taskId || !confirmChecked) return
    setPosting(true)
    setErrorMsg('')
    setSuccessMsg('')
    try {
      const pngBase64 = attachPng ? (previewPng || renderReportPngBase64(report)) : null
      const res = await api(`/api/gms-automation/regression-tasks/${taskId}/comment`, {
        method: 'POST',
        body: JSON.stringify({
          commentBody,
          ...(pngBase64 ? { attachmentBase64: pngBase64 } : {}),
        }),
      })
      if (res?.error) {
        setErrorMsg(res.error)
      } else {
        setSuccessMsg(
          `Đã gửi comment báo cáo lên Jira ${report?.task?.issueKey}${
            res?.comment?.attachmentFilename ? ` (đính kèm ${res.comment.attachmentFilename})` : ''
          }!`
        )
        setConfirmChecked(false)
        await loadReport(true)
        onCommentPosted?.(res)
      }
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setPosting(false)
    }
  }

  const task = report?.task || {}
  const summary = report?.summary || {}
  const modules = report?.modules || []
  const issueCases = report?.issueCases || []
  const jiraComments = report?.jiraComments || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 dark:border-neutral-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileBarChart2 size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">
                  Báo cáo tổng thể Regression
                </h2>
                {task.issueKey && (
                  <a
                    href={task.jiraIssueUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <span>{task.issueKey}</span>
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                {task.summary || 'Đang tải...'} · Tính theo kết quả chạy mới nhất (lần cuối cùng) của từng Test Case
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing || loading}
              onClick={handleSyncLatest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-all disabled:opacity-50 cursor-pointer"
            >
              <RotateCw size={13} className={syncing ? 'animate-spin' : ''} />
              <span>{syncing ? 'Đang đồng bộ Zephyr...' : 'Đồng bộ kết quả mới nhất'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !report ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin text-emerald-600" />
              <span>Đang tổng hợp báo cáo mới nhất...</span>
            </div>
          ) : (
            <>
              {/* Alerts */}
              {report?.isRunning && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <Loader2 size={15} className="animate-spin shrink-0" />
                  <span>
                    Đang có <strong>{report.activeQueueCount}</strong> job chạy / chờ chạy trong hàng chờ CI/CD. Bạn nên chờ chạy xong và bấm <strong>Đồng bộ kết quả mới nhất</strong> trước khi xác nhận comment lên Jira.
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <XCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-3.5 rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-950/40">
                  <div className="text-[11px] font-semibold uppercase text-gray-500 dark:text-gray-400">
                    Modules
                  </div>
                  <div className="text-xl font-bold text-gray-900 dark:text-gray-100 tabular-nums mt-1">
                    {summary.totalModules || 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-950/40">
                  <div className="text-[11px] font-semibold uppercase text-gray-500 dark:text-gray-400">
                    Đã chạy / Tổng TC
                  </div>
                  <div className="text-xl font-bold text-gray-900 dark:text-gray-100 tabular-nums mt-1">
                    {summary.totalExecuted ?? (summary.totalPass || 0) + (summary.totalFail || 0) + (summary.totalBlocked || 0)}
                    <span className="text-sm font-medium text-gray-400">/{summary.totalCases || 0}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/30">
                  <div className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                    Pass
                  </div>
                  <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-1">
                    {summary.totalPass || 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-red-200/80 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/30">
                  <div className="text-[11px] font-semibold uppercase text-red-700 dark:text-red-400">
                    Fail
                  </div>
                  <div className="text-xl font-bold text-red-600 dark:text-red-300 tabular-nums mt-1">
                    {summary.totalFail || 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/30">
                  <div className="text-[11px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                    Blocked / Chưa chạy
                  </div>
                  <div className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-1">
                    {(summary.totalBlocked || 0) + (summary.totalNotExecuted || 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30">
                  <div className="text-[11px] font-semibold uppercase text-blue-700 dark:text-blue-400">
                    Pass Rate (Đã chạy) · Thời lượng
                  </div>
                  <div className="text-xl font-bold text-blue-700 dark:text-blue-300 tabular-nums mt-1">
                    {summary.passRate ?? 0}%
                    <span className="text-[11px] font-medium text-blue-500 ml-1.5">
                      ({formatDuration(summary.totalDurationMs)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Module breakdown table */}
              <div className="rounded-xl border border-gray-200/80 dark:border-neutral-800 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-50 dark:bg-neutral-800/70 border-b border-gray-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200">
                    Kết quả chi tiết theo Module ({modules.length})
                  </h3>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400">
                    Cập nhật lúc {formatGmsDateTime(report?.generatedAt)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50/60 dark:bg-neutral-900 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-neutral-800">
                      <tr>
                        <th className="py-2 px-3 font-semibold">#</th>
                        <th className="py-2 px-3 font-semibold">Cycle</th>
                        <th className="py-2 px-3 font-semibold">Module</th>
                        <th className="py-2 px-3 font-semibold text-center">Tổng</th>
                        <th className="py-2 px-3 font-semibold text-center">Pass</th>
                        <th className="py-2 px-3 font-semibold text-center">Fail</th>
                        <th className="py-2 px-3 font-semibold text-center">Blocked</th>
                        <th className="py-2 px-3 font-semibold text-right">Pass Rate</th>
                        <th className="py-2 px-3 font-semibold text-right">Pipeline / Lần cuối</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                      {modules.map((m, idx) => (
                        <tr
                          key={m.cycleKey}
                          className="hover:bg-gray-50/70 dark:hover:bg-neutral-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 text-gray-400 tabular-nums">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <a
                              href={m.jiraCycleUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              <span>{m.cycleKey}</span>
                              <ExternalLink size={10} />
                            </a>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-gray-900 dark:text-gray-100">
                            {m.displayName}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums text-gray-700 dark:text-gray-300">
                            {m.totalCases}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            {m.passCount}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums font-bold">
                            {m.failCount > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                                {m.failCount}
                              </span>
                            ) : (
                              <span className="text-gray-300 dark:text-neutral-600">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums">
                            {m.blockedCount > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">
                                {m.blockedCount}
                              </span>
                            ) : (
                              <span className="text-gray-300 dark:text-neutral-600">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-gray-800 dark:text-gray-200">
                            {m.passRate}%
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[11px] text-gray-500 dark:text-gray-400">
                            {m.pipelineId && m.pipelineUrl ? (
                              <a
                                href={m.pipelineUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline font-mono mr-1.5"
                              >
                                #{m.pipelineId}
                              </a>
                            ) : null}
                            <span>{formatGmsDateTime(m.latestRunAt)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Failed / Blocked cases with direct Rerun + Video */}
              {issueCases.length > 0 && (
                <div className="rounded-xl border border-red-200/80 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/15 overflow-hidden">
                  <div className="px-4 py-2.5 bg-red-50/70 dark:bg-red-950/40 border-b border-red-200/70 dark:border-red-900/50 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                      <AlertTriangle size={14} />
                      <span>
                        Các Test Case Fail / Blocked cần kiểm tra & chạy lại ({issueCases.length} case)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={rerunningKey === 'ALL_FAILED'}
                      onClick={handleRerunAllFailed}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {rerunningKey === 'ALL_FAILED' ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Play size={12} />
                      )}
                      <span>Chạy lại toàn bộ {issueCases.length} TC Fail</span>
                    </button>
                  </div>

                  <div className="divide-y divide-red-100/80 dark:divide-red-900/40">
                    {issueCases.map((ic) => {
                      const isBusy = rerunningKey === `${ic.cycleKey}:${ic.key}`
                      const matchedCycle = allCycles.find((c) => c.cycleKey === ic.cycleKey)
                      const matchedTc = matchedCycle?.cases?.find((c) => c.key === ic.key)
                      return (
                        <div
                          key={`${ic.cycleKey}-${ic.key}`}
                          className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  ic.status === 'Fail'
                                    ? 'bg-red-600 text-white'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {ic.status}
                              </span>
                              <span className="font-mono font-bold text-gray-900 dark:text-gray-100">
                                {ic.key}
                              </span>
                              <span className="text-gray-400">·</span>
                              <span className="font-semibold text-gray-700 dark:text-gray-300">
                                {ic.moduleName} ({ic.cycleKey})
                              </span>
                            </div>
                            <p className="text-gray-700 dark:text-gray-300">{ic.title}</p>
                            {ic.reason && (
                              <p className="text-[11px] text-red-600 dark:text-red-400 line-clamp-2">
                                {ic.reason}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {ic.executionId && matchedCycle && matchedTc && onOpenVideo && (
                              <button
                                type="button"
                                onClick={() => onOpenVideo(matchedCycle, matchedTc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 text-[11px] font-medium cursor-pointer"
                              >
                                <Video size={12} />
                                <span>Video</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRerunCase(ic)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                              <span>Chạy lại TC</span>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Jira Comment Editor + PNG Attachment + Explicit Confirmation */}
              <div className="rounded-2xl border border-gray-200 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-950/40 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles size={15} className="text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                      Nội dung Comment báo cáo lên Jira ({task.issueKey})
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {isCommentEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setCommentBody(report?.suggestedComment || '')
                          setIsCommentEdited(false)
                        }}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Khôi phục theo số liệu mới nhất
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyComment}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 cursor-pointer"
                    >
                      {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      <span>{copied ? 'Đã copy' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={10}
                  value={commentBody}
                  onChange={(e) => {
                    setCommentBody(e.target.value)
                    setIsCommentEdited(true)
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-xs leading-relaxed text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />

                {/* Attachment toggle + preview */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-gray-700 dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachPng}
                      onChange={(e) => setAttachPng(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <ImageIcon size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span className="font-medium">
                      Tự động đính kèm ảnh PNG bảng tổng hợp kết quả vào comment Jira (giống GOP-4602)
                    </span>
                  </label>

                  {attachPng && previewPng && (
                    <button
                      type="button"
                      onClick={() => setShowPngPreview((p) => !p)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {showPngPreview ? 'Ẩn ảnh xem trước' : 'Xem trước ảnh báo cáo'}
                    </button>
                  )}
                </div>

                {attachPng && showPngPreview && previewPng && (
                  <div className="rounded-xl border border-gray-200 dark:border-neutral-700 overflow-hidden bg-white p-2">
                    <img
                      src={previewPng}
                      alt="Regression Report Preview"
                      className="w-full h-auto rounded-lg"
                    />
                  </div>
                )}

                {/* Explicit Confirmation Checkbox + Post button */}
                <div className="pt-2 border-t border-gray-200/80 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <label className="inline-flex items-start gap-2.5 text-xs text-gray-800 dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                    />
                    <span>
                      <strong>Tôi xác nhận số liệu báo cáo trên là kết quả cuối cùng</strong> và đồng ý gửi comment lên Jira{' '}
                      <strong className="font-mono">{task.issueKey}</strong>.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!confirmChecked || posting || !commentBody.trim()}
                    onClick={handleConfirmPostComment}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    {posting ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Đang gửi lên Jira...</span>
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        <span>Xác nhận & Comment lên Jira</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Comment history */}
              {jiraComments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                    <History size={13} />
                    Lịch sử đã comment lên {task.issueKey} ({jiraComments.length})
                  </h4>
                  <div className="space-y-2">
                    {jiraComments.map((c, idx) => (
                      <div
                        key={c.commentId || idx}
                        className="p-3 rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                          <span className="font-semibold text-gray-800 dark:text-gray-100">
                            {formatGmsDateTime(c.postedAt)}
                          </span>
                          {c.summarySnapshot && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300 tabular-nums">
                              {c.summarySnapshot.totalPass}/{c.summarySnapshot.totalCases} Pass · {c.summarySnapshot.totalFail} Fail ({c.summarySnapshot.passRate}%)
                            </span>
                          )}
                          {c.attachmentFilename && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-mono text-[11px]">
                              <ImageIcon size={11} />
                              {c.attachmentFilename}
                            </span>
                          )}
                        </div>
                        {task.jiraIssueUrl && c.commentId && (
                          <a
                            href={`${task.jiraIssueUrl}?focusedCommentId=${c.commentId}#comment-${c.commentId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                          >
                            <span>Mở comment trên Jira</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
