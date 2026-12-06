import { useState } from 'react'
import { AlertTriangle, ExternalLink, Video, Flame, RefreshCw, Ban } from 'lucide-react'
import { formatGmsDateTime } from '../gms-utils.js'

const TYPE_META = {
  broken: {
    label: 'Broken',
    desc: 'Fail liên tiếp / đang Fail ở phiên gần nhất',
    icon: Flame,
    badgeClass:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
  },
  flaky: {
    label: 'Flaky',
    desc: 'Lúc Pass lúc Fail hoặc Fail lần đầu rồi rerun Pass',
    icon: RefreshCw,
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  },
  blocked: {
    label: 'Blocked',
    desc: 'Thường xuyên bị chặn bởi data / môi trường',
    icon: Ban,
    badgeClass:
      'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
  },
}

const DOT_COLOR = {
  pass: 'bg-emerald-500',
  flaky_pass: 'bg-teal-400 ring-1 ring-amber-400',
  fail: 'bg-red-500',
  blocked: 'bg-amber-500',
}

const DOT_LABEL = {
  pass: 'Pass',
  flaky_pass: 'Fail → Rerun Pass (Flaky)',
  fail: 'Fail',
  blocked: 'Blocked',
}

export default function ReportFlakyWatchlist({
  flakyCases = [],
  isTask = false,
  jiraUrl = 'https://jira.vexere.net',
  allCycles = [],
  onOpenVideo,
}) {
  const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'broken' | 'flaky' | 'blocked'

  if (!Array.isArray(flakyCases) || flakyCases.length === 0) return null

  const brokenCount = flakyCases.filter((c) => c.issueType === 'broken').length
  const flakyCount = flakyCases.filter((c) => c.issueType === 'flaky').length
  const blockedCount = flakyCases.filter((c) => c.issueType === 'blocked').length

  const visibleCases =
    typeFilter === 'all'
      ? flakyCases
      : flakyCases.filter((c) => c.issueType === typeFilter)

  const handleClickVideo = (tc) => {
    if (!onOpenVideo) return
    const matchedCycle = allCycles.find((c) => c.cycleKey === tc.cycleKey)
    const matchedTc = matchedCycle?.cases?.find((c) => c.key === tc.key) || {
      key: tc.key,
      title: tc.title,
      executionId: tc.executionId,
    }
    if (matchedCycle && matchedTc?.executionId) {
      onOpenVideo(matchedCycle, matchedTc)
    }
  }

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-red-200/70 dark:border-red-900/50 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-red-100 dark:border-red-950/60 bg-red-50/40 dark:bg-red-950/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>
              Watchlist Test Cases cần xử lý ({flakyCases.length} TC —{' '}
              {isTask ? 'Task Automation' : 'Regression'})
            </span>
          </h3>
          <p className="text-xs text-red-700/80 dark:text-red-300/75 mt-0.5">
            Tự động phân loại Broken (Fail liên tiếp / đang Fail), Flaky (Fail rồi chạy lại Pass) và Blocked
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-lg bg-white/80 dark:bg-neutral-900/80 border border-red-200/70 dark:border-red-900/50 text-xs">
          {[
            { id: 'all', label: `Tất cả (${flakyCases.length})` },
            { id: 'broken', label: `Broken (${brokenCount})` },
            { id: 'flaky', label: `Flaky (${flakyCount})` },
            ...(blockedCount > 0 ? [{ id: 'blocked', label: `Blocked (${blockedCount})` }] : []),
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTypeFilter(opt.id)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                typeFilter === opt.id
                  ? 'bg-red-600 text-white shadow-2xs'
                  : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-gray-50 dark:bg-neutral-800/60 text-gray-600 dark:text-gray-300 border-b border-gray-200/80 dark:border-neutral-800">
              <th className="py-2.5 px-4 font-semibold">Phân loại</th>
              <th className="py-2.5 px-4 font-semibold">Test Case &amp; Nguyên nhân gần nhất</th>
              <th className="py-2.5 px-4 font-semibold">Cycle / Module</th>
              <th className="py-2.5 px-3 font-semibold text-center">Tần suất lỗi</th>
              <th className="py-2.5 px-3 font-semibold text-center">5 phiên gần nhất</th>
              <th className="py-2.5 px-4 font-semibold text-right">Lần lỗi cuối / Video</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
            {visibleCases.map((tc) => {
              const meta = TYPE_META[tc.issueType] || TYPE_META.flaky
              const Icon = meta.icon
              const canOpenVideo =
                Boolean(onOpenVideo) &&
                Boolean(tc.executionId) &&
                allCycles.some((c) => c.cycleKey === tc.cycleKey)

              return (
                <tr
                  key={`${tc.cycleKey}-${tc.key}`}
                  className="hover:bg-red-50/30 dark:hover:bg-red-950/15"
                >
                  <td className="py-2.5 px-4 whitespace-nowrap align-top">
                    <span
                      title={meta.desc}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}
                    >
                      <Icon size={11} />
                      {meta.label}
                    </span>
                    {tc.consecutiveFailStreak >= 2 && (
                      <div className="text-[10px] font-semibold text-red-600 dark:text-red-400 mt-1 tabular-nums">
                        Fail {tc.consecutiveFailStreak} phiên liên tiếp
                      </div>
                    )}
                    {tc.recoveredOccurrences > 0 && (
                      <div className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 mt-0.5 tabular-nums">
                        {tc.recoveredOccurrences} lần rerun Pass
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-4 max-w-md align-top">
                    <a
                      href={`${jiraUrl}/secure/Tests.jspa#/testCase/${tc.key}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <span>{tc.key}</span>
                      <ExternalLink size={10} />
                    </a>
                    <div className="text-gray-800 dark:text-gray-200 font-medium mt-0.5 line-clamp-2">
                      {tc.title}
                    </div>
                    {tc.lastReason && (
                      <div
                        className="mt-1 text-[11px] text-red-600/90 dark:text-red-400/90 bg-red-50/60 dark:bg-red-950/30 rounded px-2 py-1 line-clamp-2"
                        title={tc.lastReason}
                      >
                        {tc.lastReason}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-4 whitespace-nowrap align-top">
                    <div className="font-mono font-semibold text-gray-800 dark:text-gray-200">
                      {isTask && tc.taskKey ? `${tc.taskKey} · ` : ''}
                      {tc.cycleKey}
                    </div>
                    <div className="text-[11px] text-gray-500 dark:text-gray-400">
                      {tc.moduleLabel}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-center tabular-nums whitespace-nowrap align-top">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                      {tc.issueRate}% ({tc.failOccurrences + tc.blockedOccurrences}/{tc.cycleSessions})
                    </span>
                  </td>

                  <td className="py-2.5 px-3 text-center align-top">
                    <div className="inline-flex items-center gap-1">
                      {(tc.recentStatuses || []).map((st, idx) => (
                        <span
                          key={`${st.sessionId}-${idx}`}
                          title={`${formatGmsDateTime(st.runAt)} · ${DOT_LABEL[st.status] || st.status}`}
                          className={`w-2.5 h-2.5 rounded-full ${
                            DOT_COLOR[st.status] || 'bg-gray-300'
                          }`}
                        />
                      ))}
                    </div>
                  </td>

                  <td className="py-2.5 px-4 text-right align-top whitespace-nowrap">
                    <div className="text-gray-500 dark:text-gray-400 tabular-nums text-[11px]">
                      {formatGmsDateTime(tc.lastFailedAt)}
                    </div>
                    {canOpenVideo && (
                      <button
                        type="button"
                        onClick={() => handleClickVideo(tc)}
                        className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 cursor-pointer"
                      >
                        <Video size={11} />
                        <span>Video</span>
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
