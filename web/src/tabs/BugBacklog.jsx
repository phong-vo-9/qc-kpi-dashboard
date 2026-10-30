import { useEffect, useMemo, useState } from 'react'
import {
  Search, Bug, Filter, Layers3, Clock3, PlayCircle, ClipboardCheck, CheckCircle2,
  ExternalLink, RotateCcw, GripVertical, Plus, Save, Check, Copy, Sparkles,
  Target, AlertCircle, X, Flame, Bookmark, ShieldAlert
} from 'lucide-react'
import { Badge, EmptyState, Panel } from '../components/ui.jsx'
import { jiraUrl } from '../lib/api.js'
import { statusStyle } from '../lib/tokens.js'
import {
  BUG_STATUS_BUCKETS,
  canonicalBugStatus,
  bugStatusOrder,
  isQcPushBug,
} from '../lib/bugModules.js'

const PAGE_SIZES = [10, 20, 50, 100]

const SEVERITY_ORDER = ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None']

const severityRank = (sev) => {
  const s = String(sev || '').toLowerCase().trim()
  if (s === 'critical') return 0
  if (s === 'major') return 1
  if (s === 'moderate') return 2
  if (s === 'minor') return 3
  if (s === 'low') return 4
  if (s === 'none') return 5
  return 6
}

const severityBadgeStyle = (sev) => {
  const s = String(sev || '').toLowerCase().trim()
  if (s === 'critical') {
    return 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 border border-red-200 dark:border-red-500/30'
  }
  if (s === 'major') {
    return 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30'
  }
  if (s === 'moderate') {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
  }
  if (s === 'minor') {
    return 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30'
  }
  if (s === 'low') {
    return 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300 border border-slate-200 dark:border-neutral-700'
  }
  return 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-gray-400 border border-gray-200 dark:border-neutral-700'
}

const formatDateDMY = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

const toTime = (dateStr) => {
  if (!dateStr) return Number.POSITIVE_INFINITY
  const ts = new Date(dateStr).getTime()
  return Number.isNaN(ts) ? Number.POSITIVE_INFINITY : ts
}

const SortableTH = ({ activeField, direction, field, onSort, children, className = '' }) => (
  <th
    onClick={() => onSort(field)}
    className={`py-2 px-3 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors select-none ${className}`}
  >
    <div className="flex items-center gap-1">
      {children}
      <span className="text-[10px] text-gray-400">{activeField !== field ? '↕' : direction === 'asc' ? '▲' : '▼'}</span>
    </div>
  </th>
)

function StatCard({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm p-4 transition-colors hover:border-gray-300 dark:hover:border-neutral-700">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${tone}`}>
            <Icon size={18} />
          </span>
          <span className="text-sm text-gray-500 dark:text-gray-400 truncate">{label}</span>
        </div>
        <div className="text-2xl font-bold text-gray-900 dark:text-gray-50 tabular-nums">{value}</div>
      </div>
    </div>
  )
}

const priorityRank = (priority) => {
  const p = String(priority || '').toLowerCase()
  if (p.includes('highest') || p === 'p1' || p.includes('blocker') || p.includes('critical')) return 0
  if (p.includes('high') || p === 'p2' || p.includes('major')) return 1
  if (p.includes('medium') || p === 'p3' || p.includes('normal')) return 2
  return 3
}

const storyPointsOf = (bug) => {
  const value = Number(bug?.storyPoints ?? bug?.storypoints ?? bug?.storyPoint ?? 0)
  return Number.isFinite(value) ? value : 0
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
})[character])

