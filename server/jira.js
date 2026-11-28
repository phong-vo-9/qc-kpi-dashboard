// Fetch QC tasks from Jira Server / Data Center (REST API v2).
// Read-only. Supports basic auth (user + pass) or a Personal Access Token.

const STATUSES = ['Todo', 'In Progress', 'Ready to Test', 'Testing', 'Done', 'Released']
const BUG_BACKLOG_EXCLUDED_STATUSES = ['Not Reproducible', "Won't Do", 'Released']

const FIELDS = [
  'summary', 'status', 'priority', 'assignee', 'labels', 'components', 'project',
  'created', 'updated', 'duedate', 'subtasks', 'customfield_10503', 'customfield_13212',
  'customfield_10109', 'customfield_10107', 'issuetype', 'reporter', 'issuelinks', 'customfield_11204',
  'customfield_10500', 'customfield_10403', 'worklog', 'customfield_10103', 'customfield_11215',
]

const ENVIRONMENT_ORDER = ['Dev', 'UAT', 'Canary', 'Staging', 'Production']

function env() {
  return {
    url: (process.env.JIRA_URL || 'https://jira.vexere.net').replace(/\/$/, ''),
    user: process.env.JIRA_USER,
    pass: process.env.JIRA_PASS,
    token: process.env.JIRA_TOKEN,
    project: process.env.JIRA_PROJECT || 'GOP',
    qcName: process.env.JIRA_QC_NAME || 'Nguyễn Phú Thành',
  }
}

function authHeader(e) {
  if (e.token) return `Bearer ${e.token}`
  if (e.user && e.pass) return `Basic ${Buffer.from(`${e.user}:${e.pass}`).toString('base64')}`
  throw new Error('Thiếu thông tin đăng nhập Jira. Hãy đặt JIRA_USER + JIRA_PASS (hoặc JIRA_TOKEN) trong file .env')
}

function buildJql(project) {
  const statuses = STATUSES.map((s) => `"${s}"`).join(', ')
  return `project = "${project}" AND issuetype in (Task, Bug, Support) AND status in (${statuses}) ORDER BY created DESC`
}

function buildBugBacklogJql(project, sprintName = 'Bug Backlog') {
  const excluded = BUG_BACKLOG_EXCLUDED_STATUSES.map((s) => `"${s}"`).join(', ')
  return `project = "${project}" AND issuetype = Bug AND (sprint = "${sprintName}" OR sprint is EMPTY) AND status not in (${excluded}) ORDER BY updated DESC`
}

export function parseSprint(sprintFieldVal) {
  if (!sprintFieldVal) return ''
  const arr = Array.isArray(sprintFieldVal) ? sprintFieldVal : [sprintFieldVal]
  for (let i = arr.length - 1; i >= 0; i--) {
    const s = arr[i]
    if (typeof s === 'string') {
      const match = /name=([^,\]]+)/.exec(s)
      if (match) return match[1].trim()
    } else if (s && typeof s === 'object' && s.name) {
      return s.name
    }
  }
  return ''
}

function parseNumberField(value) {
  if (value == null) return 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'string') return Number(value) || 0
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseNumberField(item)
      if (parsed) return parsed
    }
    return 0
  }
  if (typeof value === 'object') {
    return parseNumberField(value.value ?? value.customfieldvalue ?? value.customfieldvalues)
  }
  return 0
}

function parseTextField(value) {
  if (value == null) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim()
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseTextField(item)
      if (parsed) return parsed
    }
    return ''
  }
  if (typeof value === 'object') {
    return parseTextField(
      value.value ??
      value.name ??
      value.customfieldvalue ??
      value.customfieldvalues ??
      value.key ??
      ''
    )
  }
  return ''
}

function normalizeStatusText(value) {
  return parseTextField(value).toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()
}

function normalizeEnvironment(value) {
  const raw = parseTextField(value)
  if (!raw) return ''
  const match = ENVIRONMENT_ORDER.find((env) => env.toLowerCase() === raw.toLowerCase())
  return match || raw
}

function calculateQcLoggedSeconds(worklogs = [], qcIdentifier = '') {
  const q = (qcIdentifier || '').toLowerCase()
  let total = 0
  for (const w of worklogs) {
    const authorName = (w.author?.name || '').toLowerCase()
    const authorEmail = (w.author?.emailAddress || '').toLowerCase()
    const authorDisplayName = (w.author?.displayName || '').toLowerCase()
    const matches = !q ||
      authorName.includes(q) || q.includes(authorName) ||
      authorEmail.includes(q) || q.includes(authorEmail) ||
      authorDisplayName.includes(q) || q.includes(authorDisplayName) ||
      authorDisplayName.includes('nguyễn phú thành') ||
      authorName.includes('phuthanh')
    if (matches) {
      total += Number(w.timeSpentSeconds) || 0
    }
  }
  return total
}

