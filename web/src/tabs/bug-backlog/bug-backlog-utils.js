const JIRA_BASE = 'https://jira.vexere.net'

export const EXCLUDED_OPEN_STATUS_KEYS = new Set([
  'done',
  'released',
  'not reproducible',
  "won't do",
])

export const OPEN_BUG_STATUS_BUCKETS = ['Todo', 'In Progress', 'Ready to Test', 'Testing']

export const SEVERITY_ORDER = ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None']

export const SEVERITY_LABELS = {
  Critical: 'Critical',
  Major: 'Major',
  Moderate: 'Moderate',
  Minor: 'Minor',
  Low: 'Low',
  None: 'Chưa phân loại',
}

export const SEVERITY_COLORS = {
  Critical: '#dc2626',
  Major: '#f97316',
  Moderate: '#eab308',
  Minor: '#0ea5e9',
  Low: '#64748b',
  None: '#94a3b8',
}

export const EPIC_PALETTE = [
  '#dc2626', '#d97706', '#65a30d', '#10b981', '#06b6d4',
  '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#0d9488',
  '#4f46e5', '#c026d3', '#16a34a', '#0284c7', '#9333ea',
  '#e11d48',
]

export function isOpenGmsBug(bug) {
  if (!bug || bug.type !== 'Bug') return false
  const st = String(bug.status || '').trim().toLowerCase()
  return !EXCLUDED_OPEN_STATUS_KEYS.has(st)
}

export const REVIEWED_OPEN_LABEL = 'ThanhCheckBugTon'

export function isReviewedOpenBug(bug) {
  if (!bug) return false
  let labels = []
  if (Array.isArray(bug.labels)) {
    labels = bug.labels
  } else if (typeof bug.labels === 'string') {
    try { labels = JSON.parse(bug.labels || '[]') } catch { labels = [] }
  }
  return labels.some((l) => String(l || '').trim().toLowerCase() === REVIEWED_OPEN_LABEL.toLowerCase())
}

export function isInBacklogSprint(bug) {
  const s = String(bug?.sprint || '').trim()
  if (!s) return true
  return /bug\s*backlog/i.test(s)
}

export function isInActiveSprint(bug) {
  const s = String(bug?.sprint || '').trim()
  if (!s) return false
  return !/bug\s*backlog/i.test(s)
}

export function isCreatedWithinDays(bug, days = 14) {
  if (!bug?.created) return false
  const ts = new Date(bug.created).getTime()
  if (Number.isNaN(ts)) return false
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  return ts >= cutoff
}

export function buildGmsOpenBugsJql(extraClause = '') {
  const base = 'project = "GOP" AND issuetype = Bug AND status not in ("Done", "Released", "Not Reproducible", "Won\'t Do")'
  return `${base}${extraClause ? ` AND ${extraClause}` : ''} ORDER BY updated DESC`
}

export function buildJiraSearchUrl(jql) {
  return `${JIRA_BASE}/issues/?jql=${encodeURIComponent(jql)}`
}

export const severityRank = (sev) => {
  const s = String(sev || '').toLowerCase().trim()
  if (s === 'critical') return 0
  if (s === 'major') return 1
  if (s === 'moderate') return 2
  if (s === 'minor') return 3
  if (s === 'low') return 4
  if (s === 'none') return 5
  return 6
}

export const severityBadgeStyle = (sev) => {
  const s = String(sev || '').toLowerCase().trim()
  if (s === 'critical') {
    return 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 border border-red-200 dark:border-red-500/30'
  }
  if (s === 'major') {
    return 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30'
  }
  if (s === 'moderate') {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
  }
  if (s === 'minor') {
    return 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
  }
  if (s === 'low') {
    return 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300 border border-slate-200 dark:border-neutral-700'
  }
  return 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-gray-400 border border-gray-200 dark:border-neutral-700'
}

export const priorityRank = (priority) => {
  const p = String(priority || '').toLowerCase()
  if (p.includes('highest') || p === 'p1' || p.includes('blocker') || p.includes('critical')) return 0
  if (p.includes('high') || p === 'p2' || p.includes('major')) return 1
  if (p.includes('medium') || p === 'p3' || p.includes('normal')) return 2
  return 3
}

export const storyPointsOf = (bug) => {
  const value = Number(bug?.storyPoints ?? bug?.storypoints ?? bug?.storyPoint ?? 0)
  return Number.isFinite(value) ? value : 0
}

export const formatDateDMY = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export const formatSyncTime = (isoStr) => {
  if (!isoStr) return ''
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  return `${hh}:${mm} · ${dd}/${mo}`
}

export const toTime = (dateStr) => {
  if (!dateStr) return Number.POSITIVE_INFINITY
  const ts = new Date(dateStr).getTime()
  return Number.isNaN(ts) ? Number.POSITIVE_INFINITY : ts
}

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
})[character])
