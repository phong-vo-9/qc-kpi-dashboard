import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { TARGET_RATE } from './report-utils.js'

function CustomTrendTooltip({ active, payload, mode }) {
  if (!active || !payload || payload.length === 0) return null
  const d = payload[0]?.payload
  if (!d) return null

  return (
    <div className="rounded-xl border border-gray-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 shadow-lg p-3 text-xs space-y-1.5 min-w-[210px]">
      <div className="font-bold text-gray-900 dark:text-gray-100 border-b border-gray-100 dark:border-neutral-800 pb-1 flex items-center justify-between gap-3">
        <span>Ngày {d.date}</span>
        <span className="text-[11px] font-medium text-gray-500">
          {d.sessionsCount} phiên{d.retriesCount > 0 ? ` · ${d.retriesCount} rerun` : ''}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
        <span className="text-emerald-600 dark:text-emerald-400 font-medium">TC Pass:</span>
        <span className="text-right font-bold text-emerald-700 dark:text-emerald-300">
          {d.passCases}
        </span>

        <span className="text-red-600 dark:text-red-400 font-medium">TC Fail:</span>
        <span className="text-right font-bold text-red-700 dark:text-red-300">
          {d.failCases}
        </span>

        {d.blockedCases > 0 && (
          <>
            <span className="text-amber-600 dark:text-amber-400 font-medium">TC Blocked:</span>
            <span className="text-right font-bold text-amber-700 dark:text-amber-300">
              {d.blockedCases}
            </span>
          </>
        )}

        <span className="text-gray-500 dark:text-gray-400">Tổng TC đã chạy:</span>
        <span className="text-right font-semibold text-gray-800 dark:text-gray-200">
          {d.executedCases}
        </span>
      </div>

      <div className="pt-1.5 border-t border-gray-100 dark:border-neutral-800 space-y-0.5 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
            Ổn định Lần đầu:
          </span>
          <span className="font-bold text-indigo-700 dark:text-indigo-300">
            {d.firstRunStabilityRate}%
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-teal-600 dark:text-teal-400 font-semibold">
            Sau chạy lại (Final):
          </span>
          <span className="font-bold text-teal-700 dark:text-teal-300">
            {d.finalPassRate}%
          </span>
        </div>
        {mode === 'raw' && (
          <div className="flex items-center justify-between">
            <span className="text-sky-600 dark:text-sky-400 font-semibold">Raw CI:</span>
            <span className="font-bold text-sky-700 dark:text-sky-300">
              {d.rawStabilityRate}%
            </span>
          </div>
        )}
        {d.flakyRecovered > 0 && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 pt-0.5">
            ↻ Hồi phục +{d.flakyRecovered} TC Flaky sau rerun
          </div>
        )}
      </div>
    </div>
  )
}

export default function ReportTrendChart({ trend = [], isTask = false, mode = 'first_run' }) {
  const showCompanionLine = mode !== 'raw'

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
            Xu hướng độ ổn định theo ngày ({isTask ? 'Task Automation' : 'Regression'})
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Số Testcase Pass / Fail / Blocked theo ngày và đường Độ ổn định (%) so với mục tiêu {TARGET_RATE}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            TC Pass
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
            TC Fail
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
            TC Blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-indigo-500" />
            {mode === 'raw' ? 'Raw CI (%)' : 'Lần đầu (%)'}
          </span>
          {showCompanionLine && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t-2 border-dashed border-teal-500" />
              Sau chạy lại (%)
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 border-t border-dashed border-emerald-500" />
            Mục tiêu {TARGET_RATE}%
          </span>
        </div>
      </div>

      {trend.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-gray-400 dark:text-gray-500">
          Chưa có dữ liệu lịch sử trong khoảng thời gian đã chọn.
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11 }}
              />
              <Tooltip content={<CustomTrendTooltip mode={mode} />} />

              <ReferenceLine
                yAxisId="right"
                y={TARGET_RATE}
                stroke="#10b981"
                strokeDasharray="5 4"
                strokeOpacity={0.75}
                label={{
                  value: `${TARGET_RATE}%`,
                  position: 'insideTopRight',
                  fill: '#10b981',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />

              <Bar
                yAxisId="left"
                dataKey="passCases"
                stackId="tcs"
                fill="#10b981"
                maxBarSize={32}
              />
              <Bar
                yAxisId="left"
                dataKey="blockedCases"
                stackId="tcs"
                fill="#f59e0b"
                maxBarSize={32}
              />
              <Bar
                yAxisId="left"
                dataKey="failCases"
                stackId="tcs"
                fill="#ef4444"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />

              {showCompanionLine ? (
                <>
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="firstRunStabilityRate"
                    stroke="#6366f1"
                    strokeWidth={mode === 'first_run' ? 2.5 : 1.75}
                    strokeDasharray={mode === 'final' ? '4 4' : undefined}
                    dot={{ r: mode === 'first_run' ? 3.5 : 2.5, fill: '#6366f1' }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="finalPassRate"
                    stroke="#14b8a6"
                    strokeWidth={mode === 'final' ? 2.5 : 2}
                    strokeDasharray={mode === 'first_run' ? '5 4' : undefined}
                    dot={{ r: mode === 'final' ? 3.5 : 2.5, fill: '#14b8a6' }}
                  />
                </>
              ) : (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="rawStabilityRate"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#6366f1' }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
