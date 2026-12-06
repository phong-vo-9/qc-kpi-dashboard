import { useState, useEffect } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-react'
import { formatGmsDateTime, formatDuration } from '../gms-utils.js'
import { getRateBadgeClass, getSessionStatusLabel } from './report-utils.js'

function TriggerBadge({ source }) {
  if (source === 'manual_snapshot') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60">
        Chụp thủ công
      </span>
    )
  }
  if (source === 'ci_complete') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
        CI hoàn tất
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200/70 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700">
      Đồng bộ Jira
    </span>
  )
}

function ScopeBadge({ scope, executedInRun }) {
  if (scope === 'rerun_case') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60">
        Rerun {executedInRun || 1} TC lẻ
      </span>
    )
  }
  if (scope === 'partial') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60">
        Chạy {executedInRun} TC
      </span>
    )
  }
  if (scope === 'snapshot') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
        Snapshot
      </span>
    )
  }
  return null
}

export default function ReportRunLog({
  sessions = [],
  history = [],
  mode = 'first_run',
  isTask = false,
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl = 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright',
  selectedSessionId = null,
  onClearSelectedSession,
  deletingId = null,
  onDeleteEntry,
}) {
  const [expandedIds, setExpandedIds] = useState({})
  const isRaw = mode === 'raw'

  useEffect(() => {
    if (selectedSessionId) {
      setExpandedIds((prev) => ({ ...prev, [selectedSessionId]: true }))
      const el = document.getElementById(`gms-report-session-${selectedSessionId}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [selectedSessionId])

  const visibleSessions = selectedSessionId
    ? sessions.filter((s) => s.id === selectedSessionId)
    : sessions

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
            {isRaw
              ? `Nhật ký từng lượt chạy CI (${history.length})`
              : `Nhật ký các phiên chạy (${visibleSessions.length}${
                  selectedSessionId ? ` / ${sessions.length}` : ''
                })`}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {isRaw
              ? 'Danh sách từng bản ghi đồng bộ / rerun thực tế của '
              : 'Các lần chạy lại trong cùng cửa sổ phiên được gom nhóm gọn gàng — bấm mũi tên để xem các lượt rerun con bên trong '}
            {isTask ? 'Task Automation' : 'Regression'}
          </p>
        </div>

        {selectedSessionId && !isRaw && (
          <button
            type="button"
            onClick={onClearSelectedSession}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
          >
            <X size={12} />
            <span>Hiện lại toàn bộ {sessions.length} phiên</span>
          </button>
        )}
      </div>

      {isRaw ? (
        history.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-400">
            Chưa có bản ghi lịch sử nào trong khoảng thời gian đã chọn.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-neutral-800/70">
            {history.map((item) => {
              const hasIssues = (item.failedCases || []).length > 0
              const isOpen = Boolean(expandedIds[item.id])
              const executed = item.executedCount ?? item.passCount + item.failCount + item.blockedCount

              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3 hover:bg-gray-50/60 dark:hover:bg-neutral-800/30 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {hasIssues ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 cursor-pointer"
                        >
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      ) : (
                        <span className="w-3.5" />
                      )}

                      <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                        {formatGmsDateTime(item.runAt)}
                      </span>

                      {isTask && item.taskKey && (
                        <a
                          href={`${jiraUrl}/browse/${item.taskKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                        >
                          {item.taskKey}
                        </a>
                      )}

                      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {item.cycleKey}
                      </span>

                      <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {item.suiteName}
                      </span>

                      <ScopeBadge scope={item.runScope} executedInRun={item.executedInRun} />
                      <TriggerBadge source={item.triggerSource} />

                      {item.note && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                          {item.note}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0 pl-5 lg:pl-0 tabular-nums text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={12} />
                        {item.passCount}/{executed}
                      </span>
                      {item.failCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                          <XCircle size={12} />
                          {item.failCount} Fail
                        </span>
                      )}
                      {item.blockedCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                          <AlertTriangle size={12} />
                          {item.blockedCount} Blocked
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRateBadgeClass(
                          item.passRate
                        )}`}
                      >
                        {item.passRate}%
                      </span>
                      {item.durationMs > 0 && (
                        <span className="text-[11px] text-gray-400">
                          {formatDuration(item.durationMs)}
                        </span>
                      )}
                      {item.pipelineId && (
                        <a
                          href={`${repoWebUrl}/-/pipelines/${item.pipelineId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          #{item.pipelineId}
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => onDeleteEntry?.(item.id)}
                        title="Xóa bản ghi lịch sử này"
                        className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {isOpen && hasIssues && (
                    <div className="mt-2.5 ml-6 rounded-lg border border-red-200/70 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 p-2.5 space-y-1.5">
                      {item.failedCases.map((fc) => (
                        <div key={fc.key} className="text-xs space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  fc.status === 'Blocked'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                    : 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200'
                                }`}
                              >
                                {fc.status}
                              </span>
                              <a
                                href={`${jiraUrl}/secure/Tests.jspa#/testCase/${fc.key}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                              >
                                {fc.key}
                              </a>
                              <span className="text-gray-700 dark:text-gray-300 truncate">
                                {fc.title}
                              </span>
                            </div>
                            {fc.totalSteps > 0 && (
                              <span className="text-[11px] text-gray-500 tabular-nums shrink-0">
                                {fc.passedSteps}/{fc.totalSteps} bước Pass
                              </span>
                            )}
                          </div>
                          {fc.reason && (
                            <div className="text-[11px] text-red-600 dark:text-red-400 pl-12 line-clamp-2">
                              {fc.reason}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      ) : visibleSessions.length === 0 ? (
        <div className="py-12 text-center text-xs text-gray-400">
          Chưa có phiên chạy nào trong khoảng thời gian đã chọn.
        </div>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-neutral-800/70">
          {visibleSessions.map((sess) => {
            const canExpand =
              sess.runCount > 1 ||
              (sess.finalFailedCases || []).length > 0 ||
              (sess.recoveredCases || []).length > 0
            const isOpen = Boolean(expandedIds[sess.id])
            const singleRun = sess.runs?.length === 1 ? sess.runs[0] : null

            return (
              <div
                key={sess.id}
                id={`gms-report-session-${sess.id}`}
                className={`px-4 sm:px-5 py-3 transition-colors ${
                  selectedSessionId === sess.id
                    ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                    : 'hover:bg-gray-50/60 dark:hover:bg-neutral-800/30'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {canExpand ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [sess.id]: !prev[sess.id] }))
                        }
                        className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 cursor-pointer"
                        title="Xem các lượt chạy con và chi tiết TC lỗi trong phiên này"
                      >
                        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    ) : (
                      <span className="w-3.5" />
                    )}

                    <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                      {formatGmsDateTime(sess.endedAt)}
                    </span>

                    {isTask && sess.taskKey && (
                      <a
                        href={`${jiraUrl}/browse/${sess.taskKey}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                      >
                        {sess.taskKey}
                      </a>
                    )}

                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {sess.cycleKey}
                    </span>

                    <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                      {sess.suiteName}
                    </span>

                    <span className="text-[11px] text-gray-400 dark:text-gray-500 hidden sm:inline">
                      · {sess.moduleLabel}
                    </span>

                    {sess.retryCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
                        <RefreshCw size={10} />
                        {sess.retryCount} rerun
                      </span>
                    )}

                    {sess.status === 'flaky_pass' && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/70 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60">
                        {getSessionStatusLabel(sess.status)}
                      </span>
                    )}

                    {sess.note && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                        {sess.note}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0 pl-5 lg:pl-0 tabular-nums text-xs">
                    {/* First-Run -> Final comparison */}
                    {sess.retryCount > 0 &&
                    sess.firstStabilityRate !== sess.finalPassRate ? (
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          title={`Lần đầu: ${sess.firstPass}/${sess.firstExecuted} TC`}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRateBadgeClass(
                            sess.firstStabilityRate
                          )}`}
                        >
                          {sess.firstStabilityRate}%
                        </span>
                        <span className="text-gray-400">→</span>
                        <span
                          title={`Sau chạy lại: ${sess.finalPass}/${sess.finalExecuted} TC`}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRateBadgeClass(
                            sess.finalPassRate
                          )}`}
                        >
                          {sess.finalPassRate}%
                        </span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={12} />
                          {sess.finalPass}/{sess.finalExecuted}
                        </span>
                        {sess.finalFail > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                            <XCircle size={12} />
                            {sess.finalFail} Fail
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRateBadgeClass(
                            mode === 'final' ? sess.finalPassRate : sess.firstStabilityRate
                          )}`}
                        >
                          {mode === 'final' ? sess.finalPassRate : sess.firstStabilityRate}%
                        </span>
                      </div>
                    )}

                    {sess.primaryDurationMs > 0 && (
                      <span className="text-[11px] text-gray-400">
                        {formatDuration(sess.primaryDurationMs)}
                      </span>
                    )}

                    {sess.pipelineId && (
                      <a
                        href={`${repoWebUrl}/-/pipelines/${sess.pipelineId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        #{sess.pipelineId}
                      </a>
                    )}

                    {singleRun && (
                      <button
                        type="button"
                        disabled={deletingId === singleRun.id}
                        onClick={() => onDeleteEntry?.(singleRun.id)}
                        title="Xóa bản ghi lịch sử này"
                        className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded session details: child runs + recovered + final failed cases */}
                {isOpen && canExpand && (
                  <div className="mt-2.5 ml-6 space-y-2.5">
                    {sess.runCount > 1 && (
                      <div className="rounded-lg border border-gray-200/80 dark:border-neutral-800 bg-gray-50/70 dark:bg-neutral-950/40 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-bold text-gray-600 dark:text-gray-300">
                          Chi tiết {sess.runCount} lượt chạy trong phiên (theo thứ tự thời gian):
                        </div>
                        {sess.runs.map((r, idx) => {
                          const exec = r.executedCount ?? r.passCount + r.failCount + r.blockedCount
                          return (
                            <div
                              key={r.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 border-t border-gray-100 dark:border-neutral-800/70 first:border-t-0"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-gray-500 tabular-nums">
                                  #{idx + 1}
                                </span>
                                <span className="font-mono text-gray-500 dark:text-gray-400 tabular-nums">
                                  {formatGmsDateTime(r.runAt)}
                                </span>
                                <ScopeBadge scope={r.runScope} executedInRun={r.executedInRun} />
                                <TriggerBadge source={r.triggerSource} />
                              </div>

                              <div className="flex items-center gap-2.5 tabular-nums">
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {r.passCount}/{exec} Pass
                                </span>
                                {r.failCount > 0 && (
                                  <span className="text-red-600 dark:text-red-400 font-semibold">
                                    {r.failCount} Fail
                                  </span>
                                )}
                                <span className="font-semibold text-gray-700 dark:text-gray-300">
                                  {r.passRate}%
                                </span>
                                {r.pipelineId && (
                                  <a
                                    href={`${repoWebUrl}/-/pipelines/${r.pipelineId}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-mono"
                                  >
                                    #{r.pipelineId}
                                  </a>
                                )}
                                <button
                                  type="button"
                                  disabled={deletingId === r.id}
                                  onClick={() => onDeleteEntry?.(r.id)}
                                  title="Xóa lượt chạy này"
                                  className="p-0.5 rounded text-gray-400 hover:text-red-600 cursor-pointer disabled:opacity-40"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {(sess.recoveredCases || []).length > 0 && (
                      <div className="rounded-lg border border-teal-200/70 dark:border-teal-900/50 bg-teal-50/40 dark:bg-teal-950/20 p-2.5 space-y-1">
                        <div className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                          TC Fail lần đầu nhưng đã Pass sau khi chạy lại ({sess.recoveredCases.length} TC Flaky):
                        </div>
                        {sess.recoveredCases.map((rc) => (
                          <div key={rc.key} className="flex items-center gap-2 text-xs">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200">
                              Recovered
                            </span>
                            <a
                              href={`${jiraUrl}/secure/Tests.jspa#/testCase/${rc.key}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                            >
                              {rc.key}
                            </a>
                            <span className="text-gray-700 dark:text-gray-300 truncate">
                              {rc.title}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(sess.finalFailedCases || []).length > 0 && (
                      <div className="rounded-lg border border-red-200/70 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-bold text-red-800 dark:text-red-300">
                          TC vẫn Fail / Blocked cuối phiên ({sess.finalFailedCases.length}):
                        </div>
                        {sess.finalFailedCases.map((fc) => (
                          <div key={fc.key} className="text-xs space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    fc.status === 'Blocked'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                      : 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200'
                                  }`}
                                >
                                  {fc.status}
                                </span>
                                <a
                                  href={`${jiraUrl}/secure/Tests.jspa#/testCase/${fc.key}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                                >
                                  {fc.key}
                                </a>
                                <span className="text-gray-700 dark:text-gray-300 truncate">
                                  {fc.title}
                                </span>
                              </div>
                              {fc.totalSteps > 0 && (
                                <span className="text-[11px] text-gray-500 tabular-nums shrink-0">
                                  {fc.passedSteps}/{fc.totalSteps} bước Pass
                                </span>
                              )}
                            </div>
                            {fc.reason && (
                              <div className="text-[11px] text-red-600 dark:text-red-400 pl-12 line-clamp-2">
                                {fc.reason}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
