import { formatGmsDateTime, formatDuration } from '../gms-utils.js'

export const TARGET_RATE = 95
export const WARN_RATE = 80

export const PERIOD_OPTIONS = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' },
  { value: 0, label: 'Tất cả' },
]

export const MODE_OPTIONS = [
  {
    value: 'first_run',
    label: 'Lần đầu (First-Run)',
    shortLabel: 'Lần đầu',
    desc: 'Tính theo kết quả lần chạy đầu tiên trong phiên — phản ánh độ ổn định thực chất của automation.',
  },
  {
    value: 'final',
    label: 'Sau chạy lại (Final)',
    shortLabel: 'Sau rerun',
    desc: 'Tính theo trạng thái cuối cùng sau khi chạy lại trong phiên — phản ánh chất lượng sản phẩm.',
  },
  {
    value: 'raw',
    label: 'Mọi lượt thực thi (Raw)',
    shortLabel: 'Raw CI',
    desc: 'Tính theo từng lượt chạy CI thực tế (không cộng trùng TC không chạy khi rerun lẻ).',
  },
]

export const SESSION_WINDOW_OPTIONS = [
  { value: 'same_day', label: 'Gom cùng ngày' },
  { value: '2h', label: 'Gom trong 2 giờ' },
  { value: 'none', label: 'Không gom phiên' },
]

export function getRateColorClass(rate) {
  const n = Number(rate) || 0
  if (n >= TARGET_RATE) return 'text-emerald-600 dark:text-emerald-400'
  if (n >= WARN_RATE) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

export function getRateBarClass(rate) {
  const n = Number(rate) || 0
  if (n >= TARGET_RATE) return 'bg-emerald-500'
  if (n >= WARN_RATE) return 'bg-amber-500'
  return 'bg-red-500'
}

export function getRateBadgeClass(rate) {
  const n = Number(rate) || 0
  if (n >= TARGET_RATE) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
  }
  if (n >= WARN_RATE) {
    return 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60'
  }
  return 'bg-red-50 text-red-700 border-red-200/70 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60'
}

export function getSessionStatusColor(status) {
  if (status === 'pass') return 'bg-emerald-500'
  if (status === 'flaky_pass') return 'bg-teal-400 ring-1 ring-amber-400/90'
  if (status === 'fail') return 'bg-red-500'
  if (status === 'blocked') return 'bg-amber-500'
  return 'bg-sky-400'
}

export function getSessionStatusLabel(status) {
  if (status === 'pass') return 'Pass lần đầu'
  if (status === 'flaky_pass') return 'Pass sau rerun (Flaky)'
  if (status === 'fail') return 'Có Fail'
  if (status === 'blocked') return 'Blocked'
  return 'Chạy một phần'
}

export function buildReportSummaryText(report) {
  if (!report) return ''
  const isTask = report.category === 'task'
  const ov = report.overview || {}
  const mods = report.moduleBreakdown || []
  const watch = report.flakyCases || []
  const deltas = ov.deltas || null

  const periodLabel =
    report.fromDate || report.toDate
      ? `${report.fromDate || '...'} → ${report.toDate || 'hôm nay'}`
      : report.days > 0
      ? `${report.days} ngày gần nhất`
      : 'Tất cả thời gian'

  const windowLabel =
    report.sessionWindow === '2h'
      ? 'Gom phiên 2 giờ'
      : report.sessionWindow === 'none'
      ? 'Không gom phiên'
      : 'Gom phiên trong ngày'

  const deltaStr =
    deltas && deltas.firstRunDelta !== null && deltas.firstRunDelta !== undefined
      ? ` (${deltas.firstRunDelta >= 0 ? '+' : ''}${deltas.firstRunDelta}% so với kỳ trước)`
      : ''

  const lines = [
    `📊 *BÁO CÁO ĐỘ ỔN ĐỊNH AUTOMATION — ${isTask ? 'GMS TASK (PROD)' : 'REGRESSION (PROD)'}*`,
    `• Kỳ báo cáo: ${periodLabel} · ${windowLabel} · Mục tiêu: ≥${TARGET_RATE}%`,
    `• *Độ ổn định Lần đầu (First-Run):* *${ov.firstRunStabilityRate ?? 0}%* (${ov.firstRunPass || 0}/${ov.firstRunExecuted || 0} TC đã chạy)${deltaStr}`,
    `• *Pass Rate Sau chạy lại (Final):* *${ov.finalPassRate ?? 0}%* (${ov.finalPass || 0}/${ov.finalExecuted || 0} TC) · Hồi phục sau rerun: *+${ov.flakyRecoveredCount || 0} TC Flaky*`,
    `• Khối lượng: ${ov.totalSessions || 0} phiên (${ov.totalRuns || 0} lượt CI, ${ov.totalRetries || 0} lần rerun) · Độ phủ: ${ov.executionCoverage ?? 0}% · TB: ${formatDuration(ov.avgDurationMs)}`,
  ]

  if (mods.length > 0) {
    lines.push('')
    lines.push('*Độ ổn định theo Module GMS:*')
    for (const m of mods) {
      const arrow =
        m.finalPassRate > m.firstRunStabilityRate
          ? ` → ${m.finalPassRate}% sau rerun`
          : ''
      lines.push(
        `• ${m.moduleLabel}: *${m.firstRunStabilityRate}%*${arrow} (${m.passCases}/${m.executedCases} TC · ${m.sessionCount} phiên)`
      )
    }
  }

  const topWatch = watch.slice(0, 8)
  if (topWatch.length > 0) {
    lines.push('')
    lines.push(`*Top TC cần chú ý (${watch.length} TC):*`)
    for (const tc of topWatch) {
      const tag =
        tc.issueType === 'broken'
          ? '[BROKEN]'
          : tc.issueType === 'blocked'
          ? '[BLOCKED]'
          : '[FLAKY]'
      const reasonPart = tc.lastReason ? ` — ${tc.lastReason.slice(0, 90)}` : ''
      lines.push(
        `• ${tag} *${tc.key}* (${tc.cycleKey}): ${tc.failOccurrences} Fail${
          tc.recoveredOccurrences > 0 ? `, ${tc.recoveredOccurrences} rerun Pass` : ''
        }${reasonPart}`
      )
    }
  }

  return lines.join('\n')
}