function PlanBugCard({ bug, onRemove, onDragStart, onDragEnd, onOpen }) {
  const priority = bug.priority || 'Chưa gán'
  const priorityTone = priorityRank(priority) === 0
    ? 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
    : priorityRank(priority) === 1
      ? 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
      : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-gray-300'
  return (
    <div
      draggable
      onDragStart={(event) => onDragStart(event, bug.key)}
      onDragEnd={onDragEnd}
      className="group flex items-start gap-2 rounded-xl border border-gray-200/80 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 shadow-sm hover:border-blue-300 hover:shadow-md transition-all cursor-grab active:cursor-grabbing"
    >
      <GripVertical size={16} className="mt-0.5 shrink-0 text-gray-300 group-hover:text-blue-400" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <button type="button" onClick={() => onOpen(bug)} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">{bug.key}</button>
          {isQcPushBug(bug) && (
            <span
              title="QC Push"
              className="inline-flex items-center justify-center w-4 h-4 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-500 border border-amber-200/80 dark:border-amber-500/30 shrink-0"
            >
              <Flame size={10} className="text-amber-500 fill-amber-500" />
            </span>
          )}
          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${priorityTone}`}>{priority}</span>
          {bug.severity && bug.severity !== 'None' && (
            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${severityBadgeStyle(bug.severity)}`}>
              {bug.severity}
            </span>
          )}
        </div>
        <p className="text-sm font-medium leading-5 text-gray-800 dark:text-gray-100 line-clamp-2" title={bug.summary}>{bug.summary || 'Không có summary'}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
          {bug.epic ? (
            <span
              className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 font-medium truncate max-w-[200px]"
              title={`[${bug.epic}] ${bug.epicName}`}
            >
              [{bug.epic}] {bug.epicName || ''}
            </span>
          ) : (
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-gray-400 dark:bg-neutral-800 dark:text-gray-500">Chưa gán Epic</span>
          )}
          <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 font-medium">{storyPointsOf(bug)} SP</span>
          <span>{bug.bugStatus}</span>
        </div>
      </div>
      <button type="button" onClick={() => onRemove(bug.key)} aria-label={`Bỏ ${bug.key}`} className="shrink-0 rounded-md p-1 text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10 transition-all"><X size={15} /></button>
    </div>
  )
}

