// Format ISO date to match screenshot: "06:07:06 11/11/26" or "09:51:20 1/11/26"
export function formatGmsDateTime(isoString) {
  if (!isoString) return '—'
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return '—'

  // Convert to GMT+7 (Asia/Ho_Chi_Minh)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: 'numeric',
    month: 'numeric',
    year: '2-digit',
    hour12: false,
  }).formatToParts(d)

  const map = {}
  for (const p of parts) {
    map[p.type] = p.value
  }

  const time = `${map.hour || '00'}:${map.minute || '00'}:${map.second || '00'}`
  const date = `${map.day || '1'}/${map.month || '1'}/${map.year || '26'}`
  return `${time} ${date}`
}

export function formatDuration(ms) {
  const n = Number(ms) || 0
  if (n <= 0) return '—'
  const sec = n / 1000
  if (sec < 60) return `${sec.toFixed(1)}s`
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}p ${s}s`
}

export function formatFileSize(bytes) {
  const b = Number(bytes) || 0
  if (b <= 0) return ''
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`
  return `${(b / (1024 * 1024)).toFixed(1)} MB`
}

