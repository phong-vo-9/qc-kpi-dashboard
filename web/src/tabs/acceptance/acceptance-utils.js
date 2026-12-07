// Utility helpers & PNG summary report renderer for Task Acceptance (Nghiệm thu task)

export const ACCEPTANCE_ENVIRONMENTS = [
  {
    id: 'UAT',
    label: 'UAT',
    desc: 'Môi trường UAT (kiểm thử nghiệm thu chuẩn)',
    badgeClass: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    activeClass: 'bg-blue-600 text-white border-blue-600 shadow-sm',
  },
  {
    id: 'Canary',
    label: 'Canary',
    desc: 'Môi trường Canary (trước khi mở rộng Production)',
    badgeClass: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-sm',
  },
  {
    id: 'Production',
    label: 'Production',
    desc: 'Môi trường Production thực tế (cẩn trọng dữ liệu thật)',
    badgeClass: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm',
  },
]

export const ITEM_STATUS_META = {
  pending: {
    label: 'Chưa test',
    short: 'Chờ',
    badge: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-neutral-800 dark:text-gray-300 dark:border-neutral-700',
  },
  pass: {
    label: 'PASS',
    short: 'Pass',
    badge: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  fail: {
    label: 'FAIL',
    short: 'Fail',
    badge: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
  blocked: {
    label: 'BLOCKED',
    short: 'Blocked',
    badge: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  skipped: {
    label: 'Bỏ qua',
    short: 'Skip',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
}

export const PRIORITY_BADGE = {
  P0: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  P1: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  P2: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

export const TEST_TYPE_LABEL = {
  auto_ui: 'Auto UI',
  auto_api: 'Auto API',
  ci_playwright: 'CI Playwright',
  manual: 'Manual',
}

export function formatDateTimeVN(iso) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return String(iso)
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)
  } catch {
    return String(iso)
  }
}

export function computeChecklistStats(checklist = []) {
  const selected = (checklist || []).filter((i) => i.selected !== false)
  const total = selected.length
  const pass = selected.filter((i) => i.status === 'pass').length
  const fail = selected.filter((i) => i.status === 'fail').length
  const blocked = selected.filter((i) => i.status === 'blocked').length
  const skipped = selected.filter((i) => i.status === 'skipped').length
  const pending = selected.filter((i) => !i.status || i.status === 'pending').length
  const executed = pass + fail + blocked
  const passRate = executed > 0 ? Math.round((pass / executed) * 100) : 0
  return { total, pass, fail, blocked, skipped, pending, executed, passRate }
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      resolve({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        filename: file.name || `screenshot-${Date.now()}.png`,
        mimeType: file.type || 'image/png',
        dataUrl: String(reader.result || ''),
        caption: '',
      })
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'))
    reader.readAsDataURL(file)
  })
}

export async function extractImagesFromClipboardEvent(e) {
  const items = e.clipboardData?.items || []
  const files = []
  for (let i = 0; i < items.length; i++) {
    if (items[i].type && items[i].type.startsWith('image/')) {
      const f = items[i].getAsFile()
      if (f) files.push(f)
    }
  }
  if (files.length === 0) return []
  return Promise.all(files.map((f, idx) =>
    readFileAsDataUrl(
      new File([f], `pasted-${Date.now()}-${idx + 1}.png`, { type: f.type || 'image/png' })
    )
  ))
}

/**
 * Render a crisp 1200px PNG Acceptance Report image on HTML5 Canvas
 * for attaching directly to the Jira acceptance comment.
 */
