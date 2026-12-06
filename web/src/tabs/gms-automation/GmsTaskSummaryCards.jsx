import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ListChecks,
  FolderKanban,
} from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'

export default function GmsTaskSummaryCards({
  summary = {},
  statusFilter = 'all',
  onSelectStatusFilter,
}) {
  const totalCycles = summary.totalCycles || 0
  const totalCases = summary.totalCases || 0
  const totalPass = summary.totalPass || 0
  const totalFail = summary.totalFail || 0
  const totalBlocked = summary.totalBlocked || 0
  const totalExecuted =
    summary.totalExecuted ?? totalPass + totalFail + totalBlocked
  const totalNotExecuted = summary.totalNotExecuted || 0
  const passRate = summary.passRate || 0
  const executionCoverage =
    summary.executionCoverage ??
    (totalCases > 0 ? Math.round((totalExecuted / totalCases) * 1000) / 10 : 0)
  const moduleCount = Array.isArray(summary.modules) ? summary.modules.length : 0

  const hasIssues = totalFail > 0 || totalBlocked > 0

  const handleToggleFilter = (target) => {
    if (!onSelectStatusFilter) return
    onSelectStatusFilter(statusFilter === target ? 'all' : target)
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {/* Card 1: Total Tasks & Modules */}
      <button
        type="button"
        onClick={() => onSelectStatusFilter?.('all')}
        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer bg-white dark:bg-neutral-900 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 ${
          statusFilter === 'all'
            ? 'border-emerald-300 dark:border-emerald-800 ring-1 ring-emerald-500/20'
            : 'border-gray-200/90 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Tổng Task Automation
          </span>
          <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ListChecks size={15} />
          </span>
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {totalCycles}
          </span>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            task · {totalCases} TC
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
          <FolderKanban size={12} className="text-gray-400" />
          <span>Phủ {moduleCount} module GMS (PROD Released)</span>
        </div>
      </button>

      {/* Card 2: Pass Rate */}
      <button
        type="button"
        onClick={() => handleToggleFilter('pass')}
        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer bg-white dark:bg-neutral-900 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 ${
          statusFilter === 'pass'
            ? 'border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-500/25'
            : 'border-gray-200/90 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Tỷ lệ Pass (trên TC đã chạy)
          </span>
          <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 size={15} />
          </span>
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span
            className={`text-2xl font-bold ${
              passRate >= 95
                ? 'text-emerald-600 dark:text-emerald-400'
                : passRate >= 80
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {passRate}%
          </span>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {totalPass}/{totalExecuted} TC đã chạy
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              passRate >= 95
                ? 'bg-emerald-500'
                : passRate >= 80
                ? 'bg-amber-500'
                : 'bg-red-500'
            }`}
            style={{ width: `${Math.min(100, passRate)}%` }}
          />
        </div>
        {totalNotExecuted > 0 && (
          <div className="mt-1 text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
            Độ phủ chạy: {executionCoverage}% ({totalExecuted}/{totalCases} TC)
          </div>
        )}
      </button>

      {/* Card 3: Fail & Blocked */}
      <button
        type="button"
        onClick={() =>
          handleToggleFilter(totalFail > 0 ? 'fail' : totalBlocked > 0 ? 'blocked' : 'fail')
        }
        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer bg-white dark:bg-neutral-900 shadow-xs hover:border-red-300 dark:hover:border-red-800 ${
          statusFilter === 'fail' || statusFilter === 'blocked'
            ? 'border-red-400 dark:border-red-700 ring-1 ring-red-500/25'
            : hasIssues
            ? 'border-red-200/80 dark:border-red-900/50'
            : 'border-gray-200/90 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Fail &amp; Blocked
          </span>
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              totalFail > 0
                ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                : totalBlocked > 0
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                : 'bg-gray-100 dark:bg-neutral-800 text-gray-400'
            }`}
          >
            {totalFail > 0 ? <XCircle size={15} /> : <AlertTriangle size={15} />}
          </span>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <div className="flex items-baseline gap-1">
            <span
              className={`text-2xl font-bold ${
                totalFail > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-gray-900 dark:text-gray-100'
              }`}
            >
              {totalFail}
            </span>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Fail</span>
          </div>
          <span className="text-gray-300 dark:text-neutral-700">|</span>
          <div className="flex items-baseline gap-1">
            <span
              className={`text-2xl font-bold ${
                totalBlocked > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-gray-900 dark:text-gray-100'
              }`}
            >
              {totalBlocked}
            </span>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Blocked</span>
          </div>
        </div>
        <div className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
          {hasIssues ? 'Bấm để lọc nhanh task cần kiểm tra' : 'Không có TC lỗi hay bị chặn'}
        </div>
      </button>

      {/* Card 4: Pending & Last Sync */}
      <button
        type="button"
        onClick={() => handleToggleFilter('pending')}
        className={`text-left rounded-2xl border p-4 transition-all cursor-pointer bg-white dark:bg-neutral-900 shadow-xs hover:border-gray-300 dark:hover:border-neutral-700 ${
          statusFilter === 'pending'
            ? 'border-gray-400 dark:border-neutral-600 ring-1 ring-gray-400/25'
            : 'border-gray-200/90 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Chưa chạy &amp; Đồng bộ
          </span>
          <span className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400 flex items-center justify-center">
            <Clock size={15} />
          </span>
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {totalNotExecuted}
          </span>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            TC chưa chạy
          </span>
        </div>
        <div className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 truncate tabular-nums">
          {summary.lastSync
            ? `Đồng bộ cuối · ${formatGmsDateTime(summary.lastSync)}`
            : 'Chưa đồng bộ lần nào'}
        </div>
      </button>
    </div>
  )
}