async function fetchTempoAllocationsMap(e, headers) {
  try {
    const currentYear = new Date().getFullYear()
    const startDate = `${currentYear}-01-01`
    const endDate = `${currentYear}-12-31`
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 35000)

    const res = await fetch(
      `${e.url}/rest/tempo-planning/1/allocation?startDate=${startDate}&endDate=${endDate}`,
      { headers, signal: controller.signal }
    )
    clearTimeout(timeout)
    if (!res.ok) return {}

    const list = await res.json()
    if (!Array.isArray(list)) return {}

    const q = (e.qcName || e.user || '').toLowerCase()
    const map = {}
    for (const item of list) {
      const aUserKey = (item.assignee?.userKey || '').toLowerCase()
      const aKey = (item.assignee?.key || '').toLowerCase()
      const matches = !q ||
        aKey.includes(q) || q.includes(aKey) ||
        aUserKey.includes(q) ||
        aKey.includes('phuthanh') ||
        aUserKey === 'jirauser14615'

      if (matches) {
        const key = item.planItem?.key
        const id = item.planItem?.id
        const sec = Number(item.seconds) || 0
        if (key) map[key] = (map[key] || 0) + sec
        if (id) map[id] = (map[id] || 0) + sec
      }
    }
    return map
  } catch (err) {
    console.error('Không thể lấy danh sách Tempo allocations:', err.message)
    return {}
  }
}

export async function fetchTempoAllocations(startDate, endDate, workerOverride) {
  const e = env()
  const worker = (workerOverride || process.env.JIRA_USER_KEY || 'JIRAUSER14615').toLowerCase()
  const q = (e.qcName || e.user || '').toLowerCase()
  const headers = {
    Authorization: authHeader(e),
    Accept: 'application/json',
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 35000)
  try {
    const res = await fetch(
      `${e.url}/rest/tempo-planning/1/allocation?startDate=${startDate}&endDate=${endDate}`,
      { headers, signal: controller.signal }
    )
    clearTimeout(timeout)
    if (!res.ok) return []
    const list = await res.json()
    if (!Array.isArray(list)) return []

    return list.filter((item) => {
      const aUserKey = (item.assignee?.userKey || '').toLowerCase()
      const aKey = (item.assignee?.key || '').toLowerCase()
      return (
        aUserKey === worker ||
        aKey === worker ||
        aKey.includes('phuthanh') ||
        aUserKey.includes('phuthanh') ||
        (q && (aKey.includes(q) || aUserKey.includes(q)))
      )
    })
  } catch (err) {
    clearTimeout(timeout)
    console.error('Không thể lấy danh sách Tempo allocations:', err.message)
    return []
  }
}