export function renderAcceptanceReportPng(session) {
  if (!session) return null
  const items = (session.checklist || []).filter((i) => i.selected !== false)
  const stats = computeChecklistStats(session.checklist || [])
  const loggedBugs = (session.bugDrafts || []).filter((b) => b.status === 'logged' && b.jiraBugKey)

  const width = 1200
  const headerH = 112
  const kpiH = 92
  const tableHeaderH = 38
  const rowH = 34
  const maxRows = Math.min(items.length, 18)
  const tableH = tableHeaderH + Math.max(1, maxRows) * rowH + (items.length > maxRows ? 26 : 12)
  const bugsH = loggedBugs.length > 0 ? 44 + Math.min(loggedBugs.length, 8) * 28 + 18 : 0
  const footerH = 40
  const height = headerH + kpiH + tableH + bugsH + footerH + 30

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

  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, width, height)

  // Header gradient
  const passedAll = stats.total > 0 && stats.fail === 0 && stats.blocked === 0 && stats.pending === 0
  const grad = ctx.createLinearGradient(0, 0, width, 0)
  if (stats.fail > 0) {
    grad.addColorStop(0, '#be123c')
    grad.addColorStop(1, '#e11d48')
  } else if (passedAll) {
    grad.addColorStop(0, '#047857')
    grad.addColorStop(1, '#059669')
  } else {
    grad.addColorStop(0, '#1d4ed8')
    grad.addColorStop(1, '#2563eb')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, headerH)

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif'
  ctx.fillText(
    `ACCEPTANCE REPORT — ${session.issueKey} (Vòng ${session.roundNumber || 1})`,
    32,
    44
  )

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '14px "Segoe UI", Arial, sans-serif'
  const sub = `${session.summary || ''}   |   Env: ${session.environment || 'UAT'}   |   ${formatDateTimeVN(new Date().toISOString())}`
  ctx.fillText(sub.slice(0, 125), 32, 74)

  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.font = '12px "Segoe UI", Arial, sans-serif'
  const verdict = passedAll
    ? 'KẾT LUẬN: ĐẠT NGHIỆM THU (PASS 100%)'
    : stats.fail > 0
      ? `KẾT LUẬN: CHƯA ĐẠT — PHÁT HIỆN ${stats.fail} HẠNG MỤC FAIL (${loggedBugs.length} BUG SUB-TASK ĐÃ LOG)`
      : `KẾT LUẬN: ĐANG NGHIỆM THU (${stats.executed}/${stats.total} HẠNG MỤC ĐÃ KIỂM TRA)`
  ctx.fillText(verdict, 32, 96)

  // KPI cards
  const kpis = [
    { label: 'TỔNG MỤC', value: `${stats.total}`, color: '#0f172a', bg: '#ffffff' },
    { label: 'PASS', value: `${stats.pass}`, color: '#059669', bg: '#ecfdf5' },
    { label: 'FAIL', value: `${stats.fail}`, color: '#dc2626', bg: '#fef2f2' },
    { label: 'BLOCKED', value: `${stats.blocked}`, color: '#d97706', bg: '#fffbeb' },
    { label: 'BUG ĐÃ LOG', value: `${loggedBugs.length}`, color: '#7c3aed', bg: '#f5f3ff' },
    { label: 'PASS RATE', value: `${stats.passRate}%`, color: stats.passRate >= 95 ? '#059669' : stats.passRate >= 70 ? '#d97706' : '#dc2626', bg: '#eff6ff' },
  ]
  const gap = 14
  const cardW = (width - 64 - gap * (kpis.length - 1)) / kpis.length
  const kpiY = headerH + 16
  kpis.forEach((k, idx) => {
    const x = 32 + idx * (cardW + gap)
    drawRoundRect(x, kpiY, cardW, 70, 10)
    ctx.fillStyle = k.bg
    ctx.fill()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.label, x + 14, kpiY + 23)

    ctx.fillStyle = k.color
    ctx.font = 'bold 25px "Segoe UI", Arial, sans-serif'
    ctx.fillText(k.value, x + 14, kpiY + 55)
  })

  // Checklist table
  const tableY = kpiY + 86
  drawRoundRect(32, tableY, width - 64, tableH, 10)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#e2e8f0'
  ctx.stroke()

  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(33, tableY + 1, width - 66, tableHeaderH - 1)
  ctx.fillStyle = '#334155'
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'
  ctx.fillText('MÃ', 48, tableY + 24)
  ctx.fillText('HẠNG MỤC NGHIỆM THU', 118, tableY + 24)
  ctx.fillText('KẾT QUẢ', 770, tableY + 24)
  ctx.fillText('GHI CHÚ / THỰC TẾ', 875, tableY + 24)

  items.slice(0, maxRows).forEach((item, idx) => {
    const ry = tableY + tableHeaderH + idx * rowH
    if (idx > 0) {
      ctx.strokeStyle = '#f1f5f9'
      ctx.beginPath()
      ctx.moveTo(33, ry)
      ctx.lineTo(width - 33, ry)
      ctx.stroke()
    }
    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'
    ctx.fillText(item.code || `AC-${idx + 1}`, 48, ry + 22)

    ctx.fillStyle = '#0f172a'
    ctx.font = '13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(String(item.title || '').slice(0, 74), 118, ry + 22)

    const st = item.status || 'pending'
    const stColor =
      st === 'pass' ? '#059669' : st === 'fail' ? '#dc2626' : st === 'blocked' ? '#d97706' : '#64748b'
    ctx.fillStyle = stColor
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif'
    ctx.fillText((ITEM_STATUS_META[st]?.label || st).toUpperCase(), 770, ry + 22)

    ctx.fillStyle = '#475569'
    ctx.font = '12px "Segoe UI", Arial, sans-serif'
    const note = item.actualResult || item.notes || (st === 'pass' ? 'Đạt yêu cầu' : '—')
    ctx.fillText(String(note).slice(0, 38), 875, ry + 22)
  })

  if (items.length > maxRows) {
    ctx.fillStyle = '#64748b'
    ctx.font = 'italic 12px "Segoe UI", Arial, sans-serif'
    ctx.fillText(`... và ${items.length - maxRows} hạng mục khác (xem chi tiết trong bảng comment Jira)`, 48, tableY + tableH - 8)
  }

  // Logged bugs section
  if (loggedBugs.length > 0) {
    const by = tableY + tableH + 14
    drawRoundRect(32, by, width - 64, bugsH, 10)
    ctx.fillStyle = '#fff1f2'
    ctx.fill()
    ctx.strokeStyle = '#fecdd3'
    ctx.stroke()

    ctx.fillStyle = '#be123c'
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
    ctx.fillText(`BUG SUB-TASK ĐÃ LOG (${loggedBugs.length}):`, 48, by + 26)

    loggedBugs.slice(0, 8).forEach((b, idx) => {
      ctx.fillStyle = '#881337'
      ctx.font = '12px "Segoe UI", Arial, sans-serif'
      ctx.fillText(`• ${b.jiraBugKey} [${b.priority}] — ${String(b.summary || '').slice(0, 110)}`, 52, by + 50 + idx * 26)
    })
  }

  // Footer
  ctx.fillStyle = '#94a3b8'
  ctx.font = '11px "Segoe UI", Arial, sans-serif'
  ctx.fillText('Generated by QC KPI Dashboard — Task Acceptance Module', 32, height - 14)

  return {
    id: `report_${Date.now()}`,
    filename: `${session.issueKey}-${(session.environment || 'UAT').toUpperCase()}-Acceptance-R${session.roundNumber || 1}.png`,
    mimeType: 'image/png',
    dataUrl: canvas.toDataURL('image/png'),
    caption: `Bảng tổng hợp kết quả Nghiệm thu ${session.issueKey} (${session.environment})`,
  }
}
