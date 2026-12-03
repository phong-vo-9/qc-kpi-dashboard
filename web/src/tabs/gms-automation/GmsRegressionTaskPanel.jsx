import { useState } from 'react'
import {
  Plus,
  Link2,
  Play,
  RotateCw,
  FileBarChart2,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Loader2,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  Lock,
  Video,
  MessageSquareCheck,
  RefreshCw,
} from 'lucide-react'
import { formatGmsDateTime } from './gms-utils.js'

export default function GmsRegressionTaskPanel({
  regressionTasks = [],
  allCycles = [],
  busyTaskAction = null, // { taskId, action }
  onOpenCreateModal,
  onOpenLinkModal,
  onOpenEditModal,
  onOpenReportModal,
  onRunTaskBatch,
  onSyncTask,
  onRelinkCycles,
  onDeleteTask,
  onRunSingleCycle,
  onRunSingleCase,
  onOpenVideo,
}) {
  const [expandedTaskIds, setExpandedTaskIds] = useState(() => {
    const init = {}
    if (regressionTasks[0]?.id) init[regressionTasks[0].id] = true
    return init
  })

  const toggleExpand = (id) => {
    setExpandedTaskIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const isBusy = (taskId, action = null) => {
    if (!busyTaskAction || busyTaskAction.taskId !== taskId) return false
    if (!action) return true
    return busyTaskAction.action === action
  }

  return (
    <section className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
              Task Regression theo Sprint
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 tabular-nums">
              {regressionTasks.length} task
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Tạo Task Regression chuẩn GOP-4602 trên Jira, tự động gắn Test Cycle, chạy hàng loạt các module đã chọn (vẫn chạy tiếp khi có TC Fail), chạy lại TC lỗi và xác nhận gửi báo cáo tổng hợp lên Jira.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLinkModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs sm:text-[13px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
          >
            <Link2 size={14} />
            <span>Gắn Task Jira có sẵn</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
          >
            <Plus size={15} />
            <span>Tạo Task Regression mới</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {regressionTasks.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-dashed border-gray-300 dark:border-neutral-700 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <FileBarChart2 size={24} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
              Chưa có Task Regression nào trong danh sách
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Bấm <strong>Tạo Task Regression mới</strong> để tạo task trên Jira kèm Description theo các Regression Module đã chọn, hoặc gắn 1 task có sẵn (VD: GOP-4694).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Plus size={14} />
              <span>Tạo Task Regression mới</span>
            </button>
            <button
              type="button"
              onClick={onOpenLinkModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Link2 size={14} />
              <span>Gắn Task Jira có sẵn</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {regressionTasks.map((task) => {
            const isExpanded = Boolean(expandedTaskIds[task.id])
            const m = task.metrics || {}
            const passPct = m.totalCases > 0 ? (m.totalPass / m.totalCases) * 100 : 0
            const failPct = m.totalCases > 0 ? (m.totalFail / m.totalCases) * 100 : 0
            const blockedPct = m.totalCases > 0 ? (m.totalBlocked / m.totalCases) * 100 : 0
            const failedCases = task.failedCases || []
            const unlinkedCount = Math.max(0, (task.modules?.length || 0) - (task.linkedOkCount || 0))
            const commentsCount = (task.jiraComments || []).length

            return (
              <div
                key={task.id}
                className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs overflow-hidden"
              >
                {/* Task Top Summary Row */}
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3">
                    {/* Left info */}
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleExpand(task.id)}
                        className="mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-800 shrink-0 cursor-pointer"
                      >
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={task.jiraIssueUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-blue-600 text-white hover:bg-blue-700 shadow-2xs shrink-0"
                          >
                            <span>{task.issueKey}</span>
                            <ExternalLink size={10} />
                          </a>

                          <button
                            type="button"
                            onClick={() => toggleExpand(task.id)}
                            className="text-left font-bold text-sm sm:text-base text-gray-900 dark:text-gray-100 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            {task.summary}
                          </button>

                          {task.isRunning ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                              <Loader2 size={11} className="animate-spin" />
                              <span>
                                {task.batchProgress
                                  ? `Đang chạy (${task.batchProgress.doneJobs}/${task.batchProgress.totalJobs})`
                                  : `Đang chạy (${task.activeQueueCount} job)`}
                              </span>
                            </span>
                          ) : m.totalFail > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800">
                              <XCircle size={11} />
                              <span>{m.totalFail} TC Fail</span>
                            </span>
                          ) : m.totalCases > 0 && m.totalPass >= m.totalCases ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                              <CheckCircle2 size={11} />
                              <span>100% Pass</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600 border border-gray-200 dark:bg-neutral-800 dark:text-gray-400 dark:border-neutral-700">
                              <Clock size={11} />
                              <span>Sẵn sàng chạy</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                          {task.sprintName && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60 font-medium">
                              {task.sprintName}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300 font-medium">
                            {task.environment || 'Production'}
                          </span>
                          <span className="tabular-nums">
                            {m.totalModules || 0} module · {m.totalCases || 0} TC
                          </span>
                          <span>•</span>
                          <span className="tabular-nums">
                            Gắn Cycle Jira: <strong className={unlinkedCount === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{task.linkedOkCount || 0}/{m.totalModules || 0}</strong>
                          </span>
                          {commentsCount > 0 && (
                            <>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold">
                                <MessageSquareCheck size={12} />
                                Đã comment {commentsCount} lần
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pl-9 xl:pl-0 shrink-0">
                      <button
                        type="button"
                        disabled={task.isRunning || isBusy(task.id)}
                        onClick={() => onRunTaskBatch?.(task.id, { mode: 'all', continueOnFail: true })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy(task.id, 'run_all') ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Play size={13} />
                        )}
                        <span>Chạy {m.totalModules} module</span>
                      </button>

                      {failedCases.length > 0 && (
                        <button
                          type="button"
                          disabled={task.isRunning || isBusy(task.id)}
                          onClick={() =>
                            onRunTaskBatch?.(task.id, { mode: 'failed_cases', continueOnFail: true })
                          }
                          title="Chạy lại riêng các Test Case đang Fail/Blocked để cập nhật báo cáo cuối cùng"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy(task.id, 'run_failed_cases') ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <RefreshCw size={13} />
                          )}
                          <span>Chạy lại {failedCases.length} TC Fail</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenReportModal?.(task.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                      >
                        <FileBarChart2 size={13} />
                        <span>Báo cáo & Comment Jira</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy(task.id)}
                        onClick={() => onSyncTask?.(task.id)}
                        title="Đồng bộ lại kết quả mới nhất từ Jira Zephyr cho tất cả module trong task này"
                        className="p-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      >
                        <RotateCw size={14} className={isBusy(task.id, 'sync') ? 'animate-spin text-emerald-600' : ''} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenEditModal?.(task)}
                        title="Chỉnh sửa danh sách module / cập nhật Description Jira"
                        className="p-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTask?.(task)}
                        title="Gỡ khỏi danh sách theo dõi (không xóa issue trên Jira)"
                        className="p-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar & Summary Stats */}
                  <div className="pl-9 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {m.totalPass || 0} Pass
                        </span>
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          {m.totalFail || 0} Fail
                        </span>
                        {(m.totalBlocked || 0) > 0 && (
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            {m.totalBlocked} Blocked
                          </span>
                        )}
                        {(m.totalNotExecuted || 0) > 0 && (
                          <span className="text-gray-500 dark:text-gray-400">
                            {m.totalNotExecuted} Chưa chạy
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        {unlinkedCount > 0 && (
                          <button
                            type="button"
                            disabled={isBusy(task.id)}
                            onClick={() => onRelinkCycles?.(task.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            {isBusy(task.id, 'relink') ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <Link2 size={11} />
                            )}
                            <span>Thử gắn lại {unlinkedCount} cycle chưa link</span>
                          </button>
                        )}
                        <span className="font-bold text-gray-800 dark:text-gray-100">
                          Pass rate: {m.passRate ?? 0}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-gray-100 dark:bg-neutral-800 overflow-hidden flex">
                      {passPct > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${passPct}%` }}
                        />
                      )}
                      {failPct > 0 && (
                        <div
                          className="h-full bg-red-500 transition-all duration-300"
                          style={{ width: `${failPct}%` }}
                        />
                      )}
                      {blockedPct > 0 && (
                        <div
                          className="h-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${blockedPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expanded Section: Modules Table + Quick Rerun Failed Cases */}
                {isExpanded && (
                  <div className="border-t border-gray-100 dark:border-neutral-800 bg-gray-50/40 dark:bg-neutral-950/30 p-4 sm:p-5 space-y-4">
                    {/* Quick Rerun Failed Cases Box */}
                    {failedCases.length > 0 && (
                      <div className="rounded-xl border border-red-200/80 dark:border-red-900/60 bg-white dark:bg-neutral-900 overflow-hidden">
                        <div className="px-3.5 py-2 bg-red-50/70 dark:bg-red-950/40 border-b border-red-200/70 dark:border-red-900/50 flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-300">
                            <AlertTriangle size={13} />
                            Test Case Fail / Blocked ({failedCases.length}) — có thể chạy lại từng TC để cập nhật báo cáo cuối cùng
                          </span>
                        </div>
                        <div className="divide-y divide-gray-100 dark:divide-neutral-800">
                          {failedCases.map((fc) => {
                            const matchedCycle = allCycles.find((c) => c.cycleKey === fc.cycleKey)
                            const matchedTc = matchedCycle?.cases?.find((c) => c.key === fc.key)
                            return (
                              <div
                                key={`${fc.cycleKey}-${fc.key}`}
                                className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      fc.status === 'Fail'
                                        ? 'bg-red-600 text-white'
                                        : 'bg-amber-500 text-white'
                                    }`}
                                  >
                                    {fc.status}
                                  </span>
                                  <span className="font-mono font-bold text-gray-900 dark:text-gray-100">
                                    {fc.key}
                                  </span>
                                  <span className="text-gray-400">({fc.moduleName})</span>
                                  <span className="text-gray-700 dark:text-gray-300 truncate">
                                    {fc.title}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {fc.executionId && matchedCycle && matchedTc && onOpenVideo && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenVideo(matchedCycle, matchedTc)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-neutral-800 text-[11px] font-medium cursor-pointer"
                                    >
                                      <Video size={11} />
                                      <span>Video</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onRunSingleCase?.(fc.cycleKey, fc.key)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    <Play size={11} />
                                    <span>Chạy lại TC</span>
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Modules List */}
                    <div className="rounded-xl border border-gray-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-gray-50/90 dark:bg-neutral-800/60 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-neutral-800">
                          <tr>
                            <th className="py-2 px-3 font-semibold">#</th>
                            <th className="py-2 px-3 font-semibold">Cycle</th>
                            <th className="py-2 px-3 font-semibold">Regression Module</th>
                            <th className="py-2 px-3 font-semibold">Gắn Jira</th>
                            <th className="py-2 px-3 font-semibold text-center">Kết quả mới nhất</th>
                            <th className="py-2 px-3 font-semibold text-right">Pipeline / Thời gian</th>
                            <th className="py-2 px-3 font-semibold text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-neutral-800/70">
                          {(task.modules || []).map((mod, idx) => {
                            const isModRunning = Boolean(mod.activeQueueItem)
                            return (
                              <tr
                                key={mod.cycleKey}
                                className="hover:bg-gray-50/60 dark:hover:bg-neutral-800/40"
                              >
                                <td className="py-2.5 px-3 text-gray-400 tabular-nums">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <a
                                    href={mod.jiraCycleUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                                  >
                                    <span>{mod.cycleKey}</span>
                                    <ExternalLink size={10} />
                                  </a>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                                      {mod.displayName}
                                    </span>
                                    {mod.isLocked && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                                        <Lock size={9} /> Khóa
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  {mod.linkStatus?.ok ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                                      <CheckCircle2 size={10} /> Đã gắn
                                    </span>
                                  ) : (
                                    <span
                                      title={mod.linkStatus?.error || 'Chưa gắn traceLink trên Zephyr'}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                    >
                                      <AlertTriangle size={10} /> Trong mô tả
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center tabular-nums">
                                  {isModRunning ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                                      <Loader2 size={11} className="animate-spin" />
                                      {mod.activeQueueItem.status === 'running' ? 'Đang chạy...' : 'Trong hàng chờ'}
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center gap-1.5 font-semibold">
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        {mod.passCount}/{mod.totalCases} Pass
                                      </span>
                                      {mod.failCount > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 text-[11px]">
                                          {mod.failCount} Fail
                                        </span>
                                      )}
                                      {mod.blockedCount > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 text-[11px]">
                                          {mod.blockedCount} Blocked
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right tabular-nums text-[11px] text-gray-500 dark:text-gray-400">
                                  {mod.pipelineId && mod.pipelineUrl ? (
                                    <a
                                      href={mod.pipelineUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-blue-600 dark:text-blue-400 hover:underline font-mono mr-1.5"
                                    >
                                      #{mod.pipelineId}
                                    </a>
                                  ) : null}
                                  <span>{formatGmsDateTime(mod.latestRunAt)}</span>
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    disabled={mod.isLocked || isModRunning}
                                    onClick={() => onRunSingleCycle?.(mod.cycleKey)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                                  >
                                    <Play size={11} />
                                    <span>Chạy module</span>
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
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