function PlanningBoard({ backlog, filtered }) {
  const [plannedKeys, setPlannedKeys] = useState(() => {
    try { return JSON.parse(localStorage.getItem('qc-kpi-bug-plan') || '[]') } catch { return [] }
  })
  const [sprintName, setSprintName] = useState('Sprint kế tiếp')
  const [capacity, setCapacity] = useState(5)
  const [capacityMode, setCapacityMode] = useState('bugs')
  const [dragKey, setDragKey] = useState(null)
  const [dragOver, setDragOver] = useState(null)
  const [saved, setSaved] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [copied, setCopied] = useState(false)

  const plannedBugs = plannedKeys.map((key) => backlog.find((bug) => bug.key === key)).filter(Boolean)
  const availableBugs = filtered.filter((bug) => !plannedKeys.includes(bug.key))
  const totalSP = plannedBugs.reduce((sum, bug) => sum + storyPointsOf(bug), 0)
  const isOverCapacity = capacityMode === 'bugs' ? plannedBugs.length > capacity : totalSP > capacity
  const capacityValue = capacityMode === 'bugs' ? plannedBugs.length : totalSP

  const persist = (keys) => {
    setPlannedKeys(keys)
    try { localStorage.setItem('qc-kpi-bug-plan', JSON.stringify(keys)) } catch { /* ignore storage errors */ }
    setSaved(false); setConfirmed(false); setCopied(false)
  }
  const addBug = (key, index) => {
    if (!key || plannedKeys.includes(key)) return
    const next = [...plannedKeys]
    if (typeof index === 'number') next.splice(index, 0, key)
    else next.push(key)
    persist(next)
  }
  const removeBug = (key) => persist(plannedKeys.filter((item) => item !== key))
  const handleDrop = (event, targetIndex) => {
    event.preventDefault()
    event.stopPropagation()
    const source = event.dataTransfer.getData('text/plain') || dragKey
    if (!source) return
    const sourceIndex = plannedKeys.indexOf(source)
    if (sourceIndex >= 0) {
      const next = [...plannedKeys]
      next.splice(sourceIndex, 1)
      const adjusted = targetIndex > sourceIndex ? targetIndex - 1 : targetIndex
      next.splice(Math.max(0, adjusted), 0, source)
      persist(next)
    } else addBug(source, targetIndex)
    setDragOver(null); setDragKey(null)
  }
  const suggest = () => {
    const candidates = backlog
      .filter((bug) => !plannedKeys.includes(bug.key) && bug.bugStatus !== 'Done')
      .sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || priorityRank(a.priority) - priorityRank(b.priority) || toTime(a.created) - toTime(b.created))
    const slots = capacityMode === 'bugs' ? Math.max(0, capacity - plannedBugs.length) : candidates.reduce((count, bug) => count + storyPointsOf(bug), 0)
    if (capacityMode === 'bugs') persist([...plannedKeys, ...candidates.slice(0, slots).map((bug) => bug.key)])
    else {
      let used = totalSP; const picks = []
      for (const bug of candidates) { if (used + storyPointsOf(bug) > capacity) continue; picks.push(bug.key); used += storyPointsOf(bug) }
      persist([...plannedKeys, ...picks])
    }
  }
  const savePlan = () => { try { localStorage.setItem('qc-kpi-bug-plan', JSON.stringify(plannedKeys)) } catch { /* ignore */ } setSaved(true); setConfirmed(false) }
  const confirmPlan = () => { savePlan(); setConfirmed(true) }
  const openBug = (bug) => window.open(jiraUrl(bug.key), '_blank', 'noopener,noreferrer')
  const copyPlan = async () => {
    if (!plannedBugs.length) return
    const planName = (sprintName.trim() || 'Sprint mới').toLocaleUpperCase('vi-VN')
    const heading = `DANH SÁCH CÁC BUG ĐỀ XUẤT Ở ${planName}`
    const overview = `Tổng: ${plannedBugs.length} bug · ${totalSP} SP`
    const lines = plannedBugs.map((bug, index) => {
      const epicText = bug.epic ? ` [${bug.epic}${bug.epicName ? `: ${bug.epicName}` : ''}]` : ''
      const sevText = bug.severity && bug.severity !== 'None' ? ` (${bug.severity})` : ''
      return `${index + 1}. [${bug.key}](${jiraUrl(bug.key)}) - ${bug.summary || 'Không có summary'}${epicText}${sevText}`
    })
    const text = `${heading}\n${overview}\n\n${lines.join('\n')}`
    const htmlItems = plannedBugs.map((bug) => {
      const epicText = bug.epic ? ` <span style="color:#6366f1;font-weight:500;">[${escapeHtml(bug.epic)}${bug.epicName ? `: ${escapeHtml(bug.epicName)}` : ''}]</span>` : ''
      const sevText = bug.severity && bug.severity !== 'None' ? ` <span style="color:#dc2626;font-weight:600;">(${escapeHtml(bug.severity)})</span>` : ''
      return `<li><a href="${jiraUrl(bug.key)}">${escapeHtml(bug.key)}</a> - ${escapeHtml(bug.summary || 'Không có summary')}${epicText}${sevText}</li>`
    }).join('')
    const html = `<p><strong>${escapeHtml(heading)}</strong><br>${escapeHtml(overview)}</p><ol>${htmlItems}</ol>`
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        })])
      } else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        textarea.remove()
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 shadow-sm dark:border-blue-500/20 dark:from-blue-500/10 dark:via-neutral-900 dark:to-indigo-500/10">
      <div className="border-b border-blue-100/80 px-5 py-4 dark:border-blue-500/15">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2"><Target size={19} className="text-blue-600 dark:text-blue-400" /><h2 className="text-base font-semibold text-gray-900 dark:text-gray-50">Lên kế hoạch sprint</h2><span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">Draft</span></div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Kéo bug vào sprint dự kiến, sắp xếp theo thứ tự ưu tiên rồi lưu lại.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={sprintName} onChange={(e) => setSprintName(e.target.value)} className="w-40 rounded-lg border border-blue-200 bg-white/80 px-3 py-2 text-sm font-medium text-gray-800 outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100" aria-label="Tên sprint" />
            <select value={capacityMode} onChange={(e) => setCapacityMode(e.target.value)} className="rounded-lg border border-blue-200 bg-white/80 px-2.5 py-2 text-sm text-gray-700 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-200"><option value="bugs">bug</option><option value="sp">story point</option></select>
            <label className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white/80 px-2.5 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-800"><input type="number" min="1" max="100" value={capacity} onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 1))} className="w-12 bg-transparent text-center font-semibold text-gray-800 outline-none dark:text-gray-100" aria-label="Capacity" /><span className="text-gray-500 dark:text-gray-400">capacity</span></label>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm"><div className={`font-semibold ${isOverCapacity ? 'text-red-600 dark:text-red-400' : 'text-gray-800 dark:text-gray-100'}`}>{capacityValue} / {capacity} {capacityMode === 'bugs' ? 'bug' : 'SP'}</div><div className="h-1.5 w-28 overflow-hidden rounded-full bg-blue-100 dark:bg-neutral-800"><div className={`h-full rounded-full transition-all ${isOverCapacity ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, (capacityValue / capacity) * 100)}%` }} /></div>{isOverCapacity && <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400"><AlertCircle size={13} /> Vượt capacity</span>}</div>
          <div className="flex items-center gap-2"><button type="button" onClick={suggest} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-neutral-900 dark:text-blue-300 dark:hover:bg-blue-500/10"><Sparkles size={14} /> Gợi ý bug ưu tiên</button><button type="button" onClick={savePlan} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-gray-200"><Save size={14} /> {saved ? 'Đã lưu' : 'Lưu nháp'}</button><button type="button" onClick={confirmPlan} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"><Check size={14} /> {confirmed ? 'Đã chốt' : 'Chốt kế hoạch'}</button><button type="button" onClick={copyPlan} disabled={!plannedBugs.length} title={plannedBugs.length ? 'Copy danh sách bug theo thứ tự ưu tiên' : 'Thêm bug vào sprint để copy danh sách'} className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20">{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Đã copy' : 'Copy danh sách'}</button></div>
        </div>
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        <div onDragOver={(e) => { e.preventDefault(); setDragOver('available') }} onDrop={(e) => { e.preventDefault(); const source = e.dataTransfer.getData('text/plain') || dragKey; if (source && plannedKeys.includes(source)) removeBug(source); setDragOver(null) }} className={`rounded-xl border bg-white/70 p-3 dark:bg-neutral-900/60 ${dragOver === 'available' ? 'border-blue-400 ring-2 ring-blue-500/20' : 'border-gray-200/80 dark:border-neutral-800'}`}>
          <div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">Backlog khả dụng</h3><p className="text-xs text-gray-500 dark:text-gray-400">{availableBugs.length} bug đang hiển thị</p></div><span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600 dark:bg-neutral-800 dark:text-gray-300">{filtered.length}</span></div>
          <div className="max-h-[390px] space-y-2 overflow-y-auto pr-1">
            {availableBugs.slice(0, 60).map((bug) => (
              <div key={bug.key} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', bug.key); setDragKey(bug.key) }} onDragEnd={() => setDragKey(null)} className="group flex cursor-grab items-center gap-2 rounded-lg border border-gray-100 bg-white p-2.5 hover:border-blue-200 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
                <GripVertical size={15} className="shrink-0 text-gray-300 group-hover:text-blue-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button type="button" onClick={() => openBug(bug)} className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">{bug.key}</button>
                    {isQcPushBug(bug) && <Flame size={12} className="text-amber-500 fill-amber-500 shrink-0" title="QC Push" />}
                    {bug.severity && bug.severity !== 'None' && (
                      <span className={`px-1 py-0.2 rounded text-[9px] font-semibold ${severityBadgeStyle(bug.severity)}`}>
                        {bug.severity}
                      </span>
                    )}
                    <span className="truncate text-[11px] text-indigo-600 dark:text-indigo-400 max-w-[150px]" title={bug.epicName ? `[${bug.epic}] ${bug.epicName}` : bug.epic}>
                      {bug.epic ? `[${bug.epic}] ${bug.epicName || ''}` : 'Chưa gán Epic'}
                    </span>
                  </div>
                  <p className="truncate text-xs text-gray-700 dark:text-gray-300" title={bug.summary}>{bug.summary}</p>
                </div>
                <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">{storyPointsOf(bug)} SP</span>
                <button type="button" onClick={() => addBug(bug.key)} className="rounded-md p-1 text-gray-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-500/10"><Plus size={15} /></button>
              </div>
            ))}
            {availableBugs.length === 0 && <div className="flex min-h-28 items-center justify-center rounded-lg border border-dashed border-gray-200 text-center text-xs text-gray-400 dark:border-neutral-700">Không còn bug phù hợp bộ lọc</div>}
            {availableBugs.length > 60 && <p className="pt-2 text-center text-[11px] text-gray-400">Hiển thị 60 bug đầu tiên — dùng bộ lọc để thu hẹp.</p>}
          </div>
        </div>
        <div onDragOver={(e) => { e.preventDefault(); setDragOver('planned') }} onDrop={(e) => handleDrop(e, plannedKeys.length)} className={`rounded-xl border p-3 ${dragOver === 'planned' ? 'border-blue-400 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-500/10' : 'border-blue-200/80 bg-blue-50/40 dark:border-blue-500/20 dark:bg-blue-500/5'}`}>
          <div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{sprintName || 'Sprint kế tiếp'}</h3><p className="text-xs text-gray-500 dark:text-gray-400">Thứ tự từ trên xuống là mức ưu tiên</p></div><span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">{plannedBugs.length} bug · {totalSP} SP</span></div>
          <div className="max-h-[390px] min-h-[150px] space-y-2 overflow-y-auto pr-1">
            {plannedBugs.map((bug, index) => <div key={bug.key} onDragOver={(e) => { e.preventDefault(); setDragOver(index) }} onDrop={(e) => handleDrop(e, index)}><PlanBugCard bug={bug} onRemove={removeBug} onDragStart={(e, key) => { e.dataTransfer.setData('text/plain', key); setDragKey(key) }} onDragEnd={() => { setDragKey(null); setDragOver(null) }} onOpen={openBug} /></div>)}
            {plannedBugs.length === 0 && <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed border-blue-200 text-center dark:border-blue-500/30"><Target size={24} className="mb-2 text-blue-300" /><p className="text-sm font-medium text-gray-600 dark:text-gray-300">Kéo bug vào đây để lập kế hoạch</p><p className="mt-1 text-xs text-gray-400">Hoặc bấm dấu + ở backlog khả dụng</p></div>}
          </div>
        </div>
      </div>
    </section>
  )
}

export default function BugBacklog({ bugs = [], highlightKey }) {
  const [search, setSearch] = useState('')
  const [epicFilter, setEpicFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [qcPushOnly, setQcPushOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortField, setSortField] = useState('updated')
  const [sortDirection, setSortDirection] = useState('desc')

  const backlog = useMemo(() => (
    bugs
      .filter((x) => x.type === 'Bug')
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

    for (const bug of backlog) {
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
    return {
      list,
      unassignedCount,
    }
  }, [backlog])

  const severityStats = useMemo(() => {
    const counts = {
      Critical: 0,
      Major: 0,
      Moderate: 0,
      Minor: 0,
      Low: 0,
      None: 0,
    }
    for (const bug of backlog) {
      const s = bug.severity || 'None'
      if (counts[s] !== undefined) {
        counts[s]++
      } else {
        counts.None++
      }
    }
    return counts
  }, [backlog])

  const statusStats = useMemo(() => {
    const counts = Object.fromEntries(BUG_STATUS_BUCKETS.map((s) => [s, 0]))
    for (const bug of backlog) {
      if (counts[bug.bugStatus] != null) counts[bug.bugStatus] += 1
    }
    return counts
  }, [backlog])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return backlog.filter((bug) => {
      if (qcPushOnly && !isQcPushBug(bug)) return false
      if (statusFilter !== 'all' && bug.bugStatus !== statusFilter) return false

      if (epicFilter === '__none__') {
        if (bug.epic) return false
      } else if (epicFilter !== 'all' && bug.epic !== epicFilter) {
        return false
      }

      if (severityFilter !== 'all') {
        const bugSev = bug.severity || 'None'
        if (bugSev.toLowerCase() !== severityFilter.toLowerCase()) return false
      }

      if (!q) return true
      const epicText = `${bug.epic} ${bug.epicName}`.toLowerCase()
      const sevText = (bug.severity || '').toLowerCase()
      return (
        bug.key.toLowerCase().includes(q) ||
        (bug.summary || '').toLowerCase().includes(q) ||
        epicText.includes(q) ||
        sevText.includes(q) ||
        (bug.priority || '').toLowerCase().includes(q) ||
        (bug.assignee || '').toLowerCase().includes(q) ||
        (bug.reporter || '').toLowerCase().includes(q)
      )
    })
  }, [backlog, epicFilter, qcPushOnly, search, severityFilter, statusFilter])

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

  useEffect(() => setPage(1), [search, epicFilter, severityFilter, statusFilter, qcPushOnly, pageSize, sortField, sortDirection])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const start = (page - 1) * pageSize
  const rows = sorted.slice(start, start + pageSize)

  const total = backlog.length
  const qcPushCount = useMemo(() => backlog.filter(isQcPushBug).length, [backlog])
  const hasActiveFilters = Boolean(search || epicFilter !== 'all' || severityFilter !== 'all' || statusFilter !== 'all' || qcPushOnly)
  const activeFilterCount = Number(Boolean(search)) + Number(epicFilter !== 'all') + Number(severityFilter !== 'all') + Number(statusFilter !== 'all') + Number(qcPushOnly)

  const isOverdue = (bug) => {
    if (!bug.enddate || !bug.duedate) return false
    const todayStr = new Date().toISOString().split('T')[0]
    return bug.duedate < todayStr && bug.bugStatus !== 'Done'
  }

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection(field === 'status' || field === 'severity' || field === 'priority' ? 'asc' : 'desc')
    }
  }

  const clearFilters = () => {
    setSearch('')
    setEpicFilter('all')
    setSeverityFilter('all')
    setStatusFilter('all')
    setQcPushOnly(false)
  }

  return (
    <div className="space-y-6">
      <Panel
        title={<span className="text-base font-semibold">Bộ lọc backlog</span>}
        right={<Badge className="rounded-full bg-red-50 px-2.5 py-1 text-red-700 dark:bg-red-500/15 dark:text-red-300 font-semibold">{filtered.length} / {total} bug</Badge>}
        className="overflow-hidden border-gray-200/80 dark:border-neutral-800/90"
      >
        <div className="space-y-5">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="block">
              <span className="flex h-5 items-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Tìm kiếm</span>
              <span className="relative mt-1.5 block">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo ID, summary, epic, severity, assignee..."
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-3 text-sm text-gray-800 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                />
              </span>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <Bookmark size={14} className="text-indigo-500" /> Epic
              </span>
              <span className="mt-1.5 block">
                <select
                  value={epicFilter}
                  onChange={(e) => setEpicFilter(e.target.value)}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100 truncate"
                >
                  <option value="all">Tất cả Epic ({backlog.length})</option>
                  {epicStats.list.map((e) => (
                    <option key={e.key} value={e.key}>
                      [{e.key}] {e.name} ({e.count})
                    </option>
                  ))}
                  {epicStats.unassignedCount > 0 && (
                    <option value="__none__">
                      Chưa gán Epic ({epicStats.unassignedCount})
                    </option>
                  )}
                </select>
              </span>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <ShieldAlert size={14} className="text-red-500" /> Severity
              </span>
              <span className="mt-1.5 block">
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                >
                  <option value="all">Tất cả Severity</option>
                  {SEVERITY_ORDER.map((sev) => {
                    const count = severityStats[sev] || 0
                    return (
                      <option key={sev} value={sev}>
                        {sev} ({count})
                      </option>
                    )
                  })}
                </select>
              </span>
            </label>

            <label className="block">
              <span className="flex h-5 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"><Layers3 size={14} /> Trạng thái</span>
              <span className="mt-1.5 block">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                >
                  <option value="all">Tất cả trạng thái</option>
                  {BUG_STATUS_BUCKETS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </span>
            </label>

            <div className="block">
              <span className="flex h-5 items-center text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">QC Push</span>
              <div className="mt-1.5">
                <button
                  type="button"
                  onClick={() => setQcPushOnly((active) => !active)}
                  title="Lọc các bug có nhãn QC Push"
                  className={`h-11 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition focus:outline-none shadow-xs ${qcPushOnly
                    ? 'border-amber-500 bg-amber-500 text-white shadow-sm ring-2 ring-amber-500/30'
                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20'
                    }`}
                >
                  <Flame size={15} className={qcPushOnly ? 'text-white fill-white' : 'text-amber-500 fill-amber-500'} />
                  <span>QC Push ({qcPushCount})</span>
                </button>
              </div>
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 dark:border-blue-500/20 dark:bg-blue-500/10">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                <Filter size={14} /> Đang lọc <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] dark:bg-blue-500/20">{activeFilterCount}</span>
              </span>
              {search && (
                <Badge className="bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300 inline-flex items-center gap-1">
                  <span className="truncate max-w-[200px]">Tìm kiếm: {search}</span>
                  <button type="button" onClick={() => setSearch('')} className="hover:text-red-500 ml-0.5" title="Bỏ lọc tìm kiếm"><X size={12} /></button>
                </Badge>
              )}
              {epicFilter !== 'all' && (
                <Badge className="bg-white text-indigo-700 shadow-sm dark:bg-neutral-900 dark:text-indigo-300 inline-flex items-center gap-1">
                  <Bookmark size={12} className="text-indigo-500" />
                  <span className="truncate max-w-[240px]">
                    Epic: {epicFilter === '__none__' ? 'Chưa gán Epic' : (epicStats.list.find((e) => e.key === epicFilter)?.name ? `[${epicFilter}] ${epicStats.list.find((e) => e.key === epicFilter)?.name}` : epicFilter)}
                  </span>
                  <button type="button" onClick={() => setEpicFilter('all')} className="hover:text-red-500 ml-0.5" title="Bỏ lọc Epic"><X size={12} /></button>
                </Badge>
              )}
              {severityFilter !== 'all' && (
                <Badge className={`shadow-sm inline-flex items-center gap-1 ${severityBadgeStyle(severityFilter)}`}>
                  <ShieldAlert size={12} />
                  <span>Severity: {severityFilter}</span>
                  <button type="button" onClick={() => setSeverityFilter('all')} className="hover:text-red-500 ml-0.5" title="Bỏ lọc Severity"><X size={12} /></button>
                </Badge>
              )}
              {statusFilter !== 'all' && (
                <Badge className="bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300 inline-flex items-center gap-1">
                  <span>Trạng thái: {statusFilter}</span>
                  <button type="button" onClick={() => setStatusFilter('all')} className="hover:text-red-500 ml-0.5" title="Bỏ lọc trạng thái"><X size={12} /></button>
                </Badge>
              )}
              {qcPushOnly && (
                <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 shadow-sm inline-flex items-center gap-1">
                  <Flame size={12} className="text-amber-500 fill-amber-500" />
                  <span>QC Push</span>
                  <button type="button" onClick={() => setQcPushOnly(false)} className="hover:text-red-500 ml-0.5" title="Bỏ lọc QC Push"><X size={12} /></button>
                </Badge>
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-gray-500 transition hover:bg-white hover:text-blue-600 dark:text-gray-400 dark:hover:bg-neutral-900 dark:hover:text-blue-300"
              >
                <RotateCcw size={13} /> Xoá tất cả bộ lọc
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 md:grid-cols-2 xl:grid-cols-5 dark:border-neutral-800">
            <StatCard icon={Bug} label="Tổng bug" value={total} tone="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" />
            <StatCard icon={Clock3} label="Todo" value={statusStats.Todo} tone="bg-gray-50 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300" />
            <StatCard icon={PlayCircle} label="In Progress" value={statusStats['In Progress']} tone="bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" />
            <StatCard icon={ClipboardCheck} label="Ready to Test" value={statusStats['Ready to Test']} tone="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" />
            <StatCard icon={CheckCircle2} label="Done" value={statusStats.Done} tone="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" />
          </div>
        </div>
      </Panel>

      <PlanningBoard backlog={backlog} filtered={filtered} />

      <Panel title="Danh sách bug backlog" right={<Badge className="bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-300">{sorted.length} bug</Badge>}>
        {sorted.length === 0 ? (
          <EmptyState icon={Bug} hint="Không có bug nào khớp bộ lọc hiện tại." />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-gray-100 dark:border-neutral-800">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-900">
                  <tr className="text-left border-b border-gray-100 dark:border-neutral-800">
                    <SortableTH field="key" activeField={sortField} direction={sortDirection} onSort={handleSort}>Bug ID</SortableTH>
                    <SortableTH field="summary" activeField={sortField} direction={sortDirection} onSort={handleSort} className="w-[300px] min-w-[240px]">Summary</SortableTH>
                    <SortableTH field="epic" activeField={sortField} direction={sortDirection} onSort={handleSort} className="w-[240px] min-w-[200px]">Epic</SortableTH>
                    <SortableTH field="severity" activeField={sortField} direction={sortDirection} onSort={handleSort}>Severity</SortableTH>
                    <SortableTH field="priority" activeField={sortField} direction={sortDirection} onSort={handleSort}>Priority</SortableTH>
                    <SortableTH field="status" activeField={sortField} direction={sortDirection} onSort={handleSort}>Status</SortableTH>
                    <SortableTH field="assignee" activeField={sortField} direction={sortDirection} onSort={handleSort}>Assignee</SortableTH>
                    <SortableTH field="reporter" activeField={sortField} direction={sortDirection} onSort={handleSort}>Reporter</SortableTH>
                    <SortableTH field="created" activeField={sortField} direction={sortDirection} onSort={handleSort}>Created</SortableTH>
                    <SortableTH field="duedate" activeField={sortField} direction={sortDirection} onSort={handleSort}>Due date</SortableTH>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((bug) => {
                    const highlighted = bug.key === highlightKey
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
                        <td className={`py-2.5 px-3 ${
                          isQcPushBug(bug) ? 'border-l-[3.5px] border-l-amber-500 dark:border-l-amber-400 pl-2.5' : ''
                        }`}>
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            {isQcPushBug(bug) && (
                              <Flame size={15} className="text-amber-500 fill-amber-500 shrink-0" title="QC Push" />
                            )}
                            <a href={jiraUrl(bug.key)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">
                              {bug.key} <ExternalLink size={12} />
                            </a>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-[340px] truncate text-gray-700 dark:text-gray-200" title={bug.summary}>
                          {bug.summary}
                        </td>
                        <td className="py-2.5 px-3 max-w-[260px]">
                          {bug.epic ? (
                            <div className="flex items-center gap-1.5 group/epic">
                              <button
                                type="button"
                                onClick={() => setEpicFilter(bug.epic)}
                                title={`Lọc theo Epic: [${bug.epic}] ${bug.epicName || ''}\n(Click để lọc)`}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors text-left truncate max-w-[220px]"
                              >
                                <Bookmark size={11} className="shrink-0 text-indigo-500" />
                                <span className="font-semibold shrink-0">[{bug.epic}]</span>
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
                              onClick={() => setSeverityFilter(bug.severity)}
                              title={`Lọc theo Severity: ${bug.severity} (Click để lọc)`}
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
                        <td className="py-2.5 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">{bug.assignee || '—'}</td>
                        <td className="py-2.5 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">{bug.reporter || '—'}</td>
                        <td className="py-2.5 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">{formatDateDMY(bug.created)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isOverdue(bug) ? (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold"><Clock3 size={12} /> {formatDateDMY(bug.duedate)}</span>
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

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-gray-100 dark:border-neutral-800 text-sm">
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
                <span className="text-gray-500 dark:text-gray-400 tabular-nums">{start + 1}–{Math.min(start + pageSize, sorted.length)} / {sorted.length}</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-3 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
                  >
                    Trước
                  </button>
                  <span className="px-3 py-1 text-gray-500 dark:text-gray-400 tabular-nums">{page}/{pageCount}</span>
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
      </Panel>
    </div>
  )
}
