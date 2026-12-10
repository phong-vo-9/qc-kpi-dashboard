import { RefreshCw, ExternalLink, Info, CheckCircle2, AlertCircle, ClipboardCheck } from 'lucide-react'
import { buildGmsOpenBugsJql, buildJiraSearchUrl, formatSyncTime, REVIEWED_OPEN_LABEL } from './bug-backlog-utils.js'

export default function BugBacklogHeader({
  lastRefresh,
  syncState,
  syncError,
  onSync,
  totalOpen,
  reviewedOpenCount = 0,
}) {
  const jiraListUrl = buildJiraSearchUrl(buildGmsOpenBugsJql())
  const formattedTime = formatSyncTime(lastRefresh)
  const reviewedPct = totalOpen > 0 ? Math.round((reviewedOpenCount / totalOpen) * 100) : 0

  return (
    <div className="space-y-4">
      {/* Top title & action bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            Project Quality
          </div>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-50">
            GMS Bug Backlog
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Tổng quan bug đang mở của GMS, phân bổ theo Severity &amp; Epic và lên kế hoạch Sprint.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {formattedTime && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-gray-500 dark:text-gray-400">
              {syncState === 'success' ? (
                <CheckCircle2 size={13} className="text-emerald-500" />
              ) : syncState === 'error' ? (
                <AlertCircle size={13} className="text-red-500" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
              <span>Đồng bộ: <strong className="font-medium text-gray-700 dark:text-gray-200">{formattedTime}</strong></span>
            </span>
          )}

          <button
            type="button"
            onClick={onSync}
            disabled={syncState === 'loading'}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw size={15} className={syncState === 'loading' ? 'animate-spin' : ''} />
            <span>{syncState === 'loading' ? 'Đang đồng bộ...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      {syncError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle size={15} className="shrink-0" />
          <span>Lỗi đồng bộ Bug Backlog: {syncError}</span>
        </div>
      )}

      {/* Info Banner: Nguồn bug tổng GMS */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200/70 bg-blue-50/70 px-4 py-3 dark:border-blue-500/20 dark:bg-blue-500/10">
        <div className="flex items-start gap-3 min-w-0">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
            <Info size={16} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-50">
                Nguồn bug tổng: GMS
              </span>
              <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-blue-700 dark:bg-blue-500/25 dark:text-blue-300">
                GOP
              </span>
              <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-gray-700 border border-blue-100 dark:bg-neutral-900/70 dark:border-blue-500/20 dark:text-gray-200 tabular-nums">
                {totalOpen} bug đang mở
              </span>
              <span
                title={`Bug open có label ${REVIEWED_OPEN_LABEL}`}
                className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 border border-teal-200/80 dark:bg-teal-500/15 dark:border-teal-500/30 dark:text-teal-300 tabular-nums"
              >
                <ClipboardCheck size={12} />
                <span>Đã review còn lỗi: {reviewedOpenCount} ({reviewedPct}%)</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
              Toàn bộ bug đang mở của dự án GMS (loại trừ <strong className="font-medium text-gray-700 dark:text-gray-300">Done, Released, Not Reproducible, Won&apos;t Do</strong>). KPI backlog được đồng bộ trực tiếp từ Jira.
            </p>
          </div>
        </div>

        <a
          href={jiraListUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 shadow-2xs transition hover:bg-blue-50 hover:border-blue-300 dark:border-blue-500/30 dark:bg-neutral-900 dark:text-blue-400 dark:hover:bg-blue-500/15"
        >
          <span>Mở danh sách Jira</span>
          <ExternalLink size={13} />
        </a>
      </div>
    </div>
  )
}
