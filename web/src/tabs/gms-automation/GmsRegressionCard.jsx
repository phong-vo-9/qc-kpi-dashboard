import {
  ExternalLink,
  RotateCw,
  Play,
  ChevronRight,
  ChevronDown,
  Lock,
  Unlock,
  Loader2,
  FileCode2,
  FolderKanban,
  CheckCircle2,
  XCircle,
  Clock,
  GitCommitHorizontal,
} from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'
import GmsCycleDetail from './GmsCycleDetail.jsx'

function getRegressionStatusMeta(cycle) {
  if (cycle.blockedReason) {
    return {
      accentClass: 'bg-amber-400',
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
      icon: Lock,
      label: 'Tạm khóa',
    }
  }
  if (cycle.failCount > 0) {
    return {
      accentClass: 'bg-red-500',
      badgeClass:
        'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60',
      icon: XCircle,
      label: `${cycle.failCount} Fail`,
    }
  }
  if (cycle.totalCases > 0 && cycle.passCount >= cycle.totalCases) {
    return {
      accentClass: 'bg-emerald-500',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
      icon: CheckCircle2,
      label: '100% Pass',
    }
  }
  if (cycle.passCount > 0) {
    return {
      accentClass: 'bg-sky-500',
      badgeClass:
        'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
      icon: Clock,
      label: `${cycle.passCount}/${cycle.totalCases} Pass`,
    }
  }
  return {
    accentClass: 'bg-gray-300 dark:bg-neutral-700',
    badgeClass:
      'bg-gray-100 text-gray-600 border-gray-200/80 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700',
    icon: Clock,
    label: 'Chưa chạy',
  }
}