export async function fetchTempoWorklogs(from, to, workerOverride) {
  const e = env()
  const worker = workerOverride || process.env.JIRA_USER_KEY || 'JIRAUSER14615'
  const headers = {
    Authorization: authHeader(e),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20000)
  try {
    const res = await fetch(`${e.url}/rest/tempo-timesheets/4/worklogs/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        worker: [worker],
        from,
        to,
      }),
      signal: controller.signal,
    })
    clearTimeout(timeout)
    if (!res.ok) {
      const text = await res.text()
      console.error(`Lỗi lấy Tempo worklogs ${res.status}:`, text.slice(0, 200))
      return []
    }
    const data = await res.json()
    return Array.isArray(data) ? data : []
  } catch (err) {
    clearTimeout(timeout)
    console.error('Không thể lấy danh sách Tempo worklogs:', err.message)
    return []
  }
}

function normalize(issue, subtasksMap = {}, qcAllocMap = {}, qcIdentifier = '', epicMap = {}) {
  const f = issue.fields || {}
  const qc = f.customfield_10503
  const links = f.issuelinks || []
  const linkedTask = links.map((l) => (l.inwardIssue || l.outwardIssue)?.key).filter(Boolean)[0] || ''
  const worklogs = f.worklog?.worklogs || []
  const loggedSeconds = calculateQcLoggedSeconds(worklogs, qcIdentifier)
  const planSeconds = qcAllocMap[issue.key] ?? (issue.id ? qcAllocMap[issue.id] : 0) ?? 0
  const epic = parseTextField(f.customfield_10103)
  const epicName = (epic && epicMap[epic]) ? epicMap[epic] : (epic || '')
  const severity = parseTextField(f.customfield_11215)

  return {
    key: issue.key,
    summary: f.summary || '',
    status: f.status?.name || '',
    priority: f.priority?.name || '',
    assignee: f.assignee?.displayName || '',
    assignedQC: qc?.displayName || qc?.name || '',
    qcWeight: Number(f.customfield_13212) || 0,
    storyPoints: parseNumberField(f.customfield_10109),
    environment: normalizeEnvironment(f.customfield_10500 ?? f.customfield_10403),
    labels: f.labels || [],
    project: f.project?.key || '',
    component: (f.components || []).map((c) => c.name).join(', '),
    created: f.created || null,
    updated: f.updated || null,
    duedate: f.duedate || null,
    bugCount: subtasksMap[issue.key] || 0,
    sprint: parseSprint(f.customfield_10107),
    type: f.issuetype?.name || 'Task',
    enddate: f.customfield_11204 || null,
    reporter: f.reporter?.displayName || '',
    linkedTask,
    planSeconds,
    loggedSeconds,
    epic,
    epicName,
    severity,
  }
}

function isWonTDoIssue(issue) {
  const f = issue.fields || {}
  return [f.status?.name, f.resolution?.name, f.resolution].some((value) => normalizeStatusText(value) === "won't do")
}

async function fetchSubtasksMap(project, e, headers) {
  const jql = `project = "${project}" AND reporter = "${e.qcName}"`
  const subtasksMap = {}
  let startAt = 0
  const maxResults = 100

  while (true) {
    const res = await fetch(`${e.url}/rest/api/2/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jql,
        fields: ['parent', 'status', 'resolution'],
        startAt,
        maxResults,
      }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Jira subtasks fetch error ${res.status}: ${text.slice(0, 300)}`)
    }
    const data = await res.json()
    for (const issue of data.issues || []) {
      const parentKey = issue.fields?.parent?.key
      if (parentKey && !isWonTDoIssue(issue)) {
        subtasksMap[parentKey] = (subtasksMap[parentKey] || 0) + 1
      }
    }
    startAt += maxResults
    if (startAt >= (data.total || 0)) break
  }
  return subtasksMap
}

async function fetchEpicNamesMap(epicKeys, e, headers) {
  const uniqueKeys = Array.from(new Set(epicKeys.filter(Boolean)))
  if (!uniqueKeys.length) return {}
  const map = {}
  for (let i = 0; i < uniqueKeys.length; i += 50) {
    const chunk = uniqueKeys.slice(i, i + 50)
    const jql = `key in (${chunk.join(',')})`
    try {
      const res = await fetch(`${e.url}/rest/api/2/search`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jql, fields: ['key', 'summary', 'customfield_10105'], maxResults: 100 }),
      })
      if (res.ok) {
        const data = await res.json()
        for (const issue of data.issues || []) {
          const epicNameVal = parseTextField(issue.fields?.customfield_10105)
          const summaryVal = parseTextField(issue.fields?.summary)
          const name = (epicNameVal && epicNameVal.length > 3 && epicNameVal.toLowerCase() !== 'gms')
            ? epicNameVal
            : (summaryVal || epicNameVal || issue.key)
          map[issue.key] = name
        }
      }
    } catch (err) {
      console.error('Lỗi khi fetch epic names:', err.message)
    }
  }
  return map
}

async function fetchIssuesByJql(jql, headers, subtasksMap = {}, qcAllocMap = {}, qcIdentifier = "") {
  const e = env()
  const rawIssues = []
  let startAt = 0
  const maxResults = 100

  while (true) {
    const res = await fetch(`${e.url}/rest/api/2/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jql, fields: FIELDS, startAt, maxResults }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Jira ${res.status}: ${text.slice(0, 300)}`)
    }
    const data = await res.json()

    for (const issue of data.issues || []) {
      rawIssues.push(issue)
    }

    startAt += maxResults
    if (startAt >= (data.total || 0)) break
  }

  const epicKeys = rawIssues.map((iss) => parseTextField(iss.fields?.customfield_10103)).filter(Boolean)
  const epicMap = await fetchEpicNamesMap(epicKeys, e, headers)

  return rawIssues.map((issue) => normalize(issue, subtasksMap, qcAllocMap, qcIdentifier, epicMap))
}

/**
 * Fetch the currently ACTIVE sprint for a project from Jira Agile API.
 * Only returns sprints with state=active (i.e. today is within the sprint window).
 * Returns null if unavailable.
 */
export async function fetchActiveSprint(projectKey) {
  const e = env()
  const headers = {
    Authorization: authHeader(e),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  try {
    // 1. Find boards for this project
    const boardRes = await fetch(
      `${e.url}/rest/agile/1.0/board?projectKeyOrId=${encodeURIComponent(projectKey)}&maxResults=50`,
      { headers }
    )
    if (!boardRes.ok) return null
    const boardData = await boardRes.json()
    const boards = boardData.values || []
    if (!boards.length) return null

    // 2. Only look for state=active sprints — never future or closed
    for (const board of boards) {
      const sprintRes = await fetch(
        `${e.url}/rest/agile/1.0/board/${board.id}/sprint?state=active&maxResults=10`,
        { headers }
      )
      if (!sprintRes.ok) continue
      const sprintData = await sprintRes.json()
      const found = (sprintData.values || [])[0] // take the first active sprint
      if (found) {
        return {
          id: found.id,
          name: found.name,
          state: found.state,           // will be 'active'
          startDate: found.startDate || null,
          endDate: found.endDate || null,
          completeDate: found.completeDate || null,
          goal: found.goal || '',
          boardName: board.name,
        }
      }
    }
    return null
  } catch {
    return null
  }
}

export async function fetchTasks(projectOverride) {
  const e = env()
  const project = projectOverride || e.project
  const jql = buildJql(project)
  const headers = {
    Authorization: authHeader(e),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  let subtasksMap = {}
  try {
    subtasksMap = await fetchSubtasksMap(project, e, headers)
  } catch (err) {
    console.error('Không thể lấy danh sách bug subtasks:', err.message)
  }

  let qcAllocMap = {}
  try {
    qcAllocMap = await fetchTempoAllocationsMap(e, headers)
  } catch (err) {
    console.error('Không thể lấy danh sách Tempo allocations:', err.message)
  }

  const rawIssues = []
  let startAt = 0
  const maxResults = 100

  while (true) {
    const res = await fetch(`${e.url}/rest/api/2/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jql, fields: FIELDS, startAt, maxResults }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Jira ${res.status}: ${text.slice(0, 300)}`)
    }
    const data = await res.json()

    for (const issue of data.issues || []) {
      // Filter strictly by Assigned QC (customfield_10503) only.
      // We do NOT fall back to assignee — that field represents who does the work,
      // not who did QC. Falling back caused tasks like AW-177 (where the developer
      // happened to share the QC's name as assignee) to appear incorrectly.
      const qc = issue.fields?.customfield_10503
      if (e.qcName) {
        const queryName = e.qcName.toLowerCase()
        let matches = false

        if (qc) {
          if (typeof qc === 'string') {
            // Some Jira Server instances return the field as a plain email string
            matches = qc.toLowerCase().includes(queryName) || queryName.includes(qc.toLowerCase())
          } else if (typeof qc === 'object') {
            // Normal user object: {displayName, name, emailAddress}
            const qcDisplayName = (qc.displayName || '').toLowerCase()
            const qcUsername = (qc.name || '').toLowerCase()
            const qcEmail = (qc.emailAddress || '').toLowerCase()
            matches =
              qcDisplayName.includes(queryName) ||
              qcUsername.includes(queryName) ||
              qcEmail.includes(queryName) ||
              queryName.includes(qcDisplayName) ||
              queryName.includes(qcUsername)
          }
        }

        if (!matches) continue
      }

      rawIssues.push(issue)
    }

    startAt += maxResults
    if (startAt >= (data.total || 0)) break
  }

  const epicKeys = rawIssues.map((iss) => parseTextField(iss.fields?.customfield_10103)).filter(Boolean)
  const epicMap = await fetchEpicNamesMap(epicKeys, e, headers)

  return rawIssues.map((issue) => normalize(issue, subtasksMap, qcAllocMap, e.qcName || e.user, epicMap))
}

export async function fetchBugBacklog(projectOverride) {
  const e = env()
  const project = projectOverride || e.project
  const jql = buildBugBacklogJql(project)
  const headers = {
    Authorization: authHeader(e),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  return fetchIssuesByJql(jql, headers)
}

function parseSlaCycle(slaField) {
  if (!slaField) return { name: '', breached: false, remainingFriendly: '—', remainingMillis: null, elapsedFriendly: '—', goalFriendly: '—', ongoing: false }
  const cycle = slaField.ongoingCycle || (slaField.completedCycles && slaField.completedCycles[slaField.completedCycles.length - 1])
  if (!cycle) return { name: slaField.name || '', breached: false, remainingFriendly: '—', remainingMillis: null, elapsedFriendly: '—', goalFriendly: '—', ongoing: false }

  const remainingMillis = cycle.remainingTime?.millis ?? null
  const breached = Boolean(cycle.breached || (remainingMillis != null && remainingMillis < 0))
  return {
    name: slaField.name || '',
    breached,
    ongoing: Boolean(slaField.ongoingCycle),
    remainingFriendly: cycle.remainingTime?.friendly || (remainingMillis != null ? `${Math.round(remainingMillis / 3600000)}h` : '—'),
    remainingMillis,
    elapsedFriendly: cycle.elapsedTime?.friendly || '—',
    goalFriendly: cycle.goalDuration?.friendly || '—',
  }
}

function parseClassify(field) {
  if (!field) return ''
  if (typeof field === 'string') return field
  let res = field.value || ''
  if (field.child && field.child.value) {
    res += ' > ' + field.child.value
  }
  return res
}

function deriveQuarterYear(labels = [], created = null) {
  for (const l of labels) {
    const m = /^(Q[1-4])[-_](\d{4})$/i.exec(String(l).trim())
    if (m) {
      return { quarter: m[1].toUpperCase(), year: Number(m[2]) }
    }
  }
  if (created) {
    const d = new Date(created)
    if (!isNaN(d.getTime())) {
      const q = Math.floor(d.getMonth() / 3) + 1
      return { quarter: `Q${q}`, year: d.getFullYear() }
    }
  }
  return { quarter: '', year: null }
}

function normalizeItsIssue(issue, jiraBaseUrl) {
  const f = issue.fields || {}
  const labels = f.labels || []
  const { quarter, year } = deriveQuarterYear(labels, f.created)

  const linkedBugs = (f.issuelinks || []).map((l) => {
    const linked = l.inwardIssue || l.outwardIssue
    if (!linked) return null
    return {
      key: linked.key,
      summary: linked.fields?.summary || '',
      type: linked.fields?.issuetype?.name || '',
      status: linked.fields?.status?.name || '',
      link: `${jiraBaseUrl}/browse/${linked.key}`,
      relationship: l.type?.inward || l.type?.outward || l.type?.name || 'relates to',
    }
  }).filter(Boolean)

  const slaResolution = parseSlaCycle(f.customfield_10201)
  const slaFirstResponse = parseSlaCycle(f.customfield_10202)

  return {
    key: issue.key,
    summary: f.summary || '',
    title: `[${issue.key}] ${f.summary || ''}`,
    link: `${jiraBaseUrl}/browse/${issue.key}`,
    project: f.project?.key || 'ITS',
    type: f.issuetype?.name || 'Support',
    priority: f.priority?.name || 'Medium',
    status: f.status?.name || 'Open',
    statusCategory: f.status?.statusCategory?.key || '',
    resolution: f.resolution?.name || '',
    assignee: f.assignee?.displayName || '',
    assigneeUsername: f.assignee?.name || f.assignee?.emailAddress || '',
    reporter: f.reporter?.displayName || '',
    labels,
    created: f.created || null,
    updated: f.updated || null,
    resolved: f.resolutiondate || null,
    component: (f.components || []).map((c) => c.name).join(', '),
    classify: parseClassify(f.customfield_11032),
    slaFirstResponse: slaFirstResponse.remainingFriendly,
    slaFirstResponseRemaining: slaFirstResponse.remainingFriendly,
    slaFirstResponseBreached: slaFirstResponse.breached,
    slaFirstResponseDetail: slaFirstResponse,
    slaResolution: slaResolution.remainingFriendly,
    slaResolutionRemaining: slaResolution.remainingFriendly,
    slaResolutionBreached: slaResolution.breached,
    slaResolutionDetail: slaResolution,
    linkedBugs,
    quarter,
    year,
  }
}

export async function fetchItsTickets() {
  const e = env()
  const headers = {
    Authorization: authHeader(e),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  const jql = 'project = "ITS" AND assignee in ("phuthanh.nguyen@vexere.com", "Nguyễn Phú Thành") ORDER BY created DESC'
  const fields = [
    'summary', 'status', 'priority', 'assignee', 'labels', 'issuetype', 'reporter',
    'issuelinks', 'customfield_11032', 'customfield_10201', 'customfield_10202',
    'created', 'updated', 'resolution', 'components', 'project'
  ]

  const out = []
  let startAt = 0
  const maxResults = 100

  while (true) {
    const res = await fetch(`${e.url}/rest/api/2/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jql, fields, startAt, maxResults }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Jira ITS fetch ${res.status}: ${text.slice(0, 300)}`)
    }
    const data = await res.json()

    for (const issue of data.issues || []) {
      out.push(normalizeItsIssue(issue, e.url))
    }

    startAt += maxResults
    if (startAt >= (data.total || 0)) break
  }

  return out
}