export function exportReportCsv(report) {
  const isTask = report?.category === 'task'
  const isRaw = report?.mode === 'raw'
  const rows = isRaw ? report?.history || [] : report?.sessions || []
  if (rows.length === 0) return false

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const headers = isRaw
    ? [
        'Thời gian chạy',
        'Module GMS',
        ...(isTask ? ['Task Key', 'Sprint'] : []),
        'Cycle Key',
        'Tên Suite/Task',
        'Phạm vi chạy',
        'Pass (Snapshot)',
        'Fail (Snapshot)',
        'Blocked',
        'Chưa chạy',
        'Đã chạy',
        'Tổng TC',
        'TC thực chạy lượt này',
        'Pass Rate trên TC đã chạy (%)',
        'Thời lượng (s)',
        'Pipeline',
        'Nguồn lưu',
        'Ghi chú',
      ]
    : [
        'Ngày / Thời gian cuối phiên',
        'Module GMS',
        ...(isTask ? ['Task Key', 'Sprint'] : []),
        'Cycle Key',
        'Tên Suite/Task',
        'Số lượt trong phiên',
        'Số lần Rerun',
        'First-Run Pass',
        'First-Run Đã chạy',
        'Độ ổn định Lần đầu (%)',
        'Final Pass',
        'Final Fail',
        'Final Blocked',
        'Chưa chạy',
        'Tổng TC',
        'Pass Rate Sau rerun (%)',
        'TC Flaky hồi phục',
        'Thời lượng TB (s)',
        'Pipeline cuối',
        'Trạng thái phiên',
      ]

  const csvLines = [headers.map(esc).join(',')]

  for (const row of rows) {
    if (isRaw) {
      const executed = (row.passCount || 0) + (row.failCount || 0) + (row.blockedCount || 0)
      const cols = [
        formatGmsDateTime(row.runAt),
        row.moduleLabel,
        ...(isTask ? [row.taskKey, row.sprint] : []),
        row.cycleKey,
        row.suiteName,
        row.runScope || 'full',
        row.passCount,
        row.failCount,
        row.blockedCount,
        row.notExecutedCount,
        executed,
        row.totalCases,
        row.executedInRun || executed,
        row.passRate,
        row.durationMs ? (row.durationMs / 1000).toFixed(1) : '0',
        row.pipelineId ? `#${row.pipelineId}` : '',
        row.triggerSource,
        row.note,
      ]
      csvLines.push(cols.map(esc).join(','))
    } else {
      const cols = [
        formatGmsDateTime(row.endedAt),
        row.moduleLabel,
        ...(isTask ? [row.taskKey, row.sprint] : []),
        row.cycleKey,
        row.suiteName,
        row.runCount,
        row.retryCount,
        row.firstPass,
        row.firstExecuted,
        row.firstStabilityRate,
        row.finalPass,
        row.finalFail,
        row.finalBlocked,
        row.finalNotExecuted,
        row.totalCases,
        row.finalPassRate,
        row.recoveredCount,
        row.primaryDurationMs ? (row.primaryDurationMs / 1000).toFixed(1) : '0',
        row.pipelineId ? `#${row.pipelineId}` : '',
        getSessionStatusLabel(row.status),
      ]
      csvLines.push(cols.map(esc).join(','))
    }
  }

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `gms-${report.category}-stability-${report.mode}.csv`
  a.click()
  URL.revokeObjectURL(url)
  return true
}

