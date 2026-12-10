import { useState } from 'react'
import {
  GripVertical, Plus, Save, Check, Copy, Sparkles, Target, AlertCircle, X, Flame,
  ChevronDown, ChevronUp, ClipboardCheck,
} from 'lucide-react'
import { jiraUrl } from '../../lib/api.js'
import { isQcPushBug } from '../../lib/bugModules.js'
import {
  severityRank,
  severityBadgeStyle,
  priorityRank,
  storyPointsOf,
  toTime,
  escapeHtml,
  isReviewedOpenBug,
  REVIEWED_OPEN_LABEL,
} from './bug-backlog-utils.js'

const PLAN_STORAGE_KEY = 'qc-kpi-bug-plan'
const PLAN_EXPANDED_KEY = 'qc-kpi-bug-plan-expanded'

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
      className="group flex items-start gap-2 rounded-xl border border-gray-200/80 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 shadow-2xs hover:border-blue-300 hover:shadow-md transition-all cursor-grab active:cursor-grabbing"
    >
      <GripVertical size={16} className="mt-0.5 shrink-0 text-gray-300 group-hover:text-blue-400" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <button
            type="button"
            onClick={() => onOpen(bug)}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            {bug.key}
          </button>
          {isQcPushBug(bug) && (
            <span
              title="QC Push"
              className="inline-flex items-center justify-center w-4 h-4 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-500 border border-amber-200/80 dark:border-amber-500/30 shrink-0"
            >
              <Flame size={10} className="text-amber-500 fill-amber-500" />
            </span>
          )}
          {isReviewedOpenBug(bug) && (
            <span
              title={`Đã review — còn lỗi (${REVIEWED_OPEN_LABEL})`}
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 shrink-0"
            >
              <ClipboardCheck size={10} /> Đã review
            </span>
          )}
          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${priorityTone}`}>{priority}</span>
          {bug.severity && bug.severity !== 'None' && (
            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${severityBadgeStyle(bug.severity)}`}>
              {bug.severity}
            </span>
          )}
        </div>
        <p className="text-sm font-medium leading-5 text-gray-800 dark:text-gray-100 line-clamp-2" title={bug.summary}>
          {bug.summary || 'Không có summary'}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
          {bug.epic ? (
            <span
              className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 font-medium truncate max-w-[200px]"
              title={`[${bug.epic}] ${bug.epicName}`}
            >
              [{bug.epic}] {bug.epicName || ''}
            </span>
          ) : (
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-gray-400 dark:bg-neutral-800 dark:text-gray-500">
              Chưa gán Epic
            </span>
          )}
          <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 font-medium">
            {storyPointsOf(bug)} SP
          </span>
          <span>{bug.bugStatus}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onRemove(bug.key)}
        aria-label={`Bỏ ${bug.key}`}
        className="shrink-0 rounded-md p-1 text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10 transition-all"
      >
        <X size={15} />
      </button>
    </div>
  )
}

