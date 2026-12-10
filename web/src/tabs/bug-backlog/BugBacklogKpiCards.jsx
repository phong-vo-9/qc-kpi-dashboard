import {
  Bug, ShieldAlert, Clock3, Activity, TrendingUp, Flame, ExternalLink, ClipboardCheck,
} from 'lucide-react'
import { buildGmsOpenBugsJql, buildJiraSearchUrl, REVIEWED_OPEN_LABEL } from './bug-backlog-utils.js'

function KpiTile({
  label,
  value,
  subtitle,
  icon: Icon,
  iconTone,
  jiraUrl,
  active = false,
  highlight = false,
  onClick,
  tooltip,
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.() } }}
      title={tooltip}
      className={`group relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all cursor-pointer select-none ${
        active
          ? 'border-blue-500 bg-blue-50/40 ring-2 ring-blue-500/20 shadow-sm dark:border-blue-400 dark:bg-blue-500/10'
          : highlight
            ? 'border-emerald-200/90 bg-white shadow-sm hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-emerald-500/30 dark:bg-neutral-900 dark:hover:border-emerald-500/50'
            : 'border-gray-200/90 bg-white shadow-2xs hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 leading-tight">
          {label}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${iconTone}`}>
            <Icon size={15} strokeWidth={2.2} />
          </span>
          {jiraUrl && (
            <a
              href={jiraUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Mở danh sách tương ứng trên Jira"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-gray-300 hover:bg-gray-100 hover:text-blue-600 dark:text-neutral-600 dark:hover:bg-neutral-800 dark:hover:text-blue-400 transition-colors"
            >
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <div className="mt-2.5 text-2xl sm:text-[28px] font-bold tracking-tight text-gray-900 dark:text-gray-50 tabular-nums leading-none">
        {value}
      </div>

      <div className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 truncate" title={subtitle}>
        {subtitle}
      </div>
    </div>
  )
}

export default function BugBacklogKpiCards({
  stats,
  activeFilters,
  onSelectAllOpen,
  onToggleReviewedOpen,
  onToggleHighSeverity,
  onToggleTodo,
  onToggleInProgressGroup,
  onToggleRecent,
  onToggleQcPush,
}) {
  const {
    totalOpen,
    backlogSprintCount,
    activeSprintCount,
    reviewedOpenCount,
    unreviewedOpenCount,
    criticalCount,
    majorCount,
    highSeverityCount,
    todoCount,
    inProgressCount,
    readyAndTestingCount,
    inProgressGroupCount,
    recentCount,
    qcPushCount,
  } = stats

  const pct = (n) => (totalOpen > 0 ? Math.round((n / totalOpen) * 100) : 0)

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
      <KpiTile
        label="Bug đang mở"
        value={totalOpen}
        subtitle={`${backlogSprintCount} backlog · ${activeSprintCount} sprint`}
        icon={Bug}
        iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql())}
        highlight
        onClick={onSelectAllOpen}
        tooltip="Tổng toàn bộ bug đang open của GMS (click để xem tất cả)"
      />

      <KpiTile
        label="Đã review (còn lỗi)"
        value={reviewedOpenCount}
        subtitle={`${pct(reviewedOpenCount)}% · ${unreviewedOpenCount} chưa review`}
        icon={ClipboardCheck}
        iconTone="bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql(`labels = "${REVIEWED_OPEN_LABEL}"`))}
        active={activeFilters.reviewedFilter === 'reviewed'}
        onClick={onToggleReviewedOpen}
        tooltip={`Bug đã review và vẫn còn lỗi (label ${REVIEWED_OPEN_LABEL}) — Click để lọc`}
      />

      <KpiTile
        label="Critical & Major"
        value={highSeverityCount}
        subtitle={`${criticalCount} Critical · ${majorCount} Major (${pct(highSeverityCount)}%)`}
        icon={ShieldAlert}
        iconTone="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql('Severity in (Critical, Major)'))}
        active={activeFilters.highSeverityOnly}
        onClick={onToggleHighSeverity}
        tooltip="Click để lọc các bug Critical và Major"
      />

      <KpiTile
        label="Chưa xử lý (Todo)"
        value={todoCount}
        subtitle={`Chiếm ${pct(todoCount)}% tổng bug open`}
        icon={Clock3}
        iconTone="bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-gray-300"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql('status = "Todo"'))}
        active={activeFilters.statusFilter === 'Todo'}
        onClick={onToggleTodo}
        tooltip="Click để lọc bug ở trạng thái Todo"
      />

      <KpiTile
        label="Đang xử lý"
        value={inProgressGroupCount}
        subtitle={`${inProgressCount} In Prog · ${readyAndTestingCount} Test`}
        icon={Activity}
        iconTone="bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql('status in ("In Progress", "Ready to Test", "Testing")'))}
        active={activeFilters.statusFilter === '__in_progress_group__'}
        onClick={onToggleInProgressGroup}
        tooltip="Click để lọc bug In Progress / Ready to Test / Testing"
      />

      <KpiTile
        label="Bug mới (14 ngày)"
        value={recentCount}
        subtitle="Tạo mới trong 14 ngày qua"
        icon={TrendingUp}
        iconTone="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql('created >= -14d'))}
        active={activeFilters.recentOnly}
        onClick={onToggleRecent}
        tooltip="Click để lọc bug open mới tạo trong 14 ngày gần đây"
      />

      <KpiTile
        label="QC Push"
        value={qcPushCount}
        subtitle="QC đề xuất ưu tiên xử lý"
        icon={Flame}
        iconTone="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
        jiraUrl={buildJiraSearchUrl(buildGmsOpenBugsJql('labels = "QC-Push"'))}
        active={activeFilters.qcPushOnly}
        onClick={onToggleQcPush}
        tooltip="Click để lọc các bug gắn nhãn QC-Push"
      />
    </div>
  )
}
