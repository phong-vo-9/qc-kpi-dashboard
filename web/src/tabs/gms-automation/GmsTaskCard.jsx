import {
  ExternalLink,
  RotateCw,
  Play,
  ChevronRight,
  ChevronDown,
  Lock,
  Loader2,
  FolderGit2,
  FileCode2,
  Calendar,
  FolderKanban,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  GitCommitHorizontal,
  Check,
} from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'
import GmsCycleDetail from './GmsCycleDetail.jsx'

function formatShortSprint(sprintName = '') {
  if (!sprintName) return ''
  // "GMS 20/10/2026 - 02/11/2026" -> "20/10 - 02/11"
  const m = sprintName.match(/(\d{2}\/\d{2})\/\d{4}\s*-\s*(\d{2}\/\d{2})\/\d{4}/)
  if (m) return `Sprint ${m[1]}–${m[2]}`
  return sprintName
}

function getCardStatusMeta(cycle) {
  const blockedCount = Number(cycle.blockedCount) || 0
  if (cycle.failCount > 0) {
    return {
      accentClass: 'bg-red-500',
      badgeClass:
        'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60',
      icon: XCircle,
      label: `${cycle.failCount} Fail`,
    }
  }
  if (blockedCount > 0) {
    return {
      accentClass: 'bg-amber-500',
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
      icon: AlertTriangle,
      label: `${blockedCount} Blocked`,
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

export default function GmsTaskCard({
  cycle,
  showModuleBadge = true,
  showSprintBadge = true,
  isExpanded = false,
  isSyncing = false,
  enqueuingKey = null,
  enqueuingBatch = false,
  isSelected = false,
  isSelectable = true,
  selectDisabledReason = '',
  onToggleSelect,
  onToggleExpand,
  onSyncCycle,
  onEnqueueCycle,
  onEnqueueCase,
  onOpenVideo,
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl,
}) {
  const isEnqueuing = enqueuingKey === `${cycle.cycleKey}:ALL`
  const hasActiveQueue = Boolean(cycle.activeQueueItem)
  const isBlocked = Boolean(cycle.blockedReason)
  const isAwaitingCiPort = !cycle.ciReady
  const blockedCount = Number(cycle.blockedCount) || 0

  const passPct = cycle.totalCases > 0 ? (cycle.passCount / cycle.totalCases) * 100 : 0
  const failPct = cycle.totalCases > 0 ? (cycle.failCount / cycle.totalCases) * 100 : 0
  const blockedPct = cycle.totalCases > 0 ? (blockedCount / cycle.totalCases) * 100 : 0

  const statusMeta = getCardStatusMeta(cycle)
  const StatusIcon = statusMeta.icon

  const taskKeys =
    Array.isArray(cycle.taskKeys) && cycle.taskKeys.length > 0
      ? cycle.taskKeys
      : cycle.primaryTaskKey
      ? [cycle.primaryTaskKey]
      : []

  const jiraSummary = cycle.taskInfo?.summary || ''
  const showSubSummary =
    jiraSummary && jiraSummary.trim().toLowerCase() !== (cycle.name || '').trim().toLowerCase()

  const shortSpecFile = cycle.specFile ? cycle.specFile.split('/').pop() : ''
  const sprintName = cycle.taskInfo?.sprint || ''

  return (
    <div
      id={`gms-cycle-${cycle.cycleKey}`}
      className={`group relative rounded-xl border transition-all overflow-hidden ${
        isSelected
          ? 'border-emerald-400/90 dark:border-emerald-600/80 bg-emerald-50/35 dark:bg-emerald-950/20 shadow-xs'
          : isExpanded
          ? 'border-emerald-300/90 dark:border-emerald-800/80 bg-white dark:bg-neutral-900 shadow-sm'
          : 'border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-gray-300 dark:hover:border-neutral-700 hover:shadow-2xs'
      }`}
    >
      {/* Left status accent bar */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${statusMeta.accentClass}`} />

      <div className="pl-4 pr-4 py-3.5 sm:pl-5 sm:pr-5">
        {/* Main top row: Task identity on left, Metrics & Actions on right */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
          {/* Left: Select checkbox + Expand toggle + Task Key + Task Name + Context Badges */}
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {onToggleSelect && (
              <button
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                aria-label={`Chọn task ${cycle.primaryTaskKey || cycle.cycleKey}`}
                disabled={!isSelectable || enqueuingBatch}
                onClick={(e) => {
                  e.stopPropagation()
                  if (isSelectable && !enqueuingBatch) {
                    onToggleSelect(cycle.cycleKey)
                  }
                }}
                title={
                  !isSelectable
                    ? selectDisabledReason || 'Task này hiện không thể thêm vào hàng chờ'
                    : isSelected
                    ? 'Bỏ chọn task này'
                    : 'Chọn task này để thêm vào hàng chờ'
                }
                className={`mt-1 w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-all ${
                  !isSelectable || enqueuingBatch
                    ? 'border-gray-200 dark:border-neutral-700 bg-gray-100 dark:bg-neutral-800/80 text-gray-300 dark:text-neutral-600 cursor-not-allowed'
                    : isSelected
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700 cursor-pointer'
                    : 'border-gray-300 dark:border-neutral-600 bg-white dark:bg-neutral-900 hover:border-emerald-500 dark:hover:border-emerald-500 cursor-pointer'
                }`}
              >
                {isSelected && <Check size={12} strokeWidth={3} />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleExpand?.(cycle.cycleKey)}
              title={isExpanded ? 'Thu gọn danh sách TC' : 'Xem chi tiết các TC của task'}
              className="mt-0.5 w-6 h-6 rounded-md flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-400 dark:hover:text-gray-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown size={15} strokeWidth={2.3} />
              ) : (
                <ChevronRight size={15} strokeWidth={2.3} />
              )}
            </button>

            <div className="min-w-0 flex-1 space-y-1.5">
              {/* Line 1: Prominent Task Keys + Task Title */}
              <div className="flex flex-wrap items-center gap-2">
                {taskKeys.map((tk) => (
                  <a
                    key={tk}
                    href={`${jiraUrl}/browse/${tk}`}
                    target="_blank"
                    rel="noreferrer"
                    title={`Mở Jira Task ${tk}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold tracking-tight bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 shadow-2xs shrink-0 transition-colors"
                  >
                    <span>{tk}</span>
                    <ExternalLink size={10} />
                  </a>
                ))}

                <button
                  type="button"
                  onClick={() => onToggleExpand?.(cycle.cycleKey)}
                  className="text-left font-bold text-sm sm:text-[15px] text-gray-900 dark:text-gray-100 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  {cycle.name}
                </button>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.badgeClass}`}
                >
                  <StatusIcon size={11} />
                  <span>{statusMeta.label}</span>
                </span>
              </div>

              {/* Line 2: Jira Full Summary (if adds context) */}
              {showSubSummary && (
                <p
                  className="text-xs text-gray-500 dark:text-gray-400 truncate"
                  title={jiraSummary}
                >
                  Jira: {jiraSummary}
                </p>
              )}

              {/* Line 3: Context badges (Module, Sprint, Test Cycle, Product KB, Spec file) */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                {showModuleBadge && cycle.moduleLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60">
                    <FolderKanban size={11} />
                    <span>{cycle.moduleLabel}</span>
                  </span>
                )}

                {showSprintBadge && sprintName && (
                  <span
                    title={sprintName}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-gray-100 text-gray-600 border border-gray-200/70 dark:bg-neutral-800 dark:text-gray-300 dark:border-neutral-700"
                  >
                    <Calendar size={11} className="text-gray-400" />
                    <span>{formatShortSprint(sprintName)}</span>
                  </span>
                )}

                <a
                  href={cycle.jiraCycleUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={`Mở Test Cycle ${cycle.cycleKey} trên Jira Test Player`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-semibold bg-emerald-50/70 text-emerald-700 border border-emerald-200/70 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 transition-colors"
                >
                  <span>{cycle.cycleKey}</span>
                  <ExternalLink size={10} />
                </a>

                {shortSpecFile && (
                  <span
                    title={cycle.specFile}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-gray-600 dark:text-gray-400 bg-gray-100/80 dark:bg-neutral-800/90 border border-gray-200/60 dark:border-neutral-700/70 max-w-[260px] truncate"
                  >
                    <FileCode2 size={11} className="shrink-0 text-gray-400" />
                    <span className="truncate">{shortSpecFile}</span>
                  </span>
                )}

                {cycle.productKbUrl && (
                  <a
                    href={cycle.productKbUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Mở thư mục tài liệu trên GitLab product-kb"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium text-gray-600 hover:text-indigo-700 bg-gray-50 hover:bg-indigo-50 border border-gray-200/70 dark:text-gray-400 dark:bg-neutral-800/70 dark:border-neutral-700/70 dark:hover:text-indigo-300 transition-colors"
                  >
                    <FolderGit2 size={11} />
                    <span>Product KB</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Right: Compact pass/fail ratio + Sync + Run CI */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 shrink-0 pl-8 lg:pl-0">
            <div className="text-right tabular-nums mr-0.5">
              <div className="text-xs sm:text-[13px] font-semibold text-gray-800 dark:text-gray-200">
                <span className="text-emerald-600 dark:text-emerald-400">{cycle.passCount}</span>
                <span className="text-gray-400 dark:text-gray-500">/{cycle.totalCases}</span>{' '}
                <span className="font-normal text-gray-500 dark:text-gray-400">Pass</span>
                {cycle.failCount > 0 && (
                  <span className="text-red-600 dark:text-red-400"> · {cycle.failCount} Fail</span>
                )}
                {blockedCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400">
                    {' '}· {blockedCount} Blocked
                  </span>
                )}
              </div>
            </div>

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
              disabled={isBlocked || hasActiveQueue || isEnqueuing || enqueuingBatch}
              onClick={() => onEnqueueCycle?.(cycle.cycleKey)}
              title={
                isBlocked
                  ? cycle.blockedReason
                  : hasActiveQueue
                  ? 'Task cycle này đang có lượt chạy trong hàng chờ'
                  : `Chạy CI/CD cho ${cycle.primaryTaskKey || cycle.cycleKey} (${cycle.cycleKey})`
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
                {isAwaitingCiPort
                  ? 'Chờ port CI PROD'
                  : isBlocked
                  ? 'Tạm khóa'
                  : hasActiveQueue
                  ? 'Đang trong hàng chờ'
                  : 'Chạy Task CI'}
              </span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div
          onClick={() => onToggleExpand?.(cycle.cycleKey)}
          title="Bấm để xem/ẩn chi tiết các Test Cases"
          className={`mt-3 ${onToggleSelect ? 'ml-[52px]' : 'ml-8'} h-2 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden flex cursor-pointer`}
        >
          {passPct > 0 && (
            <div
              className="h-full bg-emerald-500 dark:bg-emerald-500 transition-all duration-500"
              style={{ width: `${passPct}%` }}
              title={`Pass: ${cycle.passCount}/${cycle.totalCases}`}
            />
          )}
          {failPct > 0 && (
            <div
              className="h-full bg-red-500 dark:bg-red-500 transition-all duration-500"
              style={{ width: `${failPct}%` }}
              title={`Fail: ${cycle.failCount}/${cycle.totalCases}`}
            />
          )}
          {blockedPct > 0 && (
            <div
              className="h-full bg-amber-500 dark:bg-amber-500 transition-all duration-500"
              style={{ width: `${blockedPct}%` }}
              title={`Blocked: ${blockedCount}/${cycle.totalCases}`}
            />
          )}
        </div>

        {/* Footer metadata */}
        <div className={`mt-2 ${onToggleSelect ? 'ml-[52px]' : 'ml-8'} flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums`}>
          <span>
            Đồng bộ · {cycle.savedAt ? formatGmsDateTime(cycle.savedAt) : 'Chưa đồng bộ'}
          </span>

          {cycle.latestRunTag && !cycle.pipelineId && (
            <span className="font-mono text-indigo-600 dark:text-indigo-400">
              {cycle.latestRunTag}
            </span>
          )}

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