export default function GmsRegressionCard({
  cycle,
  showModuleBadge = false,
  isExpanded = false,
  isSyncing = false,
  isLocking = false,
  enqueuingKey = null,
  onToggleExpand,
  onSyncCycle,
  onToggleLock,
  onEnqueueCycle,
  onEnqueueCase,
  onOpenVideo,
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl,
}) {
  const isEnqueuing = enqueuingKey === `${cycle.cycleKey}:ALL`
  const hasActiveQueue = Boolean(cycle.activeQueueItem)
  const isBlocked = Boolean(cycle.isLocked || cycle.blockedReason)

  const passPct = cycle.totalCases > 0 ? (cycle.passCount / cycle.totalCases) * 100 : 0
  const failPct = cycle.totalCases > 0 ? (cycle.failCount / cycle.totalCases) * 100 : 0

  const statusMeta = getRegressionStatusMeta(cycle)
  const StatusIcon = statusMeta.icon
  const title = cycle.displayName || cycle.name

  return (
    <div
      id={`gms-cycle-${cycle.cycleKey}`}
      className={`group relative rounded-xl border transition-all overflow-hidden bg-white dark:bg-neutral-900 ${
        isBlocked
          ? 'border-amber-200/80 dark:border-amber-900/50 bg-amber-50/15 dark:bg-neutral-900/75 opacity-85 hover:opacity-100'
          : isExpanded
          ? 'border-emerald-300/90 dark:border-emerald-800/80 shadow-sm'
          : 'border-gray-200/90 dark:border-neutral-800 hover:border-gray-300 dark:hover:border-neutral-700 hover:shadow-2xs'
      }`}
    >
      {/* Left status accent bar */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${statusMeta.accentClass}`} />

      <div className="pl-4 pr-4 py-3.5 sm:pl-5 sm:pr-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
          {/* Left: Expand toggle + Cycle Key + Display Name + Badges */}
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onToggleExpand?.(cycle.cycleKey)}
              title={isExpanded ? 'Thu gọn danh sách TC' : 'Xem chi tiết các TC trong suite'}
              className="mt-0.5 w-6 h-6 rounded-md flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown size={15} strokeWidth={2.3} />
              ) : (
                <ChevronRight size={15} strokeWidth={2.3} />
              )}
            </button>

            <div className="min-w-0 flex-1 space-y-1.5">
              {/* Line 1: Cycle badge + Vietnamese Title + Status pill */}
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={cycle.jiraCycleUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={`Mở ${cycle.cycleKey} trên Jira Test Player`}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-2xs shrink-0 transition-colors"
                >
                  <span>{cycle.cycleKey}</span>
                  <ExternalLink size={10} />
                </a>

                <button
                  type="button"
                  onClick={() => onToggleExpand?.(cycle.cycleKey)}
                  className="text-left font-bold text-sm sm:text-[15px] text-gray-900 dark:text-gray-100 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  {title}
                </button>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.badgeClass}`}
                >
                  <StatusIcon size={11} />
                  <span>{statusMeta.label}</span>
                </span>

                {isBlocked && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500 border border-gray-200/80 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700">
                    Không tính vào báo cáo
                  </span>
                )}
              </div>

              {/* Line 2: Context tags (Module, Spec file, Technical suite name) */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {showModuleBadge && cycle.moduleLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60">
                    <FolderKanban size={11} />
                    <span>{cycle.moduleLabel}</span>
                  </span>
                )}

                {cycle.specFile && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-gray-600 dark:text-gray-400 bg-gray-100/80 dark:bg-neutral-800/90 border border-gray-200/60 dark:border-neutral-700/70">
                    <FileCode2 size={11} className="text-gray-400" />
                    <span>{cycle.specFile}</span>
                  </span>
                )}

                <span className="px-2 py-0.5 rounded-md font-medium text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-neutral-800/60 border border-gray-200/60 dark:border-neutral-700/60 tabular-nums">
                  {cycle.totalCases} TC
                </span>
              </div>
            </div>
          </div>

          {/* Right: Metrics + Sync + Enqueue CI */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 shrink-0 pl-8 lg:pl-0">
            <div className="text-right tabular-nums mr-0.5">
              <div className="text-xs sm:text-[13px] font-semibold text-gray-800 dark:text-gray-200">
                <span className="text-emerald-600 dark:text-emerald-400">{cycle.passCount}</span>
                <span className="text-gray-400 dark:text-gray-500">/{cycle.totalCases}</span>{' '}
                <span className="font-normal text-gray-500 dark:text-gray-400">Pass</span>
                {cycle.failCount > 0 && (
                  <span className="text-red-600 dark:text-red-400"> · {cycle.failCount} Fail</span>
                )}
              </div>
            </div>

            {onToggleLock && (
              <button
                type="button"
                disabled={isLocking || hasActiveQueue}
                onClick={() => onToggleLock(cycle)}
                title={
                  isBlocked
                    ? `Mở khóa ${title} để chạy CI và tính lại vào báo cáo`
                    : `Tạm khóa ${title} (sẽ không chạy CI và không tính vào báo cáo)`
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all disabled:opacity-50 cursor-pointer ${
                  isBlocked
                    ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                    : 'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-900/40'
                }`}
              >
                {isLocking ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : isBlocked ? (
                  <Unlock size={13} />
                ) : (
                  <Lock size={13} />
                )}
                <span>{isBlocked ? 'Mở khóa' : 'Tạm khóa'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => onSyncCycle?.(cycle.cycleKey)}
              title={`Đồng bộ lại kết quả ${cycle.cycleKey} từ Jira`}
              className="p-1.5 rounded-lg border border-gray-200/80 dark:border-neutral-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-all disabled:opacity-50 cursor-pointer"
            >
              <RotateCw
                size={14}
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
                  ? 'Suite này đang có lượt chạy trong hàng chờ'
                  : `Thêm ${cycle.cycleKey} vào hàng chờ chạy CI/CD`
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isBlocked
                  ? 'bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400 border border-gray-200/80 dark:border-neutral-700 cursor-not-allowed'
                  : hasActiveQueue
                  ? 'bg-emerald-600/50 text-white cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs active:scale-[0.99]'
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
                  : 'Chạy Suite CI'}
              </span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div
          onClick={() => onToggleExpand?.(cycle.cycleKey)}
          title="Bấm để xem/ẩn chi tiết các Test Cases"
          className="mt-3 ml-8 h-2 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden flex cursor-pointer"
        >
          {passPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${passPct}%` }}
              title={`Pass: ${cycle.passCount}/${cycle.totalCases}`}
            />
          )}
          {failPct > 0 && (
            <div
              className="h-full bg-red-500 transition-all duration-500"
              style={{ width: `${failPct}%` }}
              title={`Fail: ${cycle.failCount}/${cycle.totalCases}`}
            />
          )}
        </div>

        {/* Footer metadata */}
        <div className="mt-2 ml-8 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
          <span>
            Đồng bộ · {cycle.savedAt ? formatGmsDateTime(cycle.savedAt) : 'Chưa đồng bộ'}
          </span>

          {cycle.pipelineId && (
            <a
              href={cycle.pipelineUrl}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
            >
              Pipeline #{cycle.pipelineId}
            </a>
          )}

          {cycle.gitSha && (
            <a
              href={cycle.gitCommitUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:underline font-mono"
            >
              <GitCommitHorizontal size={12} />
              <span>{cycle.gitSha.slice(0, 8)}</span>
            </a>
          )}

          {cycle.latestRunAt && (
            <span>
              Chạy gần nhất · {formatGmsDateTime(cycle.latestRunAt)}
              {cycle.latestRunTcCount > 0 ? ` (${cycle.latestRunTcCount} TC)` : ''}
            </span>
          )}

          {cycle.statusNote && (
            <span
              className={
                cycle.statusNote === 'Cần kiểm tra' || cycle.statusNote === 'Lượt chạy lỗi'
                  ? 'text-red-600 dark:text-red-400 font-semibold'
                  : isBlocked
                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                  : 'text-gray-600 dark:text-gray-300 font-medium'
              }
            >
              {cycle.statusNote}
            </span>
          )}
        </div>
      </div>

      {/* Expanded Test Cases Details */}
      {isExpanded && (
        <div className="border-t border-gray-200/80 dark:border-neutral-800 bg-gray-50/70 dark:bg-neutral-950/50 px-4 py-3 sm:px-5">
          <GmsCycleDetail
            cycle={cycle}
            embedded
            jiraUrl={jiraUrl}
            repoWebUrl={repoWebUrl}
            enqueuingKey={enqueuingKey}
            onEnqueueCase={onEnqueueCase}
            onOpenVideo={onOpenVideo}
          />
        </div>
      )}
    </div>
  )
}