/**
 * Render a crisp 1200px PNG executive summary image on HTML5 Canvas (no external dependencies).
 */
export function renderStabilityReportPng(report) {
  if (!report) return null
  const isTask = report.category === 'task'
  const ov = report.overview || {}
  const mods = (report.moduleBreakdown || []).slice(0, 12)
  const watch = (report.flakyCases || []).slice(0, 8)

  const width = 1200
  const headerH = 112
  const kpiH = 104
  const modRowH = 36
  const modTableH = 54 + Math.max(1, mods.length) * modRowH + 16
  const watchH = watch.length > 0 ? 52 + watch.length * 30 + 18 : 0
  const footerH = 44
  const height = headerH + kpiH + modTableH + watchH + footerH + 36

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

  const rateColorHex = (r) => (r >= TARGET_RATE ? '#059669' : r >= WARN_RATE ? '#d97706' : '#dc2626')

  // Background
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, width, height)

  // Header Banner
  const grad = ctx.createLinearGradient(0, 0, width, 0)
  grad.addColorStop(0, '#047857')
  grad.addColorStop(1, '#0d9488')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, headerH)

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `GMS AUTOMATION STABILITY REPORT — ${isTask ? 'TASK AUTOMATION' : 'REGRESSION'}`,
    32,
    42
  )

  const periodStr =
    report.fromDate || report.toDate
      ? `${report.fromDate || '...'} → ${report.toDate || 'Hôm nay'}`
      : report.days > 0
      ? `${report.days} ngày gần nhất`
      : 'Tất cả thời gian'
  const winStr =
    report.sessionWindow === '2h'
      ? 'Gom phiên 2h'
      : report.sessionWindow === 'none'
      ? 'Không gom'
      : 'Gom cùng ngày'

  ctx.fillStyle = '#d1fae5'
  ctx.font = '14px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `Kỳ báo cáo: ${periodStr}   |   ${winStr}   |   Mục tiêu: ≥${TARGET_RATE}%   |   Xuất lúc: ${formatGmsDateTime(new Date().toISOString())}`,
    32,
    72
  )

  ctx.fillStyle = '#a7f3d0'
  ctx.font = '12px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    'Công thức: Độ ổn định (%) = Số TC Pass / Số TC đã chạy (không tính Not Executed) · Gom phiên chống cộng trùng khi rerun',
    32,
    95
  )

  // KPI Cards
  const kpis = [
    {
      label: 'ỔN ĐỊNH LẦN ĐẦU',
      value: `${ov.firstRunStabilityRate ?? 0}%`,
      sub: `${ov.firstRunPass || 0}/${ov.firstRunExecuted || 0} TC đã chạy`,
      color: rateColorHex(ov.firstRunStabilityRate ?? 0),
      bg: '#ffffff',
    },
    {
      label: 'SAU CHẠY LẠI (FINAL)',
      value: `${ov.finalPassRate ?? 0}%`,
      sub: `${ov.finalPass || 0}/${ov.finalExecuted || 0} TC · +${ov.flakyRecoveredCount || 0} Flaky`,
      color: rateColorHex(ov.finalPassRate ?? 0),
      bg: '#ecfdf5',
    },
    {
      label: 'PHIÊN CHẠY / RERUN',
      value: `${ov.totalSessions || 0}`,
      sub: `${ov.totalRuns || 0} lượt CI · ${ov.totalRetries || 0} rerun`,
      color: '#0f172a',
      bg: '#ffffff',
    },
    {
      label: 'ĐỘ PHỦ THỰC THI',
      value: `${ov.executionCoverage ?? 0}%`,
      sub: `TB ${formatDuration(ov.avgDurationMs)} / phiên`,
      color: '#2563eb',
      bg: '#eff6ff',
    },
    {
      label: 'TC CẦN CHÚ Ý',
      value: `${ov.flakyCount || 0}`,
      sub: `${ov.brokenCasesCount || 0} Broken · ${ov.flakyOnlyCount || 0} Flaky`,
      color: (ov.brokenCasesCount || 0) > 0 ? '#dc2626' : '#d97706',
      bg: (ov.brokenCasesCount || 0) > 0 ? '#fef2f2' : '#fffbeb',
    },
  ]

  const gap = 14
  const cardW = (width - 64 - gap * (kpis.length - 1)) / kpis.length
  const kpiY = headerH + 16
  kpis.forEach((k, i) => {
    const x = 32 + i * (cardW + gap)
    drawRoundRect(x, kpiY, cardW, 80, 10)
    ctx.fillStyle = k.bg
    ctx.fill()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.label, x + 14, kpiY + 22)

    ctx.fillStyle = k.color
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.value, x + 14, kpiY + 52)

    ctx.fillStyle = '#64748b'
    ctx.font = '11px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.sub.slice(0, 28), x + 14, kpiY + 71)
  })

  // Module Table
  let y = kpiY + 98
  drawRoundRect(32, y, width - 64, 42 + Math.max(1, mods.length) * modRowH, 10)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#cbd5e1'
  ctx.stroke()

  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(33, y + 1, width - 66, 40)

  const cols = [
    { label: 'MODULE GMS', x: 48 },
    { label: 'SUITES', x: 350 },
    { label: 'PHIÊN', x: 430 },
    { label: 'TC PASS / ĐÃ CHẠY', x: 515 },
    { label: 'LẦN ĐẦU (%)', x: 690 },
    { label: 'SAU RERUN (%)', x: 830 },
    { label: 'FLAKY', x: 965 },
    { label: 'TB THỜI LƯỢNG', x: 1045 },
  ]
  ctx.fillStyle = '#475569'
  ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif'
  cols.forEach((c) => ctx.fillText(c.label, c.x, y + 25))

  y += 42
  mods.forEach((m, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(33, y, width - 66, modRowH)
    }
    ctx.strokeStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.moveTo(32, y)
    ctx.lineTo(width - 32, y)
    ctx.stroke()

    const ty = y + 23
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.moduleLabel || '').slice(0, 34), 48, ty)

    ctx.fillStyle = '#475569'
    ctx.font = '13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(m.suiteCount || 0), 362, ty)
    ctx.fillText(String(m.sessionCount || 0), 442, ty)
    ctx.fillText(`${m.passCases}/${m.executedCases}`, 535, ty)

    ctx.fillStyle = rateColorHex(m.firstRunStabilityRate)
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(`${m.firstRunStabilityRate}%`, 705, ty)

    ctx.fillStyle = rateColorHex(m.finalPassRate)
    ctx.fillText(`${m.finalPassRate}%`, 845, ty)

    ctx.fillStyle = m.flakyRecoveredCount > 0 ? '#d97706' : '#94a3b8'
    ctx.font = '12px "Segoe UI", Arial, sans-serif'
    ctx.fillText(m.flakyRecoveredCount > 0 ? `+${m.flakyRecoveredCount}` : '0', 975, ty)

    ctx.fillStyle = '#475569'
    ctx.fillText(formatDuration(m.avgDurationMs), 1055, ty)

    y += modRowH
  })

  // Watchlist
  if (watch.length > 0) {
    y += 24
    ctx.fillStyle = '#991b1b'
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(`TEST CASES CẦN CHÚ Ý (${report.flakyCases?.length || watch.length} TC):`, 32, y + 14)
    y += 28
    watch.forEach((tc) => {
      const tag =
        tc.issueType === 'broken'
          ? '[BROKEN]'
          : tc.issueType === 'blocked'
          ? '[BLOCKED]'
          : '[FLAKY]'
      ctx.fillStyle =
        tc.issueType === 'broken'
          ? '#dc2626'
          : tc.issueType === 'blocked'
          ? '#d97706'
          : '#0d9488'
      ctx.font = 'bold 12px Consolas, monospace'
      ctx.fillText(`${tag} ${tc.key}`, 40, y + 16)

      ctx.fillStyle = '#1e293b'
      ctx.font = '12px "Segoe UI", Arial, sans-serif'
      const line = `${tc.cycleKey} · ${tc.title}${tc.lastReason ? ' — ' + tc.lastReason : ''}`
      ctx.fillText(line.slice(0, 112), 215, y + 16)
      y += 30
    })
  }

  // Footer
  ctx.fillStyle = '#64748b'
  ctx.font = '12px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `Generated by QC KPI Dashboard · GMS Automation Stability Report · Target ≥${TARGET_RATE}%`,
    32,
    height - 16
  )

  return canvas.toDataURL('image/png')
}
