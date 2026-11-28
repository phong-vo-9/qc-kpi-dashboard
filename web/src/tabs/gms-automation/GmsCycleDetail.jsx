import { useState } from 'react'
import {
  Play,
  Film,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Clock,
  CheckCircle2,
  XCircle,
  MinusCircle,
  AlertTriangle,
} from 'lucide-react'
import { formatGmsDateTime, formatDuration } from './gms-utils.js'

function StatusPill({ status }) {
  if (status === 'Pass') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
        <CheckCircle2 size={12} />
        Pass
      </span>
    )
  }
  if (status === 'Fail') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-red-50 text-red-700 border border-red-200/70 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60">
        <XCircle size={12} />
        Fail
      </span>
    )
  }
  if (status === 'Blocked') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60">
        <AlertTriangle size={12} />
        Blocked
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200/70 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700">
      <MinusCircle size={12} />
      Chưa chạy
    </span>
  )
}

export default function GmsCycleDetail({
  cycle,
  embedded = false,
  jiraUrl = 'https://jira.vexere.net',
  repoWebUrl = 'https://gitlab.vexere.net/anhduy.nguyen/vxr-playwright',
  enqueuingKey = null,
  onEnqueueCase,
  onOpenVideo,
}) {
  const [expandedStepsMap, setExpandedStepsMap] = useState({})

  const toggleSteps = (tcKey) => {
    setExpandedStepsMap((prev) => ({ ...prev, [tcKey]: !prev[tcKey] }))
  }

  const cases = Array.isArray(cycle?.cases) ? cycle.cases : []
  const isCycleBlocked = Boolean(cycle?.blockedReason) || Boolean(cycle?.activeQueueItem)

  return (
    <div
      className={
        embedded
          ? 'rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden divide-y divide-gray-200/70 dark:divide-neutral-800/80'
          : 'mt-3 ml-6 rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-gray-50/70 dark:bg-neutral-950/60 overflow-hidden divide-y divide-gray-200/70 dark:divide-neutral-800/80'
      }
    >
      {cases.map((tc, idx) => {
        const isStepsOpen = Boolean(expandedStepsMap[tc.key])
        const hasSteps = Array.isArray(tc.steps) && tc.steps.length > 0
        const hasVideo = Boolean(tc.videoFilename || (tc.executionId && tc.status !== 'Not Executed'))
        const isBusyThisCase = enqueuingKey === `${cycle.cycleKey}:${tc.key}`
        const tcJiraUrl = `${jiraUrl}/secure/Tests.jspa#/testCase/${tc.key}`
        const pipelineUrl = tc.pipelineId ? `${repoWebUrl}/-/pipelines/${tc.pipelineId}` : null
        const commitUrl = tc.gitSha ? `${repoWebUrl}/-/commit/${tc.gitSha}` : null

        return (
          <div key={tc.key} className="p-3.5 sm:px-4 transition-colors hover:bg-white/80 dark:hover:bg-neutral-900/60">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
              {/* Left: TC Key + Title + Metadata */}
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-gray-400 dark:text-gray-500">
                    #{idx + 1}
                  </span>
                  <a
                    href={tcJiraUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    <span>{tc.key}</span>
                    <ExternalLink size={11} />
                  </a>
                  <StatusPill status={tc.status} />
                  {tc.file && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-gray-200/60 dark:bg-neutral-800 text-gray-600 dark:text-gray-400">
                      <FileCode2 size={11} />
                      {tc.file}
                    </span>
                  )}
                  {tc.runTag && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60">
                      {tc.runTag}
                    </span>
                  )}
                </div>

                <div className="text-xs sm:text-[13px] font-medium text-gray-800 dark:text-gray-200 leading-relaxed">
                  {tc.title || tc.name}
                </div>

                {/* Metadata row */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums pt-0.5">
                  {tc.durationMs > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      {formatDuration(tc.durationMs)}
                    </span>
                  )}

                  {tc.totalSteps > 0 && (
                    <span
                      className={
                        tc.passedSteps === tc.totalSteps && tc.totalSteps > 0
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : tc.status === 'Fail'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : ''
                      }
                    >
                      Actual: {tc.passedSteps}/{tc.totalSteps} bước Pass
                    </span>
                  )}

                  {pipelineUrl && (
                    <a
                      href={pipelineUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                    >
                      Pipeline #{tc.pipelineId}
                    </a>
                  )}

                  {commitUrl && (
                    <a
                      href={commitUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline font-mono"
                    >
                      Git {tc.gitSha.slice(0, 10)}
                    </a>
                  )}

                  {(tc.endedAt || tc.startedAt) && (
                    <span>Chạy lúc · {formatGmsDateTime(tc.endedAt || tc.startedAt)}</span>
                  )}
                </div>
              </div>

              {/* Right: Actions (Steps toggle, Video modal, Run single TC) */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasSteps && (
                  <button
                    type="button"
                    onClick={() => toggleSteps(tc.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
                  >
                    {isStepsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <span>Các bước ({tc.steps.length})</span>
                  </button>
                )}

                {hasVideo && (
                  <button
                    type="button"
                    onClick={() => onOpenVideo?.(cycle, tc)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/40 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-all cursor-pointer"
                  >
                    <Film size={13} />
                    <span>Video</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isCycleBlocked || isBusyThisCase}
                  onClick={() => onEnqueueCase?.(cycle.cycleKey, tc.key)}
                  title={
                    cycle.blockedReason
                      ? cycle.blockedReason
                      : `Chạy riêng test case ${tc.key} trên GitLab CI`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Play size={12} />
                  <span>{isBusyThisCase ? 'Đang gửi...' : 'Chạy lẻ TC'}</span>
                </button>
              </div>
            </div>

            {/* Expandable Step Results Table */}
            {isStepsOpen && hasSteps && (
              <div className="mt-3 rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-neutral-800/70 text-gray-600 dark:text-gray-300 border-b border-gray-200 dark:border-neutral-800">
                      <th className="py-2 px-3 w-12 font-semibold">#</th>
                      <th className="py-2 px-3 font-semibold">Hành động (Step Description)</th>
                      <th className="py-2 px-3 font-semibold">Kết quả mong đợi</th>
                      <th className="py-2 px-3 font-semibold">Kết quả thực tế (Actual CI)</th>
                      <th className="py-2 px-3 w-28 font-semibold text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                    {tc.steps.map((step, sIdx) => (
                      <tr
                        key={step.index ?? sIdx}
                        className={
                          step.status === 'Fail'
                            ? 'bg-red-50/40 dark:bg-red-950/20'
                            : 'hover:bg-gray-50/60 dark:hover:bg-neutral-800/40'
                        }
                      >
                        <td className="py-2 px-3 font-mono text-gray-400 align-top">
                          {(step.index ?? sIdx) + 1}
                        </td>
                        <td className="py-2 px-3 text-gray-800 dark:text-gray-200 align-top whitespace-pre-line">
                          {step.description || '—'}
                          {step.testData && (
                            <div className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 font-mono bg-gray-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded inline-block">
                              Data: {step.testData}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-gray-600 dark:text-gray-300 align-top whitespace-pre-line">
                          {step.expectedResult || '—'}
                        </td>
                        <td className="py-2 px-3 text-gray-700 dark:text-gray-300 align-top whitespace-pre-line">
                          {step.actualResult || '—'}
                        </td>
                        <td className="py-2 px-3 align-top text-center">
                          <StatusPill status={step.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

