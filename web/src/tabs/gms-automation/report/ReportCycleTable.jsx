import { Clock, AlertTriangle } from 'lucide-react'
import { formatGmsDateTime, formatDuration } from '../gms-utils.js'
import {
  getRateBadgeClass,
  getSessionStatusColor,
  getSessionStatusLabel,
} from './report-utils.js'

export default function ReportCycleTable({
  cycleStability = [],
  isTask = false,
  mode = 'first_run',
  jiraUrl = 'https://jira.vexere.net',
  selectedSessionId = null,
  onSelectSession,
}) {
  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
            Độ ổn định theo {isTask ? 'Task Automation' : 'Regression Suite'} ({cycleStability.length})
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Tính theo TC Pass / TC đã chạy · Dải màu thể hiện tối đa 10 phiên gần nhất (trái → phải, bấm vào 1 ô để xem nhật ký phiên đó)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-3.5 rounded-xs bg-emerald-500" />
            Pass lần đầu
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-3.5 rounded-xs bg-teal-400 ring-1 ring-amber-400" />
            Pass sau rerun
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-3.5 rounded-xs bg-red-500" />
            Fail
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-3.5 rounded-xs bg-amber-500" />
            Blocked
          </span>
        </div>
      </div>

      {cycleStability.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-400">
          Chưa có dữ liệu chạy cho nhóm {isTask ? 'Task Automation' : 'Regression'} với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 dark:bg-neutral-800/60 text-gray-600 dark:text-gray-300 border-b border-gray-200/80 dark:border-neutral-800">
                <th className="py-2.5 px-4 font-semibold">Module GMS</th>
                <th className="py-2.5 px-4 font-semibold">
                  {isTask ? 'Task & Cycle' : 'Regression Suite'}
                </th>
                <th className="py-2.5 px-3 font-semibold text-center">Phiên (Rerun)</th>
                <th className="py-2.5 px-3 font-semibold text-center">TC Pass / Đã chạy</th>
                <th className="py-2.5 px-3 font-semibold text-center">Lần đầu (First-Run)</th>
                <th className="py-2.5 px-3 font-semibold text-center">Sau chạy lại (Final)</th>
                <th className="py-2.5 px-3 font-semibold text-center">Thời lượng TB</th>
                <th className="py-2.5 px-4 font-semibold">10 phiên gần nhất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
              {cycleStability.map((row) => (
                <tr
                  key={row.cycleKey}
                  className="hover:bg-gray-50/70 dark:hover:bg-neutral-800/40 transition-colors"
                >
                  <td className="py-2.5 px-4 text-gray-600 dark:text-gray-300 font-medium whitespace-nowrap">
                    <div>{row.moduleLabel}</div>
                    {isTask && row.sprint && row.sprint !== 'Chưa gắn Sprint' && (
                      <div className="text-[10px] text-gray-400 dark:text-gray-500">
                        {row.sprint}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isTask && row.taskKey && (
                        <a
                          href={`${jiraUrl}/browse/${row.taskKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700"
                        >
                          {row.taskKey}
                        </a>
                      )}
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.cycleKey}
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {row.suiteName}
                      </span>
                    </div>
                    {row.latestNotExecuted > 0 && (
                      <div className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 tabular-nums">
                        Độ phủ: {row.executionCoverage}% ({row.latestExecuted}/{row.latestTotalCases} TC · {row.latestNotExecuted} chưa chạy)
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-center tabular-nums whitespace-nowrap">
                    <span className="font-semibold text-gray-800 dark:text-gray-200">
                      {row.totalSessions}
                    </span>
                    {row.retryCount > 0 && (
                      <span
                        className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                        title={`${row.retryCount} lần chạy lại trong các phiên`}
                      >
                        +{row.retryCount}
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-center tabular-nums font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {row.passCases}
                    </span>
                    /{row.executedCases}
                    {mode === 'raw' && (
                      <div className="text-[10px] text-indigo-500">Raw {row.rawStabilityRate}%</div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${getRateBadgeClass(
                        row.firstRunStabilityRate
                      )}`}
                    >
                      {row.firstRunStabilityRate}%
                    </span>
                  </td>

                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${getRateBadgeClass(
                          row.finalPassRate
                        )}`}
                      >
                        {row.finalPassRate}%
                      </span>
                      {row.flakyRecoveredCount > 0 && (
                        <span
                          className="text-[10px] font-bold text-teal-600 dark:text-teal-400 tabular-nums"
                          title={`+${row.flakyRecoveredCount} TC hồi phục sau rerun`}
                        >
                          +{row.flakyRecoveredCount}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-center tabular-nums whitespace-nowrap">
                    {row.avgDurationMs > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          row.durationAlert
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                        title={
                          row.durationAlert
                            ? `Cảnh báo chậm bất thường: lần gần nhất ${formatDuration(row.latestDurationMs)} so với TB ${formatDuration(row.avgDurationMs)}`
                            : `Lần gần nhất: ${formatDuration(row.latestDurationMs)}`
                        }
                      >
                        {row.durationAlert ? (
                          <AlertTriangle size={11} className="text-amber-500" />
                        ) : (
                          <Clock size={11} className="text-gray-400" />
                        )}
                        {formatDuration(row.avgDurationMs)}
                      </span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-1">
                      {(row.recentSessions || []).map((s) => {
                        const isPicked = selectedSessionId === s.id
                        const tip = [
                          `${formatGmsDateTime(s.runAt)} · ${getSessionStatusLabel(s.status)}`,
                          `Lần đầu: ${s.firstPass}/${s.firstExecuted} (${s.firstStabilityRate}%)`,
                          s.retryCount > 0
                            ? `Sau ${s.retryCount} lần rerun: ${s.finalPass}/${s.finalExecuted} (${s.finalPassRate}%)`
                            : null,
                          s.pipelineId ? `Pipeline #${s.pipelineId}` : null,
                          s.durationMs ? `Thời lượng: ${formatDuration(s.durationMs)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')

                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onSelectSession?.(isPicked ? null : s.id)}
                            title={tip}
                            className={`w-3.5 h-5 rounded-xs ${getSessionStatusColor(
                              s.status
                            )} transition-transform cursor-pointer ${
                              isPicked
                                ? 'scale-125 ring-2 ring-indigo-500 opacity-100'
                                : 'opacity-90 hover:opacity-100 hover:scale-110'
                            }`}
                          />
                        )
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
