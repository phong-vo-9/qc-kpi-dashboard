import { useMemo } from 'react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Label } from 'recharts'
import { Bug, Layers3 } from 'lucide-react'
import { CHROME } from '../../lib/tokens.js'
import { EmptyState } from '../../components/ui.jsx'
import {
  SEVERITY_ORDER,
  SEVERITY_LABELS,
  SEVERITY_COLORS,
  EPIC_PALETTE,
} from './bug-backlog-utils.js'

const tooltipProps = (mode, total) => {
  const c = CHROME[mode] || CHROME.light
  return {
    contentStyle: {
      background: c.tooltipBg,
      border: `1px solid ${c.tooltipBorder}`,
      borderRadius: 10,
      fontSize: 12,
      color: c.text,
      boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
      padding: '8px 12px',
    },
    itemStyle: { color: c.text, fontWeight: 600 },
    formatter: (value, name) => {
      const pct = total > 0 ? Math.round((value / total) * 100) : 0
      return [`${value} bug (${pct}%)`, name]
    },
  }
}

export default function BugBacklogCharts({
  totalOpen,
  severityStats,
  epicStats,
  severityFilter,
  epicFilter,
  onSelectSeverity,
  onSelectEpic,
  mode = 'light',
}) {
  const chrome = CHROME[mode] || CHROME.light

  const severityData = useMemo(() => (
    SEVERITY_ORDER
      .map((key) => ({
        key,
        name: SEVERITY_LABELS[key] || key,
        value: severityStats[key] || 0,
        color: SEVERITY_COLORS[key] || '#94a3b8',
      }))
      .filter((item) => item.value > 0)
  ), [severityStats])

  const epicData = useMemo(() => {
    const items = epicStats.list.map((e, idx) => ({
      key: e.key,
      name: e.name || e.key,
      fullLabel: e.name && e.name !== e.key ? `[${e.key}] ${e.name}` : e.key,
      value: e.count,
      color: EPIC_PALETTE[idx % EPIC_PALETTE.length],
    }))
    if (epicStats.unassignedCount > 0) {
      items.push({
        key: '__none__',
        name: 'Chưa gán Epic',
        fullLabel: 'Chưa gán Epic',
        value: epicStats.unassignedCount,
        color: '#94a3b8',
      })
    }
    return items
  }, [epicStats])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Bug open theo Severity */}
      <section className="lg:col-span-5 rounded-xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xs p-4 sm:p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Bug open theo Severity
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Tổng {totalOpen} bug đang mở · Click để lọc nhanh
            </p>
          </div>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-500/15 dark:text-red-400 shrink-0">
            <Bug size={15} />
          </span>
        </div>

        {severityData.length === 0 ? (
          <EmptyState hint="Chưa có bug open nào" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr] items-center gap-4 flex-1">
            <div className="h-[185px] w-full">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={severityData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={2}
                    onClick={(entry) => onSelectSeverity(entry.key)}
                    className="cursor-pointer outline-none"
                  >
                    {severityData.map((entry) => {
                      const dimmed = severityFilter !== 'all' && severityFilter.toLowerCase() !== entry.key.toLowerCase()
                      return (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          fillOpacity={dimmed ? 0.3 : 1}
                          stroke={chrome.tooltipBg}
                          strokeWidth={2}
                        />
                      )
                    })}
                    <Label
                      position="center"
                      content={({ viewBox }) => {
                        const { cx, cy } = viewBox
                        return (
                          <g>
                            <text x={cx} y={cy - 4} textAnchor="middle" fill={chrome.text} fontSize={22} fontWeight={700}>
                              {totalOpen}
                            </text>
                            <text x={cx} y={cy + 14} textAnchor="middle" fill={chrome.axis} fontSize={11}>
                              Bug open
                            </text>
                          </g>
                        )
                      }}
                    />
                  </Pie>
                  <Tooltip {...tooltipProps(mode, totalOpen)} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-1">
              {SEVERITY_ORDER.map((key) => {
                const count = severityStats[key] || 0
                if (count === 0) return null
                const isSelected = severityFilter !== 'all' && severityFilter.toLowerCase() === key.toLowerCase()
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectSeverity(key)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300 font-semibold dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/40'
                        : 'text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-neutral-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: SEVERITY_COLORS[key] }}
                      />
                      <span className="truncate">{SEVERITY_LABELS[key] || key}</span>
                    </span>
                    <span className="font-semibold tabular-nums shrink-0 text-gray-900 dark:text-gray-100">
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* Right: Bug open theo Epic */}
      <section className="lg:col-span-7 rounded-xl border border-gray-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xs p-4 sm:p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Bug open theo Epic
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Phân bố bug đang mở theo Epic trên Jira ({epicData.length} nhóm) · Click để lọc
            </p>
          </div>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 shrink-0">
            <Layers3 size={15} />
          </span>
        </div>

        {epicData.length === 0 ? (
          <EmptyState hint="Chưa có dữ liệu Epic" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr] items-center gap-4 flex-1">
            <div className="h-[185px] w-full">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={epicData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={1.5}
                    onClick={(entry) => onSelectEpic(entry.key)}
                    className="cursor-pointer outline-none"
                  >
                    {epicData.map((entry) => {
                      const dimmed = epicFilter !== 'all' && epicFilter !== entry.key
                      return (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          fillOpacity={dimmed ? 0.25 : 1}
                          stroke={chrome.tooltipBg}
                          strokeWidth={1.5}
                        />
                      )
                    })}
                    <Label
                      position="center"
                      content={({ viewBox }) => {
                        const { cx, cy } = viewBox
                        return (
                          <g>
                            <text x={cx} y={cy - 4} textAnchor="middle" fill={chrome.text} fontSize={20} fontWeight={700}>
                              {epicStats.list.length}
                            </text>
                            <text x={cx} y={cy + 14} textAnchor="middle" fill={chrome.axis} fontSize={11}>
                              Epic
                            </text>
                          </g>
                        )
                      }}
                    />
                  </Pie>
                  <Tooltip {...tooltipProps(mode, totalOpen)} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="max-h-[195px] overflow-y-auto pr-1.5 space-y-1">
              {epicData.map((item) => {
                const isSelected = epicFilter === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectEpic(item.key)}
                    title={item.fullLabel}
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs transition-colors text-left ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-300 font-semibold dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/40'
                        : 'text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-neutral-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-semibold tabular-nums shrink-0 text-gray-900 dark:text-gray-100">
                      {item.value}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
