import {
  ExternalLink,
  RotateCw,
  Play,
  ChevronRight,
  ChevronDown,
  Search,
  Lock,
  Loader2,
} from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'
import GmsCycleDetail from './GmsCycleDetail.jsx'

export default function GmsCycleList({
  cycles = [],
  search = '',
  onSearchChange,
  statusFilter = 'all',
  onStatusFilterChange,
  expandedCycles = {},
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  syncingCycleKey = null,
  enqueuingKey = null,
  onSyncCycle,
  onEnqueueCycle,
  onEnqueueCase,
  onOpenVideo,
  jiraUrl,
  repoWebUrl,
}) {
  const allExpanded =
    cycles.length > 0 && cycles.every((c) => Boolean(expandedCycles[c.cycleKey]))

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-5 sm:p-6">
      {/* Header: "Kết quả theo cycle" + Search & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-5 border-b border-gray-100 dark:border-neutral-800/80">
        <div className="flex items-center gap-3">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
            Kết quả theo cycle
          </h2>
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300 tabular-nums">
            {cycles.length} cycle
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search input */}
          <div className="relative min-w-[210px] sm:min-w-[250px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Tìm SSD-C494, tên module, mã TC..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50/70 dark:bg-neutral-800/70 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          {/* Filter pills */}
          <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-neutral-800 border border-gray-200/60 dark:border-neutral-700/60 text-xs">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'fail', label: 'Có Fail' },
              { id: 'pass', label: '100% Pass' },
              { id: 'pending', label: 'Chưa chạy' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onStatusFilterChange?.(f.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs font-semibold'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Expand / Collapse all */}
          <button
            type="button"
            onClick={allExpanded ? onCollapseAll : onExpandAll}
            className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-all cursor-pointer"
          >
            {allExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
          </button>
        </div>
      </div>

      {/* Cycles list */}
      {cycles.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
          Không tìm thấy cycle nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-neutral-800/70">
          {cycles.map((cycle) => {
            const isExpanded = Boolean(expandedCycles[cycle.cycleKey])
            const isSyncing = syncingCycleKey === cycle.cycleKey
            const isEnqueuing = enqueuingKey === `${cycle.cycleKey}:ALL`
            const hasActiveQueue = Boolean(cycle.activeQueueItem)
            const isBlocked = Boolean(cycle.blockedReason)

            const passPct =
              cycle.totalCases > 0 ? (cycle.passCount / cycle.totalCases) * 100 : 0
            const failPct =
              cycle.totalCases > 0 ? (cycle.failCount / cycle.totalCases) * 100 : 0

            return (
              <div
                key={cycle.cycleKey}
                id={`gms-cycle-${cycle.cycleKey}`}
                className="py-5 first:pt-4 last:pb-1 transition-colors"
              >
                {/* Line 1: Title + link on left, Pass/Fail + Sync icon + Add to Queue button on right */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleExpand?.(cycle.cycleKey)}
                      className="text-left font-bold text-sm sm:text-[15px] text-gray-900 dark:text-gray-100 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors truncate cursor-pointer"
                    >
                      {cycle.cycleKey} — {cycle.name}
                    </button>
                    <a
                      href={cycle.jiraCycleUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={`Mở ${cycle.cycleKey} trên Jira Test Player`}
                      className="text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 shrink-0 transition-colors"
                    >
                      <ExternalLink size={14} strokeWidth={2} />
                    </a>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-3.5 shrink-0 self-end sm:self-auto">
                    <span className="text-xs sm:text-[13px] text-gray-500 dark:text-gray-400 tabular-nums">
                      {cycle.passCount}/{cycle.totalCases} Pass · {cycle.failCount} Fail
                    </span>

                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => onSyncCycle?.(cycle.cycleKey)}
                      title="Đồng bộ lại kết quả cycle này từ Jira"
                      className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCw
                        size={15}
                        strokeWidth={2}
                        className={isSyncing ? 'animate-spin text-emerald-600' : ''}
                      />
                    </button>

                    <button
                      type="button"
                      disabled={isBlocked || hasActiveQueue || isEnqueuing}
                      onClick={() => onEnqueueCycle?.(cycle.cycleKey)}
                      title={
                        isBlocked
                          ? cycle.blockedReason
                          : hasActiveQueue
                          ? 'Cycle này đang có lượt chạy trong hàng chờ'
                          : `Thêm ${cycle.cycleKey} vào hàng chờ chạy CI/CD`
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium transition-all cursor-pointer ${
                        isBlocked
                          ? 'bg-gray-200 dark:bg-neutral-800 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                          : hasActiveQueue
                          ? 'bg-emerald-600/50 text-white cursor-not-allowed'
                          : 'bg-[#74b886] hover:bg-[#5da671] dark:bg-emerald-600/85 dark:hover:bg-emerald-600 text-white shadow-2xs active:scale-[0.99]'
                      }`}
                    >
                      {isEnqueuing ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : isBlocked ? (
                        <Lock size={13} />
                      ) : (
                        <Play size={13} />
                      )}
                      <span>
                        {isBlocked
                          ? 'Tạm khóa'
                          : hasActiveQueue
                          ? 'Đang trong hàng chờ'
                          : 'Thêm vào hàng chờ'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Line 2: Expand chevron '>' + Full width green/red/gray progress bar */}
                <div className="flex items-center gap-2.5 my-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleExpand?.(cycle.cycleKey)}
                    title={isExpanded ? 'Thu gọn danh sách TC' : 'Xem chi tiết các TC trong cycle'}
                    className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 transition-transform shrink-0 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown size={15} strokeWidth={2.2} />
                    ) : (
                      <ChevronRight size={15} strokeWidth={2.2} />
                    )}
                  </button>

                  <div
                    onClick={() => onToggleExpand?.(cycle.cycleKey)}
                    className="flex-1 h-3.5 rounded-full bg-[#f1f3f5] dark:bg-neutral-800 overflow-hidden flex cursor-pointer"
                  >
                    {passPct > 0 && (
                      <div
                        className="h-full bg-[#1b8a3d] dark:bg-emerald-600 transition-all duration-500"
                        style={{ width: `${passPct}%` }}
                        title={`Pass: ${cycle.passCount}/${cycle.totalCases}`}
                      />
                    )}
                    {failPct > 0 && (
                      <div
                        className="h-full bg-[#d92121] dark:bg-red-600 transition-all duration-500"
                        style={{ width: `${failPct}%` }}
                        title={`Fail: ${cycle.failCount}/${cycle.totalCases}`}
                      />
                    )}
                  </div>
                </div>

                {/* Line 3: Metadata footer ("Bản đã lưu · ... Pipeline #... Git ... Lần gần nhất · ... · X TC ...") */}
                <div className="pl-7 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                  <span>
                    Bản đã lưu · {cycle.savedAt ? formatGmsDateTime(cycle.savedAt) : 'Chưa lưu'}
                  </span>

                  {cycle.pipelineId && (
                    <a
                      href={cycle.pipelineUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#2f855a] dark:text-emerald-400 hover:underline font-medium"
                    >
                      Pipeline #{cycle.pipelineId}
                    </a>
                  )}

                  {cycle.gitSha && (
                    <a
                      href={cycle.gitCommitUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-gray-500 dark:text-gray-400 hover:underline"
                    >
                      Git {cycle.gitSha.slice(0, 10)}
                    </a>
                  )}

                  {cycle.latestRunAt && (
                    <span>
                      Lần gần nhất · {formatGmsDateTime(cycle.latestRunAt)}
                      {cycle.latestRunTcCount > 0 ? ` · ${cycle.latestRunTcCount} TC` : ''}
                    </span>
                  )}

                  {cycle.statusNote && (
                    <span
                      className={
                        cycle.statusNote === 'Cần kiểm tra' || cycle.statusNote === 'Lượt chạy lỗi'
                          ? 'text-gray-600 dark:text-gray-300 font-medium'
                          : 'text-gray-500 dark:text-gray-400'
                      }
                    >
                      {cycle.statusNote}
                    </span>
                  )}
                </div>

                {/* Expanded Test Cases Details */}
                {isExpanded && (
                  <GmsCycleDetail
                    cycle={cycle}
                    jiraUrl={jiraUrl}
                    repoWebUrl={repoWebUrl}
                    enqueuingKey={enqueuingKey}
                    onEnqueueCase={onEnqueueCase}
                    onOpenVideo={onOpenVideo}
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