export default function SprintPlanningPanel({ backlog, filtered }) {
  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(PLAN_EXPANDED_KEY)
      return saved === 'true'
    } catch {
      return false
    }
  })

  const [plannedKeys, setPlannedKeys] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PLAN_STORAGE_KEY) || '[]') } catch { return [] }
  })
  const [sprintName, setSprintName] = useState('Sprint kế tiếp')
  const [capacity, setCapacity] = useState(5)
  const [capacityMode, setCapacityMode] = useState('bugs')
  const [dragKey, setDragKey] = useState(null)
  const [dragOver, setDragOver] = useState(null)
  const [saved, setSaved] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [copied, setCopied] = useState(false)

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev
      try { localStorage.setItem(PLAN_EXPANDED_KEY, String(next)) } catch { /* ignore */ }
      return next
    })
  }

  const plannedBugs = plannedKeys.map((key) => backlog.find((bug) => bug.key === key)).filter(Boolean)
  const availableBugs = filtered.filter((bug) => !plannedKeys.includes(bug.key))
  const totalSP = plannedBugs.reduce((sum, bug) => sum + storyPointsOf(bug), 0)
  const isOverCapacity = capacityMode === 'bugs' ? plannedBugs.length > capacity : totalSP > capacity
  const capacityValue = capacityMode === 'bugs' ? plannedBugs.length : totalSP
  const capacityPercent = Math.min(100, Math.round((capacityValue / Math.max(1, capacity)) * 100))

  const persist = (keys) => {
    setPlannedKeys(keys)
    try { localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(keys)) } catch { /* ignore */ }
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
    } else {
      addBug(source, targetIndex)
    }
    setDragOver(null); setDragKey(null)
  }

  const suggest = () => {
    const candidates = backlog
      .filter((bug) => !plannedKeys.includes(bug.key))
      .sort((a, b) => (
        severityRank(a.severity) - severityRank(b.severity) ||
        priorityRank(a.priority) - priorityRank(b.priority) ||
        toTime(a.created) - toTime(b.created)
      ))

    if (capacityMode === 'bugs') {
      const slots = Math.max(0, capacity - plannedBugs.length)
      persist([...plannedKeys, ...candidates.slice(0, slots).map((bug) => bug.key)])
    } else {
      let used = totalSP
      const picks = []
      for (const bug of candidates) {
        if (used + storyPointsOf(bug) > capacity) continue
        picks.push(bug.key)
        used += storyPointsOf(bug)
      }
      persist([...plannedKeys, ...picks])
    }
  }

  const savePlan = () => {
    try { localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plannedKeys)) } catch { /* ignore */ }
    setSaved(true)
    setConfirmed(false)
  }

  const confirmPlan = () => {
    savePlan()
    setConfirmed(true)
  }

  const openBug = (bug) => window.open(jiraUrl(bug.key), '_blank', 'noopener,noreferrer')

  const copyPlan = async (e) => {
    if (e) e.stopPropagation()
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
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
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
    <section className="overflow-hidden rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/70 shadow-2xs transition-all dark:border-blue-500/20 dark:from-blue-500/10 dark:via-neutral-900 dark:to-indigo-500/10">
      {/* Always-visible compact bar / header */}
      <div
        role="button"
        tabIndex={0}
        onClick={toggleExpanded}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleExpanded() } }}
        aria-expanded={expanded}
        className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 cursor-pointer select-none transition-colors hover:bg-blue-50/50 dark:hover:bg-blue-500/5 ${
          expanded ? 'border-b border-blue-100/90 dark:border-blue-500/15' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
            <Target size={17} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-50">
                Lên kế hoạch Sprint
              </h2>
              <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-medium text-gray-600 border border-blue-100 dark:bg-neutral-900/70 dark:border-neutral-700 dark:text-gray-300">
                {sprintName || 'Sprint kế tiếp'}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                confirmed
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
              }`}>
                {confirmed ? 'Đã chốt' : 'Draft'}
              </span>
            </div>
            {!expanded && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Bấm mở rộng để kéo-thả bug vào sprint dự kiến, sắp xếp ưu tiên và xuất danh sách.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Compact capacity summary */}
          <div className="flex items-center gap-2.5 rounded-lg bg-white/80 dark:bg-neutral-900/80 border border-blue-100/90 dark:border-neutral-800 px-3 py-1.5">
            <span className={`text-xs font-semibold tabular-nums ${isOverCapacity ? 'text-red-600 dark:text-red-400' : 'text-gray-800 dark:text-gray-100'}`}>
              {capacityValue} / {capacity} {capacityMode === 'bugs' ? 'bug' : 'SP'}
            </span>
            <div className="h-1.5 w-16 sm:w-20 overflow-hidden rounded-full bg-blue-100 dark:bg-neutral-800">
              <div
                className={`h-full rounded-full transition-all ${isOverCapacity ? 'bg-red-500' : 'bg-blue-500'}`}
                style={{ width: `${capacityPercent}%` }}
              />
            </div>
            <span className="hidden sm:inline text-[11px] text-gray-400 dark:text-gray-500 tabular-nums">
              · {totalSP} SP
            </span>
            {isOverCapacity && (
              <AlertCircle size={13} className="text-red-500 shrink-0" title="Vượt capacity" />
            )}
          </div>

          {!expanded && plannedBugs.length > 0 && (
            <button
              type="button"
              onClick={copyPlan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 transition-colors"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Đã copy' : 'Copy'}</span>
            </button>
          )}

          <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200/80 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs dark:border-blue-500/30 dark:bg-neutral-900 dark:text-blue-300">
            <span>{expanded ? 'Thu gọn' : 'Mở rộng'}</span>
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </span>
        </div>
      </div>

      {/* Expandable planning workspace */}
      {expanded && (
        <div>
          <div className="border-b border-blue-100/80 px-4 sm:px-5 py-3.5 dark:border-blue-500/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={sprintName}
                  onChange={(e) => setSprintName(e.target.value)}
                  className="w-44 rounded-lg border border-blue-200 bg-white/90 px-3 py-1.5 text-sm font-medium text-gray-800 outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-100"
                  aria-label="Tên sprint"
                />
                <select
                  value={capacityMode}
                  onChange={(e) => setCapacityMode(e.target.value)}
                  className="rounded-lg border border-blue-200 bg-white/90 px-2.5 py-1.5 text-sm text-gray-700 outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-200"
                >
                  <option value="bugs">Theo số bug</option>
                  <option value="sp">Theo story point</option>
                </select>
                <label className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white/90 px-2.5 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-800">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={capacity}
                    onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-12 bg-transparent text-center font-semibold text-gray-800 outline-none dark:text-gray-100"
                    aria-label="Capacity"
                  />
                  <span className="text-xs text-gray-500 dark:text-gray-400">capacity</span>
                </label>
                {isOverCapacity && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                    <AlertCircle size={13} /> Vượt capacity
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={suggest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-neutral-900 dark:text-blue-300 dark:hover:bg-blue-500/10"
                >
                  <Sparkles size={14} /> Gợi ý bug ưu tiên
                </button>
                <button
                  type="button"
                  onClick={savePlan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-gray-200"
                >
                  <Save size={14} /> {saved ? 'Đã lưu' : 'Lưu nháp'}
                </button>
                <button
                  type="button"
                  onClick={confirmPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                >
                  <Check size={14} /> {confirmed ? 'Đã chốt' : 'Chốt kế hoạch'}
                </button>
                <button
                  type="button"
                  onClick={copyPlan}
                  disabled={!plannedBugs.length}
                  title={plannedBugs.length ? 'Copy danh sách bug theo thứ tự ưu tiên' : 'Thêm bug vào sprint để copy danh sách'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Đã copy' : 'Copy danh sách'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 p-4 lg:grid-cols-2">
            {/* Available backlog */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver('available') }}
              onDrop={(e) => {
                e.preventDefault()
                const source = e.dataTransfer.getData('text/plain') || dragKey
                if (source && plannedKeys.includes(source)) removeBug(source)
                setDragOver(null)
              }}
              className={`rounded-xl border bg-white/80 p-3 dark:bg-neutral-900/60 ${
                dragOver === 'available'
                  ? 'border-blue-400 ring-2 ring-blue-500/20'
                  : 'border-gray-200/80 dark:border-neutral-800'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">Backlog khả dụng</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{availableBugs.length} bug khớp bộ lọc hiện tại</p>
                </div>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600 dark:bg-neutral-800 dark:text-gray-300 tabular-nums">
                  {availableBugs.length}
                </span>
              </div>

              <div className="max-h-[370px] space-y-2 overflow-y-auto pr-1">
                {availableBugs.slice(0, 60).map((bug) => (
                  <div
                    key={bug.key}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', bug.key); setDragKey(bug.key) }}
                    onDragEnd={() => setDragKey(null)}
                    className="group flex cursor-grab items-center gap-2 rounded-lg border border-gray-100 bg-white p-2.5 hover:border-blue-200 hover:shadow-2xs dark:border-neutral-800 dark:bg-neutral-900"
                  >
                    <GripVertical size={15} className="shrink-0 text-gray-300 group-hover:text-blue-400" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openBug(bug)}
                          className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {bug.key}
                        </button>
                        {isQcPushBug(bug) && <Flame size={12} className="text-amber-500 fill-amber-500 shrink-0" title="QC Push" />}
                        {isReviewedOpenBug(bug) && (
                          <span
                            title={`Đã review — còn lỗi (${REVIEWED_OPEN_LABEL})`}
                            className="inline-flex items-center gap-0.5 rounded px-1 py-0.2 text-[9px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 shrink-0"
                          >
                            <ClipboardCheck size={9} /> Review
                          </span>
                        )}
                        {bug.severity && bug.severity !== 'None' && (
                          <span className={`px-1 py-0.2 rounded text-[9px] font-semibold ${severityBadgeStyle(bug.severity)}`}>
                            {bug.severity}
                          </span>
                        )}
                        <span
                          className="truncate text-[11px] text-indigo-600 dark:text-indigo-400 max-w-[150px]"
                          title={bug.epicName ? `[${bug.epic}] ${bug.epicName}` : bug.epic}
                        >
                          {bug.epic ? `[${bug.epic}] ${bug.epicName || ''}` : 'Chưa gán Epic'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-gray-700 dark:text-gray-300" title={bug.summary}>
                        {bug.summary}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                      {storyPointsOf(bug)} SP
                    </span>
                    <button
                      type="button"
                      onClick={() => addBug(bug.key)}
                      title="Thêm vào sprint"
                      className="rounded-md p-1 text-gray-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-500/10"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                ))}
                {availableBugs.length === 0 && (
                  <div className="flex min-h-28 items-center justify-center rounded-lg border border-dashed border-gray-200 text-center text-xs text-gray-400 dark:border-neutral-700">
                    Không còn bug phù hợp bộ lọc
                  </div>
                )}
                {availableBugs.length > 60 && (
                  <p className="pt-2 text-center text-[11px] text-gray-400">
                    Hiển thị 60 bug đầu tiên — dùng bộ lọc bên dưới để thu hẹp.
                  </p>
                )}
              </div>
            </div>

            {/* Planned sprint column */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver('planned') }}
              onDrop={(e) => handleDrop(e, plannedKeys.length)}
              className={`rounded-xl border p-3 ${
                dragOver === 'planned'
                  ? 'border-blue-400 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-500/10'
                  : 'border-blue-200/80 bg-blue-50/40 dark:border-blue-500/20 dark:bg-blue-500/5'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                    {sprintName || 'Sprint kế tiếp'}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Thứ tự từ trên xuống là mức ưu tiên
                  </p>
                </div>
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 tabular-nums">
                  {plannedBugs.length} bug · {totalSP} SP
                </span>
              </div>

              <div className="max-h-[370px] min-h-[150px] space-y-2 overflow-y-auto pr-1">
                {plannedBugs.map((bug, index) => (
                  <div
                    key={bug.key}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(index) }}
                    onDrop={(e) => handleDrop(e, index)}
                  >
                    <PlanBugCard
                      bug={bug}
                      onRemove={removeBug}
                      onDragStart={(e, key) => { e.dataTransfer.setData('text/plain', key); setDragKey(key) }}
                      onDragEnd={() => { setDragKey(null); setDragOver(null) }}
                      onOpen={openBug}
                    />
                  </div>
                ))}
                {plannedBugs.length === 0 && (
                  <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed border-blue-200 text-center dark:border-blue-500/30">
                    <Target size={24} className="mb-2 text-blue-300" />
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-300">Kéo bug vào đây để lập kế hoạch</p>
                    <p className="mt-1 text-xs text-gray-400">Hoặc bấm dấu + ở backlog khả dụng</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
