import {
  CheckCircle2,
  RefreshCw,
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
} from 'lucide-react'
import { formatDuration } from '../gms-utils.js'
import { TARGET_RATE, getRateColorClass, getRateBarClass } from './report-utils.js'

function DeltaPill({ value, invert = false, suffix = '%' }) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null
  const num = Number(value)
  if (num === 0) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-gray-400 tabular-nums">
        0{suffix} vs kỳ trước
      </span>
    )
  }
  const isPositive = invert ? num < 0 : num > 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
        isPositive
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
          : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
      }`}
      title="So sánh với kỳ liền trước có cùng độ dài"
    >
      {num > 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
      {num > 0 ? `+${num}` : num}
      {suffix}
    </span>
  )
}

export default function ReportKpiCards({ overview = {}, mode = 'first_run' }) {
  const deltas = overview.deltas || null
  const activeRate = overview.activeStabilityRate ?? 0
  const firstRate = overview.firstRunStabilityRate ?? 0
  const finalRate = overview.finalPassRate ?? 0
  const rawRate = overview.rawStabilityRate ?? 0
  const flakyRecovered = overview.flakyRecoveredCount || 0

  const primaryTitle =
    mode === 'final'
      ? 'Độ ổn định (Sau chạy lại)'
      : mode === 'raw'
      ? 'Độ ổn định (Mọi lượt CI)'
      : 'Độ ổn định Lần đầu (First-Run)'

  const primaryDelta =
    mode === 'final'
      ? deltas?.finalDelta
      : mode === 'raw'
      ? deltas?.activeStabilityDelta
      : deltas?.firstRunDelta

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {/* Card 1: Primary Stability Rate (Pass / Executed) + Dual Progress + Target 95% */}
      <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            {primaryTitle}
          </span>
          <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 size={15} />
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
          <span className={`text-2xl font-bold ${getRateColorClass(activeRate)}`}>
            {activeRate}%
          </span>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {overview.activePass || 0}/{overview.activeExecuted || 0} TC
          </span>
          <DeltaPill value={primaryDelta} />
        </div>

        {/* Dual progress bar with 95% target tick */}
        <div className="mt-2.5 relative h-2 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden">
          {mode === 'first_run' && finalRate > firstRate && (
            <div
              className="absolute inset-y-0 left-0 bg-teal-300/80 dark:bg-teal-600/60 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, finalRate)}%` }}
              title={`Sau chạy lại: ${finalRate}%`}
            />
          )}
          <div
            className={`relative h-full rounded-full transition-all duration-500 ${getRateBarClass(activeRate)}`}
            style={{ width: `${Math.min(100, activeRate)}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-gray-900/50 dark:bg-white/70"
            style={{ left: `${TARGET_RATE}%` }}
            title={`Mục tiêu ${TARGET_RATE}%`}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
          <span>
            {activeRate >= TARGET_RATE
              ? `Đạt mục tiêu ≥${TARGET_RATE}%`
              : `Còn thiếu ${(TARGET_RATE - activeRate).toFixed(1)}% để đạt ${TARGET_RATE}%`}
          </span>
          {overview.activeFail > 0 && (
            <span className="text-red-600 dark:text-red-400 font-medium">
              {overview.activeFail} Fail
            </span>
          )}
        </div>
      </div>

      {/* Card 2: Final Pass Rate (After Rerun) & Flaky Recovery */}
      <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            {mode === 'final' ? 'Lần đầu (First-Run) & Flaky' : 'Sau chạy lại (Final) & Flaky'}
          </span>
          <span className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <RefreshCw size={15} />
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
          <span
            className={`text-2xl font-bold ${getRateColorClass(
              mode === 'final' ? firstRate : finalRate
            )}`}
          >
            {mode === 'final' ? firstRate : finalRate}%
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {mode === 'final'
              ? `${overview.firstRunPass || 0}/${overview.firstRunExecuted || 0} TC`
              : `${overview.finalPass || 0}/${overview.finalExecuted || 0} TC`}
          </span>
          <DeltaPill value={mode === 'final' ? deltas?.firstRunDelta : deltas?.finalDelta} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
          {flakyRecovered > 0 ? (
            <span className="px-2 py-0.5 rounded-md font-semibold bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
              +{flakyRecovered} TC hồi phục sau rerun ({overview.flakyRate ?? 0}%)
            </span>
          ) : (
            <span className="text-gray-500 dark:text-gray-400">
              Không có chênh lệch Flaky rerun
            </span>
          )}
        </div>

        <div className="mt-1.5 text-[11px] text-gray-400 dark:text-gray-500 tabular-nums">
          Raw CI (không gom phiên): <strong className="text-gray-600 dark:text-gray-300">{rawRate}%</strong> ({overview.rawPass || 0}/{overview.rawExecuted || 0})
        </div>
      </div>

      {/* Card 3: Volume, Coverage & Average Duration */}
      <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Phiên chạy · Độ phủ · Thời lượng
          </span>
          <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Activity size={15} />
          </span>
        </div>

        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {overview.totalSessions || 0}
          </span>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            phiên ({overview.totalRuns || 0} lượt · {overview.totalRetries || 0} rerun)
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-gray-600 dark:text-gray-300 tabular-nums">
          <span>
            Độ phủ chạy: <strong>{overview.executionCoverage ?? 0}%</strong>
            {overview.finalNotExecuted > 0 ? ` (${overview.finalNotExecuted} chưa chạy)` : ''}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
          <Clock size={11} className="shrink-0" />
          <span>TB: {formatDuration(overview.avgDurationMs)} / phiên</span>
          <DeltaPill value={deltas?.avgDurationDeltaPct} invert suffix="%" />
        </div>
      </div>

      {/* Card 4: Watchlist Breakdown (Broken vs Flaky vs Blocked) */}
      <div className="rounded-2xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            TC cần xử lý (Watchlist)
          </span>
          <span className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={15} />
          </span>
        </div>

        <div className="flex items-center gap-2.5 tabular-nums">
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-red-600 dark:text-red-400">
              {overview.brokenCasesCount || 0}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Broken</span>
          </div>
          <span className="text-gray-300 dark:text-neutral-700">|</span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {overview.flakyOnlyCount || 0}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Flaky</span>
          </div>
          {(overview.blockedCasesCount || 0) > 0 && (
            <>
              <span className="text-gray-300 dark:text-neutral-700">|</span>
              <div className="flex items-baseline gap-1">
                <span className="text-xl font-bold text-orange-500 dark:text-orange-400">
                  {overview.blockedCasesCount}
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400">Blocked</span>
              </div>
            </>
          )}
        </div>

        <div className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
          {overview.failedSessions > 0
            ? `${overview.failedSessions} phiên kết thúc vẫn còn Fail`
            : overview.flakySessionsCount > 0
            ? `${overview.flakySessionsCount} phiên phải chạy lại mới Pass`
            : 'Tất cả phiên trong kỳ đều Pass ổn định'}
        </div>
      </div>
    </div>
  )
}
