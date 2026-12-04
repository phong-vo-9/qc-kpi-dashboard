import { useState } from 'react'
import { Loader2, Play, RotateCw, AlertTriangle, ChevronDown, ChevronUp, Clock } from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'

export default function GmsQueueBanner({
  activeQueue = [],
  repoWebUrl = 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright',
  busyRunId = null,
  onRecheck,
  onFinishError,
  onPlayJob,
  onScrollToCycle,
}) {
  const [showAllQueued, setShowAllQueued] = useState(false)

  if (!Array.isArray(activeQueue) || activeQueue.length === 0) {
    return null
  }

  const shouldCollapse = activeQueue.length > 3
  const priorityItems = activeQueue.filter(
    (item) => item.status === 'running' || item.status === 'needs_check'
  )
  const queuedItems = activeQueue.filter(
    (item) => item.status !== 'running' && item.status !== 'needs_check'
  )

  let visibleItems = activeQueue
  let hiddenQueuedItems = []

  if (shouldCollapse && !showAllQueued) {
    const extraQueuedSlots = Math.max(1, 2 - priorityItems.length)
    const visibleQueued = queuedItems.slice(0, extraQueuedSlots)
    hiddenQueuedItems = queuedItems.slice(extraQueuedSlots)
    visibleItems = [...priorityItems, ...visibleQueued]
  }

  return (
    <div className="space-y-3">
      {visibleItems.map((item) => {
        const isNeedsCheck = item.status === 'needs_check'
        const isRunning = item.status === 'running'
        const isBusy = busyRunId === item.runId
        const pipelineUrl = item.pipelineId
          ? `${repoWebUrl}/-/pipelines/${item.pipelineId}`
          : null

        const statusLabel = isNeedsCheck
          ? 'Cần kiểm tra'
          : isRunning
          ? 'Đang chạy'
          : 'Trong hàng chờ'

        const messageText =
          item.warningMsg ||
          (isNeedsCheck
            ? 'Chưa xác nhận lệnh bắt đầu job; hàng chờ giữ nguyên, không tự gửi lại.'
            : isRunning
            ? `Đang thực thi job ${
                String(item.cycleKey || '').startsWith('GMS-') ? 'test:gms-task-cycle' : 'test:gms-cycle'
              } trên GitLab CI/CD (${item.cycleKey}${
                item.caseKey && item.caseKey !== 'ALL' ? ' · ' + item.caseKey : ''
              })...`
            : `Đang xếp hàng chờ tới lượt chạy (${item.cycleKey})...`)

        return (
          <div
            key={item.runId}
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-all"
          >
            {/* Left column: TC count + timestamp, warning text, links */}
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                <span>
                  {item.tcCount || 1} TC · {formatGmsDateTime(item.createdAt)}
                </span>
                <span className="text-gray-300 dark:text-neutral-700">•</span>
                <span className="font-medium text-gray-700 dark:text-gray-300">
                  {item.cycleKey} — {item.suiteName}
                  {item.caseKey && item.caseKey !== 'ALL' ? ` (${item.caseKey})` : ''}
                </span>
              </div>

              <div
                className={`text-xs sm:text-[13px] font-medium flex items-center gap-1.5 ${
                  isNeedsCheck
                    ? 'text-red-600 dark:text-red-400'
                    : isRunning
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {isRunning && <Loader2 size={14} className="animate-spin shrink-0" />}
                {isNeedsCheck && <AlertTriangle size={14} className="shrink-0" />}
                <span>{messageText}</span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-[13px] pt-0.5">
                {pipelineUrl ? (
                  <a
                    href={pipelineUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                  >
                    Pipeline #{item.pipelineId}
                  </a>
                ) : (
                  <span className="text-gray-400 dark:text-gray-500">Chưa có Pipeline ID</span>
                )}

                <button
                  type="button"
                  onClick={() => onScrollToCycle?.(item.cycleKey)}
                  className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                >
                  Xem kết quả cycle
                </button>
              </div>
            </div>

            {/* Right column: Status label + Action buttons */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <span className="text-xs sm:text-[13px] font-medium text-gray-700 dark:text-gray-200 mr-1">
                {statusLabel}
              </span>

              {isNeedsCheck && item.jobId && onPlayJob && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onPlayJob(item)}
                  title="Gửi lệnh bắt đầu (play) job manual trên GitLab"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs sm:text-[13px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Play size={13} />
                  <span>Bắt đầu job</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRecheck?.(item)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-800 dark:text-gray-100 text-xs sm:text-[13px] font-semibold hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? <Loader2 size={13} className="animate-spin" /> : <RotateCw size={13} />}
                <span>Kiểm tra lại đồng bộ</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onFinishError?.(item)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-red-600 dark:text-red-400 text-xs sm:text-[13px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition-all disabled:opacity-50 cursor-pointer"
              >
                <span>Kết thúc lượt lỗi</span>
              </button>
            </div>
          </div>
        )
      })}

      {/* Collapsible summary bar when many queued items exist */}
      {shouldCollapse && (hiddenQueuedItems.length > 0 || showAllQueued) && (
        <div className="bg-amber-50/70 dark:bg-amber-950/25 rounded-xl border border-amber-200/80 dark:border-amber-800/60 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-amber-900 dark:text-amber-200 min-w-0">
            <Clock size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
            {showAllQueued ? (
              <span className="font-semibold">
                Đang hiển thị toàn bộ {activeQueue.length} lượt chạy trong hàng chờ
              </span>
            ) : (
              <>
                <span className="font-semibold tabular-nums">
                  Còn {hiddenQueuedItems.length} task khác đang chờ trong hàng chờ:
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {hiddenQueuedItems.slice(0, 5).map((q) => (
                    <button
                      key={q.runId}
                      type="button"
                      onClick={() => onScrollToCycle?.(q.cycleKey)}
                      className="px-1.5 py-0.5 rounded bg-white/90 dark:bg-neutral-900/80 border border-amber-200/80 dark:border-amber-800/70 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                    >
                      {q.cycleKey}
                    </button>
                  ))}
                  {hiddenQueuedItems.length > 5 && (
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      +{hiddenQueuedItems.length - 5} nữa
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAllQueued((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-white dark:bg-neutral-900 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
          >
            {showAllQueued ? (
              <>
                <ChevronUp size={13} />
                <span>Thu gọn hàng chờ</span>
              </>
            ) : (
              <>
                <ChevronDown size={13} />
                <span>Xem tất cả ({activeQueue.length})</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}

