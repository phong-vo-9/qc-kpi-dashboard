import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  XCircle,
  AlertOctagon,
  Clock,
  Plus,
  Trash2,
  RotateCw,
  ChevronDown,
  ChevronUp,
  Bug,
  MessageSquareText,
  Image as ImageIcon,
  Upload,
  Play,
  Sparkles,
  CheckCheck,
  X,
  Loader2,
  AlertTriangle,
  Copy,
  Check,
  Server,
} from 'lucide-react'
import {
  ITEM_STATUS_META,
  PRIORITY_BADGE,
  TEST_TYPE_LABEL,
  computeChecklistStats,
  readFileAsDataUrl,
  extractImagesFromClipboardEvent,
} from './acceptance-utils.js'

export function AcceptanceChecklistPanel({
  session,
  onUpdateChecklist,
  onRegenerateChecklist,
  onProceedToBugApproval,
  onProceedToCommentApproval,
  onRunSingleItem,
  onRunSingleApiItem,
  runningItemId = null,
  isRunActive = false,
  isRegenerating = false,
  isGeneratingBugs = false,
  isSaving = false,
}) {
  const [filterStatus, setFilterStatus] = useState('all')
  const [expandedIds, setExpandedIds] = useState(() => new Set())
  const [lightboxImg, setLightboxImg] = useState(null)
  const [copiedCurlId, setCopiedCurlId] = useState(null)

  const checklist = session?.checklist || []
  const stats = useMemo(() => computeChecklistStats(checklist), [checklist])

  const filteredItems = useMemo(() => {
    return checklist.filter((item) => {
      if (filterStatus === 'all') return true
      return (item.status || 'pending') === filterStatus
    })
  }, [checklist, filterStatus])

  // Group items by group name preserving order
  const groupedItems = useMemo(() => {
    const groups = []
    const map = new Map()
    for (const item of filteredItems) {
      const g = item.group || 'Luồng chính (Happy Path)'
      if (!map.has(g)) {
        const entry = { name: g, items: [] }
        map.set(g, entry)
        groups.push(entry)
      }
      map.get(g).items.push(item)
    }
    return groups
  }, [filteredItems])

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const updateItem = (id, patch) => {
    const next = checklist.map((item) => (item.id === id ? { ...item, ...patch } : item))
    onUpdateChecklist(next)
  }

  const removeItem = (id) => {
    const next = checklist.filter((item) => item.id !== id)
    onUpdateChecklist(next)
  }

  const addManualItem = () => {
    const newId = `ac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const nextNum = checklist.length + 1
    const newItem = {
      id: newId,
      code: `AC-${String(nextNum).padStart(2, '0')}`,
      group: 'Hạng mục bổ sung của QC',
      title: 'Hạng mục nghiệm thu mới',
      precondition: `Đăng nhập môi trường ${session.environment || 'UAT'}`,
      steps: ['Bước 1: Mở màn hình chức năng', 'Bước 2: Thực hiện kiểm tra'],
      expectedResult: 'Hoạt động đúng yêu cầu nghiệp vụ',
      priority: 'P1',
      testType: 'manual',
      sourceRef: 'QC thêm thủ công',
      selected: true,
      status: 'pending',
      actualResult: '',
      notes: '',
      evidenceImages: [],
    }
    onUpdateChecklist([...checklist, newItem])
    setExpandedIds((prev) => new Set(prev).add(newId))
  }

  const markAllPendingAsPass = () => {
    const next = checklist.map((item) =>
      item.selected !== false && (!item.status || item.status === 'pending')
        ? { ...item, status: 'pass', actualResult: item.actualResult || 'Đạt yêu cầu' }
        : item
    )
    onUpdateChecklist(next)
  }

  const handleImageFiles = async (itemId, fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'))
    if (files.length === 0) return
    const loaded = await Promise.all(files.map(readFileAsDataUrl))
    const target = checklist.find((i) => i.id === itemId)
    if (!target) return
    updateItem(itemId, {
      evidenceImages: [...(target.evidenceImages || []), ...loaded],
    })
  }

  const handlePasteEvidence = async (itemId, e) => {
    const imgs = await extractImagesFromClipboardEvent(e)
    if (imgs.length === 0) return
    e.preventDefault()
    const target = checklist.find((i) => i.id === itemId)
    if (!target) return
    updateItem(itemId, {
      evidenceImages: [...(target.evidenceImages || []), ...imgs],
    })
  }

  const removeEvidenceImage = (itemId, imgId) => {
    const target = checklist.find((i) => i.id === itemId)
    if (!target) return
    updateItem(itemId, {
      evidenceImages: (target.evidenceImages || []).filter((img) => img.id !== imgId),
    })
  }

  const progressPct = stats.total > 0 ? Math.round((stats.executed / stats.total) * 100) : 0

  return (
    <div className="space-y-4">
      {/* KPI & Progress bar */}
      <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-neutral-950 border border-gray-200/70 dark:border-neutral-800">
            <div className="text-[11px] font-medium text-gray-500">Tổng mục chọn</div>
            <div className="text-xl font-bold text-gray-900 dark:text-gray-100">{stats.total}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900">
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">PASS</div>
            <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{stats.pass}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900">
            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">FAIL</div>
            <div className="text-xl font-bold text-rose-700 dark:text-rose-300">{stats.fail}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">BLOCKED</div>
            <div className="text-xl font-bold text-amber-700 dark:text-amber-300">{stats.blocked}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900">
            <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300">Tiến độ kiểm thử</div>
            <div className="text-xl font-bold text-blue-700 dark:text-blue-300">{progressPct}%</div>
          </div>
        </div>

        {/* Progress strip */}
        <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden flex">
          {stats.total > 0 && (
            <>
              <div
                style={{ width: `${(stats.pass / stats.total) * 100}%` }}
                className="bg-emerald-500 transition-all"
              />
              <div
                style={{ width: `${(stats.fail / stats.total) * 100}%` }}
                className="bg-rose-500 transition-all"
              />
              <div
                style={{ width: `${(stats.blocked / stats.total) * 100}%` }}
                className="bg-amber-500 transition-all"
              />
            </>
          )}
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `Tất cả (${checklist.length})` },
              { id: 'pending', label: `Chưa test (${stats.pending})` },
              { id: 'pass', label: `Pass (${stats.pass})` },
              { id: 'fail', label: `Fail (${stats.fail})` },
              { id: 'blocked', label: `Blocked (${stats.blocked})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterStatus(f.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  filterStatus === f.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-700'
                }`}
              >
                {f.label}
              </button>
            ))}
            {isSaving && <span className="text-[11px] text-gray-400 ml-1">Đang lưu...</span>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addManualItem}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-gray-50 dark:hover:bg-neutral-800"
            >
              <Plus size={13} />
              Thêm mục
            </button>
            {stats.pending > 0 && (
              <button
                type="button"
                onClick={markAllPendingAsPass}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70"
              >
                <CheckCheck size={13} />
                Pass tất cả mục chờ
              </button>
            )}
            <button
              type="button"
              onClick={onRegenerateChecklist}
              disabled={isRegenerating || isRunActive}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-gray-50 dark:hover:bg-neutral-800 disabled:opacity-50"
            >
              <RotateCw size={13} className={isRegenerating ? 'animate-spin' : ''} />
              AI xuất lại
            </button>
          </div>
        </div>
      </div>

      {/* Checklist groups */}
      <div className="space-y-4">
        {groupedItems.map((group) => (
          <div
            key={group.name}
            className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl overflow-hidden shadow-xs"
          >
            <div className="px-4 py-2.5 bg-gray-50 dark:bg-neutral-950 border-b border-gray-200 dark:border-neutral-800 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-gray-700 dark:text-gray-300">
                {group.name}
              </span>
              <span className="text-[11px] text-gray-500">{group.items.length} mục</span>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-neutral-800">
              {group.items.map((item) => {
                const expanded = expandedIds.has(item.id)
                const st = item.status || 'pending'
                const imgCount = item.evidenceImages?.length || 0
                const isRunningThis = runningItemId === item.id
                const apiErrCount = item.diagnostics?.failedRequestCount || 0
                const consoleErrCount = item.diagnostics?.consoleErrorCount || 0
                return (
                  <div
                    key={item.id}
                    className={`transition-colors ${
                      isRunningThis
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-inset ring-indigo-400/60'
                        : item.selected === false
                          ? 'opacity-55 bg-gray-50/50 dark:bg-neutral-950/40'
                          : st === 'fail'
                            ? 'bg-rose-50/30 dark:bg-rose-950/15'
                            : ''
                    }`}
                  >
                    {/* Main row */}
                    <div className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={item.selected !== false}
                          onChange={(e) => updateItem(item.id, { selected: e.target.checked })}
                          className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          title="Bao gồm mục này trong phạm vi nghiệm thu"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-mono font-bold text-gray-500 dark:text-gray-400">
                              {item.code}
                            </span>
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${PRIORITY_BADGE[item.priority] || PRIORITY_BADGE.P1}`}>
                              {item.priority || 'P1'}
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                              {TEST_TYPE_LABEL[item.testType] || 'Auto UI'}
                            </span>
                            {item.sourceRef && (
                              <span className="text-[10px] text-gray-400 dark:text-gray-500">
                                Nguồn: {item.sourceRef}
                              </span>
                            )}
                            {imgCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
                                <ImageIcon size={10} />
                                {imgCount} ảnh
                              </span>
                            )}
                            {isRunningThis && (
                              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-semibold">
                                <Loader2 size={10} className="animate-spin" />
                                Đang tự động test...
                              </span>
                            )}
                            {(apiErrCount > 0 || consoleErrCount > 0) && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold">
                                <AlertTriangle size={10} />
                                {apiErrCount > 0 ? `${apiErrCount} API lỗi` : ''}{apiErrCount > 0 && consoleErrCount > 0 ? ' · ' : ''}{consoleErrCount > 0 ? `${consoleErrCount} Console` : ''}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="text-left text-sm font-medium text-gray-900 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 mt-0.5 block w-full"
                          >
                            {item.title}
                          </button>
                          {!expanded && (item.actualResult || item.expectedResult) && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                              {item.actualResult
                                ? `Thực tế: ${item.actualResult}`
                                : `Kỳ vọng: ${item.expectedResult}`}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Quick Pass / Fail / Blocked toggles + Run Single Item (UI or BE API) */}
                      <div className="flex items-center gap-1 shrink-0 pl-6 md:pl-0">
                        {item.testType === 'auto_api' && item.apiSpec?.url && onRunSingleApiItem ? (
                          <button
                            type="button"
                            disabled={isRunActive}
                            onClick={() => onRunSingleApiItem(item.id)}
                            title="Chạy trực tiếp BE/API mục này (0 request AI)"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-40"
                          >
                            <Server size={12} />
                            API
                          </button>
                        ) : onRunSingleItem && item.testType !== 'manual' ? (
                          <button
                            type="button"
                            disabled={isRunActive}
                            onClick={() => onRunSingleItem(item.id)}
                            title="Chạy tự động riêng hạng mục này bằng Playwright"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-40"
                          >
                            {isRunningThis ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { status: 'pass' })}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                            st === 'pass'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-neutral-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-neutral-700 hover:border-emerald-400 hover:text-emerald-600'
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          Pass
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateItem(item.id, { status: 'fail' })
                            setExpandedIds((prev) => new Set(prev).add(item.id))
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                            st === 'fail'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white dark:bg-neutral-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-neutral-700 hover:border-rose-400 hover:text-rose-600'
                          }`}
                        >
                          <XCircle size={13} />
                          Fail
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateItem(item.id, { status: 'blocked' })
                            setExpandedIds((prev) => new Set(prev).add(item.id))
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border transition-all ${
                            st === 'blocked'
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white dark:bg-neutral-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-neutral-700 hover:border-amber-400 hover:text-amber-600'
                          }`}
                          title="Blocked"
                        >
                          <AlertOctagon size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { status: 'pending' })}
                          className={`p-1.5 rounded-lg border transition-all ${
                            st === 'pending'
                              ? 'bg-gray-200 dark:bg-neutral-700 text-gray-800 dark:text-gray-100 border-gray-300 dark:border-neutral-600'
                              : 'bg-white dark:bg-neutral-900 text-gray-400 border-gray-200 dark:border-neutral-700 hover:text-gray-600'
                          }`}
                          title="Đặt lại Chưa test"
                        >
                          <Clock size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.id)}
                          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-800"
                          title="Xem / Sửa chi tiết"
                        >
                          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                      </div>
                    </div>

                    {/* Expanded editor & evidence */}
                    {expanded && (
                      <div
                        onPaste={(e) => handlePasteEvidence(item.id, e)}
                        className="px-4 pb-4 pt-2 ml-6 border-t border-dashed border-gray-200 dark:border-neutral-800 space-y-3"
                      >
                        <div className="grid md:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-500">Tiêu đề hạng mục</label>
                            <input
                              type="text"
                              value={item.title || ''}
                              onChange={(e) => updateItem(item.id, { title: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-gray-500">Ưu tiên</label>
                              <select
                                value={item.priority || 'P1'}
                                onChange={(e) => updateItem(item.id, { priority: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                              >
                                <option value="P0">P0 (Core)</option>
                                <option value="P1">P1 (Quan trọng)</option>
                                <option value="P2">P2 (Edge/Nhỏ)</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-gray-500">Loại test</label>
                              <select
                                value={item.testType || 'auto_ui'}
                                onChange={(e) => updateItem(item.id, { testType: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                              >
                                <option value="auto_ui">Auto UI (Playwright)</option>
                                <option value="auto_api">Auto API</option>
                                <option value="ci_playwright">CI Playwright</option>
                                <option value="manual">Manual</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="grid md:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-500">Các bước thực hiện (mỗi bước 1 dòng)</label>
                            <textarea
                              rows={3}
                              value={(item.steps || []).join('\n')}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  steps: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-500">Kết quả mong đợi (Expected Result)</label>
                            <textarea
                              rows={3}
                              value={item.expectedResult || ''}
                              onChange={(e) => updateItem(item.id, { expectedResult: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                            />
                          </div>
                        </div>

                        {/* Actual result & Evidence screenshots */}
                        <div className="space-y-2 p-3 rounded-xl bg-gray-50 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                              Kết quả thực tế / Mô tả lỗi (nếu Fail) — hỗ trợ Ctrl+V dán ảnh trực tiếp tại đây
                            </label>
                            <textarea
                              rows={2}
                              value={item.actualResult || ''}
                              onChange={(e) => updateItem(item.id, { actualResult: e.target.value })}
                              placeholder="Ghi nhận thực tế, mã lỗi API (VD: API POST /order trả 400...), số đơn mẫu..."
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800">
                              <Upload size={13} className="text-blue-500" />
                              Tải ảnh Evidence (hoặc Ctrl+V)
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  handleImageFiles(item.id, e.target.files)
                                  e.target.value = ''
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                            >
                              <Trash2 size={13} />
                              Xóa mục này
                            </button>
                          </div>

                          {imgCount > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {item.evidenceImages.map((img) => (
                                <div
                                  key={img.id}
                                  className="relative group w-24 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-neutral-700 bg-black/5"
                                >
                                  <img
                                    src={img.dataUrl}
                                    alt={img.filename}
                                    onClick={() => setLightboxImg(img)}
                                    className="w-full h-full object-cover cursor-pointer"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeEvidenceImage(item.id, img.id)}
                                    className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                    title="Xóa ảnh"
                                  >
                                    <X size={11} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* BE / API Request Spec Editor & Result Viewer (for auto_api items) */}
                          {(item.testType === 'auto_api' || item.apiSpec) && (
                            <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 space-y-2.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
                                  <Server size={13} />
                                  Cấu hình BE / API Request (chạy trực tiếp tốn 0 AI)
                                </span>
                                {item.apiSpec?.url && onRunSingleApiItem && (
                                  <button
                                    type="button"
                                    disabled={isRunActive}
                                    onClick={() => onRunSingleApiItem(item.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45"
                                  >
                                    <Play size={11} />
                                    Chạy API mục này
                                  </button>
                                )}
                              </div>

                              <div className="grid sm:grid-cols-12 gap-2">
                                <select
                                  value={item.apiSpec?.method || 'GET'}
                                  onChange={(e) =>
                                    updateItem(item.id, {
                                      apiSpec: { ...(item.apiSpec || {}), method: e.target.value },
                                    })
                                  }
                                  className="sm:col-span-2 px-2 py-1.5 text-xs font-mono font-bold rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                >
                                  {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                                    <option key={m} value={m}>{m}</option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={item.apiSpec?.url || ''}
                                  onChange={(e) =>
                                    updateItem(item.id, {
                                      apiSpec: { ...(item.apiSpec || {}), url: e.target.value },
                                    })
                                  }
                                  placeholder="/online-order/1249 hoặc https://..."
                                  className="sm:col-span-6 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                />
                                <input
                                  type="text"
                                  value={
                                    Array.isArray(item.apiSpec?.expectedStatus)
                                      ? item.apiSpec.expectedStatus.join(', ')
                                      : item.apiSpec?.expectedStatus || '200'
                                  }
                                  onChange={(e) =>
                                    updateItem(item.id, {
                                      apiSpec: {
                                        ...(item.apiSpec || {}),
                                        expectedStatus: e.target.value
                                          .split(/[,\s]+/)
                                          .map(Number)
                                          .filter(Number.isFinite),
                                      },
                                    })
                                  }
                                  placeholder="Status: 200, 201"
                                  title="Expected HTTP Status (VD: 200 hoặc 400, 422)"
                                  className="sm:col-span-2 px-2 py-1.5 text-xs font-mono rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                />
                                <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-300 px-1">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(item.apiSpec?.noAuth)}
                                    onChange={(e) =>
                                      updateItem(item.id, {
                                        apiSpec: { ...(item.apiSpec || {}), noAuth: e.target.checked },
                                      })
                                    }
                                    className="rounded border-gray-300"
                                  />
                                  No-Auth
                                </label>
                              </div>

                              <div className="grid md:grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold text-gray-500">Request Body (JSON)</label>
                                  <textarea
                                    rows={3}
                                    defaultValue={
                                      item.apiSpec?.body != null
                                        ? typeof item.apiSpec.body === 'string'
                                          ? item.apiSpec.body
                                          : JSON.stringify(item.apiSpec.body, null, 2)
                                        : ''
                                    }
                                    onBlur={(e) => {
                                      const raw = e.target.value.trim()
                                      let nextBody = null
                                      if (raw) {
                                        try { nextBody = JSON.parse(raw) } catch { nextBody = raw }
                                      }
                                      updateItem(item.id, {
                                        apiSpec: { ...(item.apiSpec || {}), body: nextBody },
                                      })
                                    }}
                                    placeholder='{"note": "test"}'
                                    className="w-full px-2 py-1.5 text-[11px] font-mono rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-semibold text-gray-500">Assertions JSON (path / op / value)</label>
                                  <textarea
                                    rows={3}
                                    defaultValue={
                                      Array.isArray(item.apiSpec?.assertions) && item.apiSpec.assertions.length > 0
                                        ? JSON.stringify(item.apiSpec.assertions, null, 2)
                                        : ''
                                    }
                                    onBlur={(e) => {
                                      const raw = e.target.value.trim()
                                      if (!raw) {
                                        updateItem(item.id, { apiSpec: { ...(item.apiSpec || {}), assertions: [] } })
                                        return
                                      }
                                      try {
                                        const parsed = JSON.parse(raw)
                                        if (Array.isArray(parsed)) {
                                          updateItem(item.id, { apiSpec: { ...(item.apiSpec || {}), assertions: parsed } })
                                        }
                                      } catch {}
                                    }}
                                    placeholder='[{"path":"data.id","op":"exists"}]'
                                    className="w-full px-2 py-1.5 text-[11px] font-mono rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                                  />
                                </div>
                              </div>

                              {/* Actual API Response & Assertion Results */}
                              {item.apiResult && (
                                <div className="p-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 space-y-2 text-[11px]">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 font-mono">
                                      <span className="font-bold">{item.apiResult.method}</span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-bold ${
                                          item.apiResult.status >= 200 && item.apiResult.status < 300
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                        }`}
                                      >
                                        HTTP {item.apiResult.status || 'ERR'}
                                      </span>
                                      <span className="text-gray-500">{item.apiResult.durationMs}ms</span>
                                      {item.apiResult.authSource && (
                                        <span className="text-[10px] text-blue-600 dark:text-blue-400">
                                          Auth: {item.apiResult.authSource}
                                        </span>
                                      )}
                                    </div>
                                    {item.apiResult.curlCommand && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await navigator.clipboard.writeText(item.apiResult.curlCommand).catch(() => {})
                                          setCopiedCurlId(item.id)
                                          setTimeout(() => setCopiedCurlId(null), 2000)
                                        }}
                                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                                      >
                                        {copiedCurlId === item.id ? <Check size={11} /> : <Copy size={11} />}
                                        {copiedCurlId === item.id ? 'Đã copy cURL' : 'Copy cURL'}
                                      </button>
                                    )}
                                  </div>

                                  {item.apiResult.assertionResults?.length > 0 && (
                                    <ul className="space-y-0.5">
                                      {item.apiResult.assertionResults.map((ar, ai) => (
                                        <li
                                          key={ai}
                                          className={ar.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300 font-semibold'}
                                        >
                                          {ar.passed ? '✓' : '✗'} {ar.name} — Thực tế: <code>{ar.actual}</code>
                                        </li>
                                      ))}
                                    </ul>
                                  )}

                                  {item.apiResult.responseBody && (
                                    <details>
                                      <summary className="cursor-pointer font-semibold text-gray-600 dark:text-gray-300">
                                        Xem Response Body
                                      </summary>
                                      <pre className="mt-1 p-2 rounded bg-neutral-950 text-emerald-300 font-mono text-[10px] overflow-x-auto max-h-48">
                                        {item.apiResult.responseBody}
                                      </pre>
                                    </details>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Auto-captured Playwright Diagnostics (Network 2xx/4xx/5xx + Duplicates + Console + Executed Steps) */}
                          {item.diagnostics && (item.diagnostics.failedRequests?.length > 0 || item.diagnostics.consoleErrors?.length > 0 || item.diagnostics.executedSteps?.length > 0 || item.diagnostics.apiTraces?.length > 0 || item.diagnostics.duplicateApiWarnings?.length > 0) && (
                            <div className="pt-2 border-t border-gray-200 dark:border-neutral-800 space-y-2 text-[11px]">
                              {item.diagnostics.duplicateApiWarnings?.length > 0 && (
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800">
                                  <div className="font-bold text-amber-800 dark:text-amber-300 mb-1">
                                    Cảnh báo gọi trùng API ({item.diagnostics.duplicateApiWarnings.length}):
                                  </div>
                                  <ul className="space-y-0.5 font-mono text-[10px] text-amber-900 dark:text-amber-200">
                                    {item.diagnostics.duplicateApiWarnings.map((dw, di) => (
                                      <li key={di}>{dw}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {item.diagnostics.failedRequests?.length > 0 && (
                                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                                  <div className="font-bold text-rose-700 dark:text-rose-300 mb-1">
                                    API lỗi bắt được tự động ({item.diagnostics.failedRequests.length}):
                                  </div>
                                  <ul className="space-y-0.5 font-mono text-[10px] text-rose-800 dark:text-rose-200">
                                    {item.diagnostics.failedRequests.map((r, ri) => (
                                      <li key={ri} className="break-all">
                                        [{r.status}] {r.method} {r.url}{r.snippet ? ` → ${r.snippet}` : ''}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {item.diagnostics.apiTraces?.length > 0 && (
                                <details className="text-gray-600 dark:text-gray-400">
                                  <summary className="cursor-pointer font-semibold hover:text-gray-900 dark:hover:text-gray-200">
                                    Xem {item.diagnostics.apiTraces.length} API Requests (2xx/4xx/5xx) bắt được khi chạy UI
                                  </summary>
                                  <ul className="mt-1 space-y-1 font-mono text-[10px] max-h-44 overflow-y-auto">
                                    {item.diagnostics.apiTraces.map((tr, ti) => (
                                      <li key={ti} className="break-all">
                                        <span className={tr.status >= 400 ? 'text-rose-500 font-bold' : 'text-emerald-600 font-bold'}>
                                          [{tr.status}]
                                        </span>{' '}
                                        {tr.method} {tr.url}
                                        {tr.resSnippet ? ` → ${tr.resSnippet.slice(0, 120)}` : ''}
                                      </li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                              {item.diagnostics.consoleErrors?.length > 0 && (
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                                  <div className="font-bold text-amber-800 dark:text-amber-300 mb-1">
                                    Console / JS Errors ({item.diagnostics.consoleErrors.length}):
                                  </div>
                                  <ul className="space-y-0.5 font-mono text-[10px] text-amber-900 dark:text-amber-200">
                                    {item.diagnostics.consoleErrors.map((ce, ci) => (
                                      <li key={ci} className="break-all">{ce}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {item.diagnostics.executedSteps?.length > 0 && (
                                <details className="text-gray-600 dark:text-gray-400">
                                  <summary className="cursor-pointer font-semibold hover:text-gray-900 dark:hover:text-gray-200">
                                    Xem {item.diagnostics.executedSteps.length} bước Playwright AI đã thao tác
                                  </summary>
                                  <ol className="list-decimal pl-5 mt-1 space-y-0.5 font-mono text-[10px]">
                                    {item.diagnostics.executedSteps.map((s, si) => (
                                      <li key={si}>
                                        [{s.action}{s.ref ? ` ${s.ref}` : ''}] {s.reason} → {s.outcome}
                                      </li>
                                    ))}
                                  </ol>
                                </details>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Next Step Action Bar */}
      <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-gray-600 dark:text-gray-300">
          {stats.fail > 0 ? (
            <span>
              Phát hiện <strong className="text-rose-600">{stats.fail} mục FAIL</strong>. Bạn nên soạn & duyệt log <strong>Bug Sub-task</strong> trước để tự động gắn mã Bug vào Comment kết quả nghiệm thu.
            </span>
          ) : (
            <span>
              Đã kiểm tra <strong>{stats.executed}/{stats.total}</strong> mục ({stats.pass} Pass). Sẵn sàng sang bước duyệt Comment kết quả lên Jira Task.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stats.fail > 0 && (
            <button
              type="button"
              onClick={onProceedToBugApproval}
              disabled={isGeneratingBugs}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-xs"
            >
              {isGeneratingBugs ? <Sparkles size={14} className="animate-pulse" /> : <Bug size={14} />}
              {isGeneratingBugs ? 'AI đang soạn Draft Bug...' : `Sang Cổng duyệt #1: Log Bug (${stats.fail} Fail)`}
            </button>
          )}
          <button
            type="button"
            onClick={onProceedToCommentApproval}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-xs"
          >
            <MessageSquareText size={14} />
            Sang Cổng duyệt #2: Comment Task
          </button>
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
        >
          <div className="relative max-w-5xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-gray-900 flex items-center justify-center shadow-lg"
            >
              <X size={16} />
            </button>
            <img
              src={lightboxImg.dataUrl}
              alt={lightboxImg.filename}
              className="max-w-full max-h-[85vh] rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  )
}
