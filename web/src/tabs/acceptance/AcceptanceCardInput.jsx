import { useEffect, useMemo, useState } from 'react'
import {
  Link2,
  Sparkles,
  Send,
  Loader2,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  FileText,
  Layers,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react'
import { ACCEPTANCE_ENVIRONMENTS } from './acceptance-utils.js'

export function AcceptanceCardInput({
  tasks = [],
  environment,
  onEnvironmentChange,
  onCreateSession,
  isCreating = false,
  onSendToAntigravity,
  isSendingToAntigravity = false,
  antigravityStatus = null,
  activeSession = null,
  resetTick = 0,
}) {
  const [cardInput, setCardInput] = useState('')
  const [customNotes, setCustomNotes] = useState('')
  const [showQuickPick, setShowQuickPick] = useState(false)
  const [quickFilter, setQuickFilter] = useState('')
  const [showAdvancedNotes, setShowAdvancedNotes] = useState(false)

  useEffect(() => {
    if (resetTick > 0) {
      setCardInput('')
      setCustomNotes('')
      setShowQuickPick(false)
      setQuickFilter('')
    }
  }, [resetTick])

  // Candidate tasks from cached Sprint tasks (prioritize Ready to Test / Testing / In Progress)
  const quickPickTasks = useMemo(() => {
    const priorityOrder = { 'Ready to Test': 1, Testing: 2, 'In Progress': 3, Todo: 4, Done: 5 }
    const q = quickFilter.trim().toLowerCase()
    return (tasks || [])
      .filter((t) => (t.type || 'Task').toLowerCase() !== 'bug')
      .filter((t) => {
        if (!q) return true
        return (
          String(t.key || '').toLowerCase().includes(q) ||
          String(t.summary || '').toLowerCase().includes(q) ||
          String(t.sprint || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => (priorityOrder[a.status] || 9) - (priorityOrder[b.status] || 9))
      .slice(0, 24)
  }, [tasks, quickFilter])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!cardInput.trim() || isCreating) return
    onCreateSession({
      cardInput: cardInput.trim(),
      environment,
      customNotes: customNotes.trim(),
    })
  }

  const card = activeSession?.jiraSnapshot || null

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Card link / key input */}
          <div className="flex-1 space-y-1.5">
            <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Link2 size={14} className="text-blue-500" />
                Link Card Jira hoặc Mã Task
              </span>
              {tasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowQuickPick((v) => !v)}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium inline-flex items-center gap-1"
                >
                  Chọn nhanh từ Sprint ({quickPickTasks.length})
                  {showQuickPick ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              )}
            </label>
            <input
              type="text"
              value={cardInput}
              onChange={(e) => setCardInput(e.target.value)}
              placeholder="Dán link https://jira.vexere.net/browse/GOP-4654 hoặc nhập GOP-4654..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gray-300 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
            />
          </div>

          {/* Environment selector */}
          <div className="lg:w-72 space-y-1.5">
            <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 block">
              Môi trường nghiệm thu
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {ACCEPTANCE_ENVIRONMENTS.map((env) => {
                const active = environment === env.id
                return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => onEnvironmentChange(env.id)}
                    title={env.desc}
                    className={`px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                      active
                        ? env.activeClass
                        : 'bg-gray-50 dark:bg-neutral-950 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-neutral-800 hover:bg-gray-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {env.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Submit CTAs */}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => {
                const targetCard = cardInput.trim() || activeSession?.issueKey || ''
                if (!targetCard || isSendingToAntigravity || !onSendToAntigravity) return
                onSendToAntigravity({
                  cardInput: targetCard,
                  environment,
                  customNotes: customNotes.trim(),
                  summary: !cardInput.trim() && activeSession?.summary ? activeSession.summary : '',
                })
              }}
              disabled={(!cardInput.trim() && !activeSession?.issueKey) || isSendingToAntigravity}
              title={
                antigravityStatus?.conversationServiceReady
                  ? 'Tạo trực tiếp cuộc hội thoại mới trong Antigravity để nghiệm thu bằng skill acceptance-test (không tốn API key ngoài)'
                  : 'Gửi sang Antigravity để nghiệm thu bằng skill acceptance-test (tự fallback sang agy CLI nếu cần)'
              }
              className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-all"
            >
              {isSendingToAntigravity ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Đang gửi Antigravity...
                </>
              ) : (
                <>
                  <Send size={15} />
                  Gửi sang Antigravity
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={!cardInput.trim() || isCreating}
              className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-all"
            >
              {isCreating ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Đang đọc Jira...
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  Xuất mục Nghiệm thu
                </>
              )}
            </button>
          </div>
        </div>

        {/* Production safety banner */}
        {environment === 'Production' && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <span className="font-bold">Đang chọn môi trường Production:</span> Hãy cẩn trọng khi kiểm thử các thao tác tạo/sửa/hủy đơn để tránh ảnh hưởng dữ liệu thật. Ưu tiên dùng dữ liệu test nội bộ hoặc kiểm tra hiển thị.
            </div>
          </div>
        )}

        {/* Quick pick dropdown from cached tasks */}
        {showQuickPick && (
          <div className="border border-gray-200 dark:border-neutral-800 rounded-xl p-3 bg-gray-50/80 dark:bg-neutral-950/80 space-y-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value)}
                placeholder="Tìm theo mã GOP-..., tiêu đề hoặc sprint..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {quickPickTasks.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setCardInput(t.key)
                    setShowQuickPick(false)
                  }}
                  className="text-left p-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{t.key}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300">
                      {t.status}
                    </span>
                  </div>
                  <div className="text-xs text-gray-700 dark:text-gray-300 line-clamp-2 mt-1">
                    {t.summary}
                  </div>
                </button>
              ))}
              {quickPickTasks.length === 0 && (
                <div className="col-span-full text-center text-xs text-gray-400 py-4">
                  Không tìm thấy task phù hợp.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Optional QC custom notes */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvancedNotes((v) => !v)}
            className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 inline-flex items-center gap-1"
          >
            {showAdvancedNotes ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            Bổ sung ghi chú / nghiệp vụ chốt ngoài Slack cho AI (tùy chọn)
          </button>
          {showAdvancedNotes && (
            <textarea
              rows={3}
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="VD: PO vừa chốt trên Slack chỉ áp dụng cho nhà xe bật cấu hình X, cần test thêm case đơn thanh toán 1 phần..."
              className="mt-2 w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          )}
        </div>
      </form>

      {/* Active Jira Card Context Banner */}
      {card?.key && (
        <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={card.jiraUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {card.key}
                  <ExternalLink size={13} />
                </a>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                  Vòng {activeSession.roundNumber || 1}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-700 dark:bg-neutral-800 dark:text-gray-300">
                  {card.status || 'Open'}
                </span>
                {card.sprint && (
                  <span className="px-2 py-0.5 text-[11px] rounded-full bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-slate-300">
                    {card.sprint}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {card.summary}
              </h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                <span>Dev: <strong className="text-gray-700 dark:text-gray-200">{card.assignee || '—'}</strong></span>
                <span>QC: <strong className="text-gray-700 dark:text-gray-200">{card.assignedQC || '—'}</strong></span>
                {card.components?.length > 0 && (
                  <span>Component: <strong className="text-gray-700 dark:text-gray-200">{card.components.join(', ')}</strong></span>
                )}
              </div>
            </div>

            {/* Extracted Jira Context Badges */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300">
                <MessageSquare size={13} className="text-blue-500" />
                {card.recentComments?.length || 0} comments
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300">
                <CheckCircle2 size={13} className="text-emerald-500" />
                {card.zephyrCases?.length || 0} Zephyr TC
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300">
                <Layers size={13} className="text-purple-500" />
                {card.subtasks?.length || 0} Sub-task
              </span>
              {card.matchedCiCycles?.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-medium">
                  <FileText size={13} />
                  Có sẵn CI: {card.matchedCiCycles.map((c) => c.cycleKey).join(', ')}
                </span>
              )}
            </div>
          </div>

          {/* Out of scope & clarification notes */}
          {((card.outOfScope && card.outOfScope.length > 0) ||
            (card.clarificationNotes && card.clarificationNotes.length > 0)) && (
            <div className="grid md:grid-cols-2 gap-3 pt-2 border-t border-gray-100 dark:border-neutral-800">
              {card.outOfScope?.length > 0 && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 text-xs">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ngoài phạm vi nghiệm thu (Out of Scope)
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                    {card.outOfScope.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
              )}
              {card.clarificationNotes?.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 text-xs">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
                    Điểm cần lưu ý / Clear thêm với PO-Dev
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-700 dark:text-amber-200">
                    {card.clarificationNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
