/**
 * Utility functions for handling Dev / Assignee names, color themes, and statistics.
 */

/**
 * Check if the assignee is a QC person (e.g. Nguyễn Phú Thành) to exclude from Dev panels.
 */
export function isExcludedDev(fullName) {
  if (!fullName) return false
  const lower = String(fullName).toLowerCase()
  return (
    lower.includes('nguyễn phú thành') ||
    lower.includes('nguyen phu thanh') ||
    lower.includes('phú thành') ||
    lower.includes('phuthanh') ||
    (lower.includes('thành') && lower.includes('qc'))
  )
}

/**
 * Extract clean full name for Dev (e.g. "Lê Tú (IT)" -> "Lê Tú", "Nguyen Anh Khoa" -> "Nguyễn Anh Khoa").
 */
export function getDevDisplayName(fullName) {
  if (!fullName || typeof fullName !== 'string') return 'Chưa gán'
  // Remove content in parentheses like (IT), (QC), (Dev)
  let clean = fullName.replace(/\s*\([^)]*\)/g, '').trim()
  if (!clean) return 'Chưa gán'
  const lower = clean.toLowerCase()
  if (lower === 'nguyen anh khoa') return 'Nguyễn Anh Khoa'
  if (lower === 'le tu') return 'Lê Tú'
  if (lower === 'pham xuan phuc') return 'Phạm Xuân Phúc'
  if (lower === 'ly the minh') return 'Lý Thế Minh'
  return clean
}

/**
 * Extract short name from full displayName (saving UI space).
 * E.g.:
 * - "Phạm Xuân Phúc" -> "Phúc"
 * - "Lê Tú (IT)" -> "Tú"
 * - "Nguyen Anh Khoa" -> "Khoa"
 * - "Lý Thế Minh" -> "Minh"
 * - "" / null / undefined -> "—"
 */
export function getDevShortName(fullName) {
  if (!fullName || typeof fullName !== 'string') return '—'
  const clean = fullName.replace(/\s*\([^)]*\)/g, '').trim()
  if (!clean) return '—'
  const parts = clean.split(/\s+/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : fullName
}

/**
 * Color themes for Devs (Phúc, Tú, Khoa, Minh,...)
 */
export const DEV_THEMES = {
  phuc: {
    key: 'phuc',
    name: 'Phúc',
    fullName: 'Phạm Xuân Phúc',
    badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
    accentBorder: 'border-l-indigo-500 dark:border-l-indigo-400',
    avatarBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-300',
    cardBorder: 'border-indigo-100 dark:border-neutral-800 hover:border-indigo-300 dark:hover:border-indigo-500/50',
    cardSelected: 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-500/20 shadow-sm',
    statPill: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  },
  tu: {
    key: 'tu',
    name: 'Tú',
    fullName: 'Lê Tú',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30',
    dot: 'bg-amber-500 dark:bg-amber-400',
    accentBorder: 'border-l-amber-500 dark:border-l-amber-400',
    avatarBg: 'bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-300',
    cardBorder: 'border-amber-100 dark:border-neutral-800 hover:border-amber-300 dark:hover:border-amber-500/50',
    cardSelected: 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-500 dark:border-amber-400 ring-2 ring-amber-500/20 shadow-sm',
    statPill: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  },
  khoa: {
    key: 'khoa',
    name: 'Khoa',
    fullName: 'Nguyễn Anh Khoa',
    badge: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    accentBorder: 'border-l-emerald-500 dark:border-l-emerald-400',
    avatarBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-300',
    cardBorder: 'border-emerald-100 dark:border-neutral-800 hover:border-emerald-300 dark:hover:border-emerald-500/50',
    cardSelected: 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/20 shadow-sm',
    statPill: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  minh: {
    key: 'minh',
    name: 'Minh',
    fullName: 'Lý Thế Minh',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30',
    dot: 'bg-sky-500 dark:bg-sky-400',
    accentBorder: 'border-l-sky-500 dark:border-l-sky-400',
    avatarBg: 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300',
    cardBorder: 'border-sky-100 dark:border-neutral-800 hover:border-sky-300 dark:hover:border-sky-500/50',
    cardSelected: 'bg-sky-50/60 dark:bg-sky-950/30 border-sky-500 dark:border-sky-400 ring-2 ring-sky-500/20 shadow-sm',
    statPill: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  },
  default: {
    key: 'default',
    badge: 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300 border border-slate-200/80 dark:border-neutral-700',
    dot: 'bg-slate-400 dark:bg-neutral-500',
    accentBorder: 'border-l-slate-400 dark:border-l-neutral-600',
    avatarBg: 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-gray-300',
    cardBorder: 'border-gray-200/80 dark:border-neutral-800 hover:border-gray-300 dark:hover:border-neutral-700',
    cardSelected: 'bg-gray-100/70 dark:bg-neutral-800/80 border-gray-400 dark:border-neutral-500 ring-2 ring-gray-400/20 shadow-sm',
    statPill: 'bg-gray-100 text-gray-700 dark:bg-neutral-800 dark:text-gray-300',
  },
}

export function getDevTheme(fullName) {
  if (!fullName || typeof fullName !== 'string') return DEV_THEMES.default
  const lower = fullName.toLowerCase()
  if (lower.includes('phúc') || lower.includes('phuc')) return DEV_THEMES.phuc
  if (lower.includes('tú') || lower.includes('tu')) return DEV_THEMES.tu
  if (lower.includes('khoa')) return DEV_THEMES.khoa
  if (lower.includes('minh')) return DEV_THEMES.minh
  return DEV_THEMES.default
}
