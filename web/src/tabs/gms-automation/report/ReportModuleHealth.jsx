import { FolderKanban, Clock, X } from 'lucide-react'
import { formatDuration } from '../gms-utils.js'
import { TARGET_RATE, getRateColorClass, getRateBarClass } from './report-utils.js'

export default function ReportModuleHealth({
  modules = [],
  activeModuleId = 'all',
  onSelectModule,
  mode = 'first_run',
}) {
  if (!Array.isArray(modules) || modules.length === 0) return null

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderKanban size={16} className="text-emerald-600 dark:text-emerald-400" />
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
              Độ ổn định theo Module GMS ({modules.length})
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Sắp xếp từ Module có độ ổn định thấp nhất · Bấm vào 1 Module để lọc nhanh toàn bộ báo cáo
            </p>
          </div>
        </div>

        {activeModuleId && activeModuleId !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectModule?.('all')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
          >
            <X size={12} />
            <span>Bỏ lọc Module</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {modules.map((m) => {
          const isSelected = activeModuleId === m.moduleId
          const activeRate = m.activeStabilityRate ?? 0
          const showFinalGain =
            mode === 'first_run' && m.finalPassRate > m.firstRunStabilityRate

          return (
            <button
              key={m.moduleId}
              type="button"
              onClick={() => onSelectModule?.(isSelected ? 'all' : m.moduleId)}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                isSelected
                  ? 'border-emerald-500 ring-1 ring-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-gray-200/80 dark:border-neutral-800 bg-gray-50/40 dark:bg-neutral-950/30 hover:border-emerald-300 dark:hover:border-emerald-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                    {m.moduleLabel}
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums mt-0.5">
                    {m.suiteCount} suite · {m.sessionCount} phiên
                    {m.retryCount > 0 ? ` (${m.retryCount} rerun)` : ''}
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className={`text-base font-bold ${getRateColorClass(activeRate)}`}>
                    {activeRate}%
                  </div>
                  {showFinalGain && (
                    <div className="text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                      → {m.finalPassRate}% sau rerun
                    </div>
                  )}
                </div>
              </div>

              {/* Dual Progress Bar + 95% target tick */}
              <div className="mt-2.5 relative h-1.5 rounded-full bg-gray-200/80 dark:bg-neutral-800 overflow-hidden">
                {showFinalGain && (
                  <div
                    className="absolute inset-y-0 left-0 bg-teal-300 dark:bg-teal-600/70 rounded-full"
                    style={{ width: `${Math.min(100, m.finalPassRate)}%` }}
                  />
                )}
                <div
                  className={`relative h-full rounded-full ${getRateBarClass(activeRate)}`}
                  style={{ width: `${Math.min(100, activeRate)}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-gray-800/40 dark:bg-white/60"
                  style={{ left: `${TARGET_RATE}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                <span>
                  <strong className="text-gray-700 dark:text-gray-200">{m.passCases}</strong>/
                  {m.executedCases} TC Pass
                  {m.failCases > 0 && (
                    <span className="text-red-600 dark:text-red-400 ml-1">
                      ({m.failCases} Fail)
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1">
                  {m.flakyRecoveredCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold text-[10px]">
                      +{m.flakyRecoveredCount} Flaky
                    </span>
                  )}
                  {m.avgDurationMs > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-gray-400">
                      <Clock size={10} />
                      {formatDuration(m.avgDurationMs)}
                    </span>
                  )}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
