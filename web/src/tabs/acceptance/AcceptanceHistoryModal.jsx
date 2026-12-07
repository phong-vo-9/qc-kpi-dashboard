import { X, History, Trash2, CheckCircle2, Bug, MessageSquare } from 'lucide-react'
import { ACCEPTANCE_ENVIRONMENTS, formatDateTimeVN } from './acceptance-utils.js'

export function AcceptanceHistoryModal({
  open,
  onClose,
  sessions = [],
  activeSessionId = null,
  onSelectSession,
  onDeleteSession,
}) {
  if (!open) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-gray-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={18} className="text-blue-600" />
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
              Lịch sử phiên Nghiệm thu ({sessions.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-800"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {sessions.length === 0 ? (
            <div className="text-center py-10 text-xs text-gray-400">
              Chưa có phiên nghiệm thu nào được lưu.
            </div>
          ) : (
            sessions.map((s) => {
              const envMeta = ACCEPTANCE_ENVIRONMENTS.find((e) => e.id === s.environment) || ACCEPTANCE_ENVIRONMENTS[0]
              const st = s.summaryStats || {}
              const isCurrent = s.id === activeSessionId
              return (
                <div
                  key={s.id}
                  onClick={() => {
                    onSelectSession(s.id)
                    onClose()
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/25'
                      : 'border-gray-200 dark:border-neutral-800 hover:border-blue-300 dark:hover:border-blue-700 bg-gray-50/50 dark:bg-neutral-950/50'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                        {s.issueKey}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold">
                        Vòng {s.roundNumber || 1}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-semibold ${envMeta.badgeClass}`}>
                        {s.environment}
                      </span>
                      {s.status === 'completed' && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold">
                          <CheckCircle2 size={10} />
                          Đã comment
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate">
                      {s.summary || '(Không có tiêu đề)'}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                      <span>
                        Checklist: <strong className="text-emerald-600">{st.pass || 0}P</strong> /{' '}
                        <strong className="text-rose-600">{st.fail || 0}F</strong> / {st.total || 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Bug size={11} className="text-rose-500" />
                        {s.bugCounts?.logged || 0} bug đã log
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare size={11} className="text-blue-500" />
                        {s.postedCommentCount || 0} comment
                      </span>
                      <span>Cập nhật: {formatDateTimeVN(s.updatedAt)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (confirm(`Xóa lịch sử nghiệm thu ${s.issueKey} (Vòng ${s.roundNumber})?`)) {
                        onDeleteSession(s.id)
                      }
                    }}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0"
                    title="Xóa phiên này"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
