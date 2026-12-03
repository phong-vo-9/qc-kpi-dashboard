import { useEffect, useMemo, useState } from 'react'
import {
  X,
  Plus,
  Link2,
  Pencil,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FolderKanban,
  Lock,
  Sparkles,
  FileText,
  Calendar,
  Tag,
  CheckSquare,
  Square,
  RotateCcw,
} from 'lucide-react'
import { api } from '../../lib/api.js'

const ENVIRONMENTS = ['Production', 'Canary', 'Staging', 'UAT']

function buildDefaultSummary(sprint) {
  if (!sprint?.name) return '[Regression Test] Sprint GMS'
  const name = String(sprint.name).trim()
  const m = name.match(/^GMS\s+(\d{1,2}\/\d{1,2}\/\d{4})\s*[-–→]\s*(\d{1,2}\/\d{1,2}\/\d{4})/i)
  if (m) return `[Regression Test] Sprint GMS - ${m[1]} → ${m[2]}`
  return `[Regression Test] Sprint ${name}`
}

function buildLiveDescription({ selectedCycles = [], priorityNotes = '', jiraUrl = 'https://jira.vexere.net' }) {
  const baseUrl = String(jiraUrl || 'https://jira.vexere.net').replace(/\/$/, '')
  const lines = ['h2. Checklist theo module']

  selectedCycles.forEach((cycle, idx) => {
    const displayName = cycle.displayName || cycle.name
    const cases = Array.isArray(cycle.cases) ? cycle.cases : []
    const cycleUrl = `${baseUrl}/secure/Tests.jspa#/testPlayer/${cycle.cycleKey}`

    lines.push(`h3. ${idx + 1}. ${displayName} (${cases.length} testcase)`)
    lines.push('')
    lines.push(`*Test cycle:* [${cycle.cycleKey} — ${displayName}|${cycleUrl}]`)

    for (const tc of cases) {
      const cleanTitle = String(tc.title || tc.name || tc.key)
        .replace(/^GMS PROD\s*-\s*[^-]+\s*-\s*/i, '')
        .trim()
      const suffix = cleanTitle.endsWith('.') ? '' : '.'
      lines.push(` * ${cleanTitle} (${tc.key})${suffix}`)
    }
    lines.push('')
  })

  const trimmedNotes = String(priorityNotes || '').trim()
  if (trimmedNotes) {
    lines.push('h2. Các điểm cần ưu tiên kiểm tra lại')
    for (const rawLine of trimmedNotes.split(/\r?\n/)) {
      const l = rawLine.trim()
      if (!l) continue
      lines.push(/^[*#]\s+/.test(l) ? ` ${l}` : ` * ${l}`)
    }
  }

  return lines.join('\n').trim()
}

export default function GmsRegressionTaskModal({
  isOpen,
  mode = 'create', // 'create' | 'link' | 'edit'
  editingTask = null,
  allCycles = [],
  jiraUrl = 'https://jira.vexere.net',
  onClose,
  onSuccess,
}) {
  const [activeMode, setActiveMode] = useState(mode)
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // Jira metadata from API
  const [sprints, setSprints] = useState([])
  const [myself, setMyself] = useState(null)

  // Form fields
  const [existingIssueKey, setExistingIssueKey] = useState('')
  const [summary, setSummary] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [sprintName, setSprintName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [environment, setEnvironment] = useState('Production')
  const [qcWeight, setQcWeight] = useState(5)
  const [labelsInput, setLabelsInput] = useState('')
  const [priorityNotes, setPriorityNotes] = useState('')
  const [selectedCycleKeys, setSelectedCycleKeys] = useState([])
  const [linkCycles, setLinkCycles] = useState(true)
  const [syncDescToJira, setSyncDescToJira] = useState(true)

  // Description preview & manual override
  const [customDescription, setCustomDescription] = useState('')
  const [isDescriptionEdited, setIsDescriptionEdited] = useState(false)

  // Group Regression Modules in logical business order
  const orderedCycles = useMemo(() => {
    const order = [
      'SSD-C507', 'SSD-C495', 'SSD-C508', 'SSD-C494',
      'SSD-C504', 'SSD-C498', 'SSD-C499', 'SSD-C496', 'SSD-C497',
      'SSD-C503', 'SSD-C506',
      'SSD-C501', 'SSD-C502',
      'SSD-C505', 'SSD-C500',
    ]
    return [...allCycles].sort((a, b) => {
      const ia = order.indexOf(a.cycleKey)
      const ib = order.indexOf(b.cycleKey)
      if (ia !== -1 && ib !== -1) return ia - ib
      if (ia !== -1) return -1
      if (ib !== -1) return 1
      return (a.moduleOrder ?? 99) - (b.moduleOrder ?? 99)
    })
  }, [allCycles])

  const moduleGroups = useMemo(() => {
    const map = new Map()
    for (const c of orderedCycles) {
      const key = c.moduleId || 'other'
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          label: c.moduleLabel || 'Khác',
          order: c.moduleOrder ?? 99,
          items: [],
        })
      }
      map.get(key).items.push(c)
    }
    return [...map.values()].sort((a, b) => a.order - b.order)
  }, [orderedCycles])

  const selectedCycles = useMemo(() => {
    const set = new Set(selectedCycleKeys)
    return orderedCycles.filter((c) => set.has(c.cycleKey))
  }, [orderedCycles, selectedCycleKeys])

  const totalSelectedCases = useMemo(
    () => selectedCycles.reduce((s, c) => s + (c.totalCases || 0), 0),
    [selectedCycles]
  )

  const autoDescription = useMemo(
    () => buildLiveDescription({ selectedCycles, priorityNotes, jiraUrl }),
    [selectedCycles, priorityNotes, jiraUrl]
  )

  const effectiveDescription = isDescriptionEdited ? customDescription : autoDescription

  // Initialize modal state on open
  useEffect(() => {
    if (!isOpen) return
    setActiveMode(mode)
    setErrorMsg('')
    setIsDescriptionEdited(false)
    setCustomDescription('')

    if (mode === 'edit' && editingTask) {
      setSummary(editingTask.summary || '')
      setSprintId(editingTask.sprintId ? String(editingTask.sprintId) : '')
      setSprintName(editingTask.sprintName || '')
      setStartDate(editingTask.startDate || '')
      setEndDate(editingTask.endDate || '')
      setEnvironment(editingTask.environment || 'Production')
      setQcWeight(editingTask.qcWeight || 5)
      setLabelsInput((editingTask.labels || []).join(', '))
      setPriorityNotes(editingTask.priorityNotes || '')
      setSelectedCycleKeys(editingTask.cycleKeys || [])
      setLinkCycles(true)
      setSyncDescToJira(true)
      return
    }

    // Create or Link mode: pre-tick all unlocked Regression Modules
    const defaultUnlocked = orderedCycles
      .filter((c) => !c.isLocked && !c.blockedReason)
      .map((c) => c.cycleKey)
    setSelectedCycleKeys(defaultUnlocked)
    setExistingIssueKey('')
    setPriorityNotes('')
    setLinkCycles(true)
    setSyncDescToJira(mode === 'create')

    setLoadingMeta(true)
    api('/api/gms-automation/regression-tasks/meta')
      .then((meta) => {
        if (!meta || meta.error) return
        setSprints(meta.sprints || [])
        setMyself(meta.myself || null)
        const d = meta.defaults || {}
        setSummary(d.summary || '[Regression Test] Sprint GMS')
        setSprintId(d.sprintId ? String(d.sprintId) : '')
        setSprintName(d.sprintName || '')
        setStartDate(d.startDate || '')
        setEndDate(d.endDate || '')
        setEnvironment(d.environment || 'Production')
        setQcWeight(d.qcWeight || 5)
        setLabelsInput((d.labels || []).join(', '))
        if (Array.isArray(d.cycleKeys) && d.cycleKeys.length > 0) {
          setSelectedCycleKeys(d.cycleKeys)
        }
      })
      .catch(() => {})
      .finally(() => setLoadingMeta(false))
  }, [isOpen, mode, editingTask]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null

  const handleSprintChange = (newSprintId) => {
    setSprintId(newSprintId)
    const found = sprints.find((s) => String(s.id) === String(newSprintId))
    if (found) {
      setSprintName(found.name)
      setSummary(buildDefaultSummary(found))
      if (found.startDate) setStartDate(found.startDate)
      if (found.endDate) setEndDate(found.endDate)
    } else {
      setSprintName('')
    }
  }

  const toggleCycle = (cycleKey) => {
    setSelectedCycleKeys((prev) =>
      prev.includes(cycleKey) ? prev.filter((k) => k !== cycleKey) : [...prev, cycleKey]
    )
  }

  const toggleGroup = (group) => {
    const unlockedKeys = group.items
      .filter((c) => !c.isLocked && !c.blockedReason)
      .map((c) => c.cycleKey)
    const keysToUse = unlockedKeys.length > 0 ? unlockedKeys : group.items.map((c) => c.cycleKey)
    const allSelected = keysToUse.every((k) => selectedCycleKeys.includes(k))
    if (allSelected) {
      setSelectedCycleKeys((prev) => prev.filter((k) => !keysToUse.includes(k)))
    } else {
      setSelectedCycleKeys((prev) => Array.from(new Set([...prev, ...keysToUse])))
    }
  }

  const selectAllUnlocked = () => {
    setSelectedCycleKeys(
      orderedCycles.filter((c) => !c.isLocked && !c.blockedReason).map((c) => c.cycleKey)
    )
  }

  const clearAll = () => setSelectedCycleKeys([])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (selectedCycleKeys.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 Regression Module.')
      return
    }

    if (activeMode === 'create' && !summary.trim()) {
      setErrorMsg('Vui lòng nhập Summary cho Task Regression.')
      return
    }
    if (activeMode === 'link' && !existingIssueKey.trim()) {
      setErrorMsg('Vui lòng nhập mã Task Jira có sẵn (VD: GOP-4694).')
      return
    }

    setSubmitting(true)
    try {
      const labels = labelsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      let res
      if (activeMode === 'edit' && editingTask) {
        res = await api(`/api/gms-automation/regression-tasks/${editingTask.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            summary: summary.trim(),
            cycleKeys: selectedCycleKeys,
            priorityNotes,
            description: effectiveDescription,
            syncDescriptionToJira: syncDescToJira,
            linkNewCycles: linkCycles,
          }),
        })
      } else if (activeMode === 'link') {
        res = await api('/api/gms-automation/regression-tasks/link-existing', {
          method: 'POST',
          body: JSON.stringify({
            issueKey: existingIssueKey.trim(),
            cycleKeys: selectedCycleKeys,
            priorityNotes,
            description: effectiveDescription,
            updateDescription: syncDescToJira,
            linkCycles,
          }),
        })
      } else {
        res = await api('/api/gms-automation/regression-tasks', {
          method: 'POST',
          body: JSON.stringify({
            summary: summary.trim(),
            sprintId: sprintId ? Number(sprintId) : null,
            sprintName,
            startDate,
            endDate,
            environment,
            qcWeight: Number(qcWeight) || 5,
            labels,
            cycleKeys: selectedCycleKeys,
            priorityNotes,
            description: effectiveDescription,
            linkCycles,
          }),
        })
      }

      if (res?.error) {
        setErrorMsg(res.error)
        return
      }

      onSuccess?.(res, activeMode)
      onClose?.()
    } catch (err) {
      setErrorMsg(err.message || 'Có lỗi xảy ra khi xử lý Task Regression.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 dark:border-neutral-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              {activeMode === 'edit' ? (
                <Pencil size={18} />
              ) : activeMode === 'link' ? (
                <Link2 size={18} />
              ) : (
                <Plus size={18} />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">
                {activeMode === 'edit'
                  ? `Chỉnh sửa Task Regression ${editingTask?.issueKey || ''}`
                  : activeMode === 'link'
                  ? 'Liên kết Task Regression có sẵn từ Jira'
                  : 'Tạo Task Regression Test lên Jira'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Chuẩn template GOP-4602 · Tự động viết Description theo các Regression Module đã chọn & gắn Test Cycle
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode !== 'edit' && (
              <div className="inline-flex p-0.5 rounded-xl bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('create')
                    setSyncDescToJira(true)
                    setErrorMsg('')
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    activeMode === 'create'
                      ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}
                >
                  Tạo Task mới
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('link')
                    setSyncDescToJira(false)
                    setErrorMsg('')
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    activeMode === 'link'
                      ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                      : 'text-gray-600 dark:text-gray-400'
                  }`}
                >
                  Gắn Task có sẵn
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-gray-100 dark:divide-neutral-800">
            {/* LEFT COLUMN: Task info + Regression Module picker */}
            <div className="lg:col-span-7 p-5 space-y-5">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Task metadata inputs */}
              {activeMode === 'link' ? (
                <div className="space-y-3 bg-gray-50/70 dark:bg-neutral-950/40 p-4 rounded-xl border border-gray-200/70 dark:border-neutral-800">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                      Mã Task Jira đã tạo sẵn (VD: GOP-4694)
                    </span>
                    <input
                      type="text"
                      value={existingIssueKey}
                      onChange={(e) => setExistingIssueKey(e.target.value)}
                      placeholder="Nhập mã task hoặc dán link Jira (VD: GOP-4694)..."
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-mono text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </label>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Hệ thống sẽ lấy thông tin Sprint & tiêu đề từ Jira, gắn các Regression Module bạn chọn bên dưới để chạy hàng loạt và báo cáo.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 bg-gray-50/70 dark:bg-neutral-950/40 p-4 rounded-xl border border-gray-200/70 dark:border-neutral-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Thông tin Task Jira (Project GOP)
                    </span>
                    {loadingMeta && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                        <Loader2 size={12} className="animate-spin" />
                        Đang tải Sprint...
                      </span>
                    )}
                    {!loadingMeta && myself?.displayName && (
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">
                        QC: <strong className="text-gray-700 dark:text-gray-200">{myself.displayName}</strong>
                      </span>
                    )}
                  </div>

                  {/* Summary */}
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                      Summary <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="text"
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="[Regression Test] Sprint GMS - DD/MM/YYYY → DD/MM/YYYY"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </label>

                  {activeMode === 'create' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block space-y-1 sm:col-span-2">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1">
                            <Calendar size={12} /> Sprint GMS
                          </span>
                          <select
                            value={sprintId}
                            onChange={(e) => handleSprintChange(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          >
                            <option value="">-- Không gắn Sprint --</option>
                            {sprints.map((s) => (
                              <option key={s.id} value={String(s.id)}>
                                {s.name} {s.state === 'active' ? '(Đang chạy)' : '(Sắp tới)'}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                            Environment
                          </span>
                          <select
                            value={environment}
                            onChange={(e) => setEnvironment(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          >
                            {ENVIRONMENTS.map((env) => (
                              <option key={env} value={env}>
                                {env}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                            Start date
                          </span>
                          <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                            End / Due date
                          </span>
                          <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                            QC Weight
                          </span>
                          <input
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={qcWeight}
                            onChange={(e) => setQcWeight(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1">
                          <Tag size={12} /> Labels (cách nhau bằng dấu phẩy)
                        </span>
                        <input
                          type="text"
                          value={labelsInput}
                          onChange={(e) => setLabelsInput(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}

              {/* Regression Modules Checkbox Picker */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                      Chọn Regression Modules
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
                      {selectedCycleKeys.length}/{orderedCycles.length} module · {totalSelectedCases} TC
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectAllUnlocked}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                    >
                      Chọn tất cả mở khóa
                    </button>
                    <span className="text-gray-300 dark:text-neutral-700">|</span>
                    <button
                      type="button"
                      onClick={clearAll}
                      className="text-gray-500 dark:text-gray-400 hover:underline font-medium cursor-pointer"
                    >
                      Bỏ chọn hết
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {moduleGroups.map((group) => {
                    const unlockedInGroup = group.items.filter((c) => !c.isLocked && !c.blockedReason)
                    const selectedInGroup = group.items.filter((c) =>
                      selectedCycleKeys.includes(c.cycleKey)
                    ).length

                    return (
                      <div
                        key={group.id}
                        className="rounded-xl border border-gray-200/80 dark:border-neutral-800 overflow-hidden bg-white dark:bg-neutral-900"
                      >
                        <div className="px-3.5 py-2 bg-gray-50/90 dark:bg-neutral-800/60 flex items-center justify-between gap-2 border-b border-gray-100 dark:border-neutral-800">
                          <button
                            type="button"
                            onClick={() => toggleGroup(group)}
                            className="inline-flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-100 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            <FolderKanban size={13} className="text-emerald-600 dark:text-emerald-400" />
                            <span>{group.label}</span>
                          </button>
                          <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                            Đã chọn {selectedInGroup}/{group.items.length}
                            {unlockedInGroup.length < group.items.length
                              ? ` (${group.items.length - unlockedInGroup.length} tạm khóa)`
                              : ''}
                          </span>
                        </div>

                        <div className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                          {group.items.map((cycle) => {
                            const isChecked = selectedCycleKeys.includes(cycle.cycleKey)
                            const isLocked = Boolean(cycle.isLocked || cycle.blockedReason)
                            return (
                              <label
                                key={cycle.cycleKey}
                                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                                  isChecked
                                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                                    : 'hover:bg-gray-50/80 dark:hover:bg-neutral-800/40'
                                } ${isLocked && !isChecked ? 'opacity-65' : ''}`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleCycle(cycle.cycleKey)}
                                    className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                                  />
                                  <span className="px-1.5 py-0.5 rounded font-mono font-bold text-[11px] bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300 shrink-0">
                                    {cycle.cycleKey}
                                  </span>
                                  <span className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                                    {cycle.displayName || cycle.name}
                                  </span>
                                  {isLocked && (
                                    <span
                                      title={cycle.blockedReason || 'Đang tạm khóa'}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60 shrink-0"
                                    >
                                      <Lock size={10} /> Tạm khóa
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0 tabular-nums text-[11px]">
                                  <span className="text-gray-500 dark:text-gray-400">
                                    {cycle.totalCases} TC
                                  </span>
                                  {cycle.failCount > 0 ? (
                                    <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 font-semibold">
                                      {cycle.failCount} Fail
                                    </span>
                                  ) : cycle.totalCases > 0 && cycle.passCount >= cycle.totalCases ? (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 font-semibold">
                                      Pass
                                    </span>
                                  ) : null}
                                </div>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Priority Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-200 block">
                  Các điểm cần ưu tiên kiểm tra lại (tùy chọn — mỗi dòng 1 ý, tự thêm mục h2 cuối Description)
                </label>
                <textarea
                  rows={3}
                  value={priorityNotes}
                  onChange={(e) => setPriorityNotes(e.target.value)}
                  placeholder="VD: Kiểm tra kỹ luồng chuyển hoàn mới sau khi cập nhật bảng giá..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
            </div>

            {/* RIGHT COLUMN: Live Jira Description Preview & Options */}
            <div className="lg:col-span-5 p-5 bg-gray-50/50 dark:bg-neutral-950/30 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FileText size={15} className="text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                    Preview Description Jira
                  </h3>
                </div>
                {isDescriptionEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDescriptionEdited(false)
                      setCustomDescription('')
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    Tạo lại tự động
                  </button>
                )}
              </div>

              <p className="text-[11px] text-gray-500 dark:text-gray-400 -mt-2">
                Tự động sinh theo chuẩn Jira Wiki Markup của <strong>GOP-4602</strong> từ các module & testcase đã chọn. Bạn có thể chỉnh sửa trực tiếp trước khi tạo.
              </p>

              <textarea
                value={effectiveDescription}
                onChange={(e) => {
                  setIsDescriptionEdited(true)
                  setCustomDescription(e.target.value)
                }}
                rows={18}
                className="flex-1 min-h-[340px] w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-[11px] leading-relaxed text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 resize-y"
              />

              {/* Sync / TraceLink checkboxes */}
              <div className="space-y-2.5 bg-white dark:bg-neutral-900 p-3.5 rounded-xl border border-gray-200/80 dark:border-neutral-800">
                <label className="flex items-start gap-2.5 text-xs text-gray-700 dark:text-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkCycles}
                    onChange={(e) => setLinkCycles(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                  />
                  <span>
                    <strong className="font-semibold">Tự động gắn các Test Cycle vào Task trên Jira</strong>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                      Thêm liên kết Zephyr (traceLinks) cho {selectedCycleKeys.length} cycle đã chọn, giữ nguyên các liên kết cũ.
                    </span>
                  </span>
                </label>

                {activeMode !== 'create' && (
                  <label className="flex items-start gap-2.5 text-xs text-gray-700 dark:text-gray-200 cursor-pointer pt-1 border-t border-gray-100 dark:border-neutral-800">
                    <input
                      type="checkbox"
                      checked={syncDescToJira}
                      onChange={(e) => setSyncDescToJira(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                    />
                    <span>
                      <strong className="font-semibold">Cập nhật Description mới lên Task Jira</strong>
                      <span className="block text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        Ghi đè phần mô tả của {activeMode === 'edit' ? editingTask?.issueKey : existingIssueKey || 'task'} bằng nội dung Preview phía trên.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 sticky bottom-0">
            <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
              <Sparkles size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>
                Đã chọn <strong className="text-gray-800 dark:text-gray-100">{selectedCycleKeys.length}</strong> module ({totalSelectedCases} testcase)
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || selectedCycleKeys.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>
                      {activeMode === 'create'
                        ? 'Đang tạo Task & gắn Cycle...'
                        : 'Đang lưu & đồng bộ Jira...'}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    <span>
                      {activeMode === 'edit'
                        ? 'Lưu thay đổi'
                        : activeMode === 'link'
                        ? 'Liên kết Task Regression'
                        : 'Tạo Task lên Jira'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
