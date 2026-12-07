// Jira Server REST API v2 & Zephyr Scale integration for Task Acceptance (Nghiệm thu task)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

export const ACCEPTANCE_ENVIRONMENTS = ['UAT', 'Canary', 'Production']

let cachedTaskCycles = null
function getGmsTaskCycles() {
  if (cachedTaskCycles) return cachedTaskCycles
  try {
    cachedTaskCycles = JSON.parse(readFileSync(join(__dirname, 'gms-task-cycles.json'), 'utf8'))
  } catch {
    cachedTaskCycles = []
  }
  return cachedTaskCycles
}

function getJiraConfig() {
  return {
    url: (process.env.JIRA_URL || 'https://jira.vexere.net').replace(/\/$/, ''),
    token: process.env.JIRA_TOKEN,
    user: process.env.JIRA_USER,
    pass: process.env.JIRA_PASS,
    qcName: process.env.JIRA_QC_NAME || 'Nguyễn Phú Thành',
  }
}

function getJiraAuthHeader(cfg) {
  if (cfg.token) return `Bearer ${cfg.token}`
  if (cfg.user && cfg.pass) return `Basic ${Buffer.from(`${cfg.user}:${cfg.pass}`).toString('base64')}`
  throw new Error('Thiếu cấu hình đăng nhập Jira trong .env (JIRA_TOKEN hoặc JIRA_USER/PASS).')
}

async function jiraFetch(path, options = {}) {
  const cfg = getJiraConfig()
  const auth = getJiraAuthHeader(cfg)
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = {
    Authorization: auth,
    Accept: 'application/json',
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 30000)

  try {
    const res = await fetch(`${cfg.url}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    })
    const text = await res.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = text
    }

    if (!res.ok) {
      let detail = ''
      if (data && typeof data === 'object') {
        const errs = [
          ...(Array.isArray(data.errorMessages) ? data.errorMessages : []),
          ...Object.entries(data.errors || {}).map(([k, v]) => `${k}: ${v}`),
        ]
        detail = errs.join('; ')
      }
      throw new Error(`Jira API lỗi (${res.status}): ${detail || String(text).slice(0, 350)}`)
    }
    return data
  } finally {
    clearTimeout(timeout)
  }
}

export function parseIssueKey(rawInput = '') {
  const text = String(rawInput || '').trim()
  if (!text) return ''
  const match = text.toUpperCase().match(/\b([A-Z][A-Z0-9]+-\d+)\b/)
  return match ? match[1] : ''
}

function parseSprintName(sprintFieldVal) {
  if (!sprintFieldVal) return ''
  const arr = Array.isArray(sprintFieldVal) ? sprintFieldVal : [sprintFieldVal]
  for (let i = arr.length - 1; i >= 0; i--) {
    const s = arr[i]
    if (typeof s === 'string') {
      const m = /name=([^,\]]+)/.exec(s)
      if (m) return m[1].trim()
    } else if (s && typeof s === 'object' && s.name) {
      return s.name
    }
  }
  return ''
}

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function computeCurrentQuarterLabel(date = new Date()) {
  const q = Math.floor(date.getMonth() / 3) + 1
  return `Q${q}-${date.getFullYear()}`
}

function extractCommentsContext(rawComments = []) {
  let qcScope = ''
  const discussions = []
  const recentComments = []

  for (const c of rawComments) {
    const body = String(c.body || '').trim()
    if (!body) continue
    const author = c.author?.displayName || c.author?.name || 'Unknown'
    const created = c.created || ''
    const lower = body.toLowerCase()

    if (
      lower.includes('in scope') ||
      lower.includes('out of scope') ||
      lower.includes('qc scope') ||
      lower.includes('phạm vi test')
    ) {
      qcScope += `\n[Scope từ ${author}]:\n${body}\n`
    }

    if (
      lower.includes('confirm') ||
      lower.includes('chốt') ||
      lower.includes('nghiệm thu') ||
      lower.includes('áp dụng') ||
      lower.includes('lưu ý') ||
      lower.includes('thay đổi') ||
      lower.includes('bổ sung') ||
      lower.includes('chỉ effect') ||
      lower.includes('rule')
    ) {
      discussions.push({
        author,
        created,
        body: body.slice(0, 900),
      })
    }

    recentComments.push({
      id: String(c.id || ''),
      author,
      created,
      body: body.slice(0, 1200),
    })
  }

  return {
    qcScope: qcScope.trim(),
    discussions: discussions.slice(-8),
    recentComments: recentComments.slice(-10),
  }
}

// Fetch Zephyr Scale / Jira ATM test cases linked to an issue (best-effort)
async function fetchLinkedZephyrCases(issueKey) {
  const results = []
  try {
    const query = encodeURIComponent(`issueKey = "${issueKey}"`)
    const data = await jiraFetch(`/rest/atm/1.0/testcase/search?query=${query}&maxResults=40`, {
      timeoutMs: 12000,
    })
    const list = Array.isArray(data) ? data : []
    for (const tc of list) {
      const steps = Array.isArray(tc.testScript?.steps)
        ? tc.testScript.steps.map((st, idx) => ({
            index: idx + 1,
            description: stripHtml(st.description || ''),
            testData: stripHtml(st.testData || ''),
            expectedResult: stripHtml(st.expectedResult || ''),
          }))
        : []
      results.push({
        key: tc.key || '',
        name: tc.name || '',
        objective: stripHtml(tc.objective || ''),
        precondition: stripHtml(tc.precondition || ''),
        priority: tc.priority || '',
        status: tc.status || '',
        steps,
      })
    }
  } catch {
    // Graceful fallback: card may not have Zephyr cases or ATM search may not match
  }
  return results
}

const createMetaCache = new Map()
const META_TTL_MS = 10 * 60 * 1000

export async function fetchSubtaskCreateMeta(projectKey = 'GOP') {
  const key = String(projectKey || 'GOP').toUpperCase()
  const cached = createMetaCache.get(key)
  if (cached && Date.now() - cached.ts < META_TTL_MS) {
    return cached.data
  }

  const fallback = {
    projectKey: key,
    subtaskIssueTypeName: 'Sub-task',
    subtaskIssueTypeId: null,
    priorities: ['Critical', 'High', 'Medium', 'Low'],
    severities: ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None'],
    environments: ACCEPTANCE_ENVIRONMENTS,
  }

  try {
    const meta = await jiraFetch(
      `/rest/api/2/issue/createmeta?projectKeys=${encodeURIComponent(key)}&expand=projects.issuetypes.fields`,
      { timeoutMs: 15000 }
    )
    const issueTypes = meta?.projects?.[0]?.issuetypes || []
    const subtaskType =
      issueTypes.find((t) => t.subtask && /^sub-?task$/i.test(t.name)) ||
      issueTypes.find((t) => t.subtask)

    if (subtaskType) {
      const f = subtaskType.fields || {}
      const priorities = (f.priority?.allowedValues || []).map((v) => v.name).filter(Boolean)
      const severities = (f.customfield_11215?.allowedValues || []).map((v) => v.value).filter(Boolean)
      const envAllowed = (f.customfield_10500?.allowedValues || []).map((v) => v.value).filter(Boolean)
      const filteredEnvs = ACCEPTANCE_ENVIRONMENTS.filter((e) =>
        envAllowed.some((a) => a.toLowerCase() === e.toLowerCase())
      )

      const resolved = {
        projectKey: key,
        subtaskIssueTypeName: subtaskType.name,
        subtaskIssueTypeId: subtaskType.id || null,
        priorities: priorities.length ? priorities : fallback.priorities,
        severities: severities.length ? severities : fallback.severities,
        environments: filteredEnvs.length ? filteredEnvs : ACCEPTANCE_ENVIRONMENTS,
      }
      createMetaCache.set(key, { ts: Date.now(), data: resolved })
      return resolved
    }
  } catch {
    // Use fallback metadata if createmeta is restricted
  }

  return fallback
}

export async function fetchJiraMyself() {
  try {
    const me = await jiraFetch('/rest/api/2/myself', { timeoutMs: 10000 })
    return {
      name: me?.name || '',
      key: me?.key || '',
      displayName: me?.displayName || '',
      emailAddress: me?.emailAddress || '',
    }
  } catch {
    return { name: '', key: '', displayName: getJiraConfig().qcName, emailAddress: '' }
  }
}

export async function fetchAcceptanceCardContext(rawInput) {
  const issueKey = parseIssueKey(rawInput)
  if (!issueKey) {
    throw new Error('Link hoặc mã card Jira không hợp lệ (VD: https://jira.vexere.net/browse/GOP-4654 hoặc GOP-4654).')
  }

  const cfg = getJiraConfig()
  const fieldsParam = [
    'summary',
    'description',
    'status',
    'priority',
    'assignee',
    'reporter',
    'components',
    'labels',
    'subtasks',
    'issuelinks',
    'comment',
    'attachment',
    'issuetype',
    'project',
    'created',
    'updated',
    'customfield_10503',
    'customfield_10500',
    'customfield_10107',
    'customfield_11215',
    'customfield_13212',
  ].join(',')

  const [issue, zephyrCases] = await Promise.all([
    jiraFetch(`/rest/api/2/issue/${encodeURIComponent(issueKey)}?fields=${fieldsParam}`),
    fetchLinkedZephyrCases(issueKey),
  ])

  const f = issue?.fields || {}
  const projectKey = f.project?.key || issueKey.split('-')[0] || 'GOP'
  const createMeta = await fetchSubtaskCreateMeta(projectKey)

  const rawComments = f.comment?.comments || []
  const { qcScope, discussions, recentComments } = extractCommentsContext(rawComments)

  const subtasks = Array.isArray(f.subtasks)
    ? f.subtasks.map((s) => ({
        key: s.key,
        summary: s.fields?.summary || '',
        status: s.fields?.status?.name || '',
        priority: s.fields?.priority?.name || '',
        type: s.fields?.issuetype?.name || 'Sub-task',
        url: `${cfg.url}/browse/${s.key}`,
      }))
    : []

  const issuelinks = Array.isArray(f.issuelinks)
    ? f.issuelinks
        .map((l) => {
          const target = l.outwardIssue || l.inwardIssue
          if (!target) return null
          return {
            key: target.key,
            summary: target.fields?.summary || '',
            status: target.fields?.status?.name || '',
            type: target.fields?.issuetype?.name || '',
            relationship: l.outwardIssue ? l.type?.outward || 'relates to' : l.type?.inward || 'relates to',
            url: `${cfg.url}/browse/${target.key}`,
          }
        })
        .filter(Boolean)
    : []

  const attachments = Array.isArray(f.attachment)
    ? f.attachment.slice(0, 20).map((a) => ({
        id: String(a.id || ''),
        filename: a.filename || '',
        mimeType: a.mimeType || '',
        size: Number(a.size) || 0,
        created: a.created || '',
        author: a.author?.displayName || '',
        contentUrl: a.content || '',
      }))
    : []

  const matchedCiCycles = getGmsTaskCycles().filter((c) =>
    Array.isArray(c.taskKeys) && c.taskKeys.some((k) => String(k).toUpperCase() === issueKey)
  )

  const rawEnv = f.customfield_10500?.value || ''
  const defaultEnvironment = ACCEPTANCE_ENVIRONMENTS.find(
    (e) => e.toLowerCase() === String(rawEnv).toLowerCase()
  ) || 'UAT'

  return {
    issueId: String(issue?.id || ''),
    key: issueKey,
    project: projectKey,
    summary: f.summary || '',
    description: typeof f.description === 'string' ? f.description : JSON.stringify(f.description || ''),
    status: f.status?.name || '',
    priority: f.priority?.name || 'Medium',
    issueType: f.issuetype?.name || 'Task',
    assignee: f.assignee?.displayName || '',
    assigneeUsername: f.assignee?.name || '',
    reporter: f.reporter?.displayName || '',
    assignedQC: f.customfield_10503?.displayName || f.customfield_10503?.name || '',
    assignedQCUsername: f.customfield_10503?.name || '',
    environment: rawEnv,
    defaultEnvironment,
    sprint: parseSprintName(f.customfield_10107),
    components: Array.isArray(f.components) ? f.components.map((c) => c.name).filter(Boolean) : [],
    labels: Array.isArray(f.labels) ? f.labels : [],
    qcWeight: Number(f.customfield_13212) || 0,
    jiraUrl: `${cfg.url}/browse/${issueKey}`,
    qcScope,
    discussions,
    recentComments,
    subtasks,
    issuelinks,
    attachments,
    zephyrCases,
    matchedCiCycles,
    createMeta,
  }
}

function parseDataUrlToBuffer(dataUrl = '') {
  const str = String(dataUrl || '')
  const match = str.match(/^data:([^;]+);base64,(.+)$/)
  if (match) {
    return {
      mimeType: match[1] || 'image/png',
      buffer: Buffer.from(match[2], 'base64'),
    }
  }
  return {
    mimeType: 'image/png',
    buffer: Buffer.from(str, 'base64'),
  }
}

async function uploadAttachmentsToJiraIssue(issueKey, attachments = []) {
  const uploaded = []
  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i]
    if (!att?.dataUrl) continue
    const { mimeType, buffer } = parseDataUrlToBuffer(att.dataUrl)
    if (!buffer || buffer.length === 0) continue

    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg')
      ? 'jpg'
      : mimeType.includes('webp')
        ? 'webp'
        : mimeType.includes('gif')
          ? 'gif'
          : 'png'
    const safeBase = String(att.filename || `evidence-${i + 1}.${ext}`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80)
    const filename = /\.[a-z0-9]{2,5}$/i.test(safeBase) ? safeBase : `${safeBase}.${ext}`

    const form = new FormData()
    form.append('file', new Blob([buffer], { type: mimeType }), filename)

    const res = await jiraFetch(`/rest/api/2/issue/${encodeURIComponent(issueKey)}/attachments`, {
      method: 'POST',
      headers: { 'X-Atlassian-Token': 'no-check' },
      body: form,
      timeoutMs: 60000,
    })

    const item = Array.isArray(res) ? res[0] : res
    uploaded.push({
      id: String(item?.id || ''),
      filename: item?.filename || filename,
      caption: att.caption || '',
    })
  }
  return uploaded
}

/**
 * Create a Bug Sub-task on Jira (ONLY invoked after explicit user approval).
 */
export async function createBugSubtaskOnJira(input = {}) {
  const parentKey = parseIssueKey(input.parentKey || input.issueKey)
  if (!parentKey) {
    throw new Error('Thiếu mã card gốc (parentKey) để tạo Bug Sub-task.')
  }

  const summary = String(input.summary || '').trim()
  if (!summary) {
    throw new Error('Tiêu đề Bug Sub-task không được để trống.')
  }

  const projectKey = String(input.projectKey || parentKey.split('-')[0] || 'GOP').toUpperCase()
  const environment = ACCEPTANCE_ENVIRONMENTS.includes(input.environment)
    ? input.environment
    : 'UAT'
  const priority = String(input.priority || 'Medium').trim() || 'Medium'
  const severity = String(input.severity || 'Minor').trim()
  const description = String(input.description || '').trim()
  const assigneeName = String(input.assigneeName || '').trim()
  const labels = Array.isArray(input.labels) && input.labels.length > 0
    ? Array.from(new Set(input.labels.map((l) => String(l || '').trim()).filter(Boolean)))
    : [computeCurrentQuarterLabel()]

  const [meta, myself] = await Promise.all([
    fetchSubtaskCreateMeta(projectKey),
    fetchJiraMyself(),
  ])

  const fields = {
    project: { key: projectKey },
    parent: { key: parentKey },
    issuetype: meta.subtaskIssueTypeId
      ? { id: meta.subtaskIssueTypeId }
      : { name: meta.subtaskIssueTypeName || 'Sub-task' },
    summary,
    description,
    priority: { name: priority },
    labels,
    customfield_10500: { value: environment },
  }

  if (severity && meta.severities.includes(severity)) {
    fields.customfield_11215 = { value: severity }
  }
  if (assigneeName) {
    fields.assignee = { name: assigneeName }
  }
  if (myself?.name) {
    fields.reporter = { name: myself.name }
    fields.customfield_10503 = { name: myself.name }
  }

  const created = await jiraFetch('/rest/api/2/issue', {
    method: 'POST',
    body: JSON.stringify({ fields }),
  })

  const bugKey = created?.key
  if (!bugKey) {
    throw new Error('Jira không trả về mã Bug Sub-task sau khi tạo.')
  }

  let uploadedFiles = []
  const rawAttachments = Array.isArray(input.attachments) ? input.attachments : []
  if (rawAttachments.length > 0) {
    uploadedFiles = await uploadAttachmentsToJiraIssue(bugKey, rawAttachments)

    // Embed uploaded screenshots into description if not already embedded
    const embeds = uploadedFiles
      .filter((u) => !description.includes(`!${u.filename}`))
      .map((u) => (u.caption ? `*${u.caption}:*\n!${u.filename}|width=1000!` : `!${u.filename}|width=1000!`))

    if (embeds.length > 0) {
      const updatedDesc = `${description}\n\n${embeds.join('\n\n')}`.trim()
      try {
        await jiraFetch(`/rest/api/2/issue/${encodeURIComponent(bugKey)}`, {
          method: 'PUT',
          body: JSON.stringify({ fields: { description: updatedDesc } }),
        })
      } catch (err) {
        console.warn(`[Acceptance] Không thể nhúng ảnh vào description ${bugKey}:`, err.message)
      }
    }
  }

  const cfg = getJiraConfig()
  return {
    key: bugKey,
    id: String(created?.id || ''),
    url: `${cfg.url}/browse/${bugKey}`,
    uploadedFiles,
  }
}

/**
 * Post an approved Acceptance Comment (+ optional attachments) to Jira issue.
 */
export async function postAcceptanceCommentOnJira(input = {}) {
  const issueKey = parseIssueKey(input.issueKey)
  if (!issueKey) {
    throw new Error('Thiếu mã card Jira để đăng comment.')
  }

  let body = String(input.body || '').trim()
  if (!body) {
    throw new Error('Nội dung comment không được để trống.')
  }

  let uploadedFiles = []
  const rawAttachments = Array.isArray(input.attachments) ? input.attachments : []
  if (rawAttachments.length > 0) {
    uploadedFiles = await uploadAttachmentsToJiraIssue(issueKey, rawAttachments)
    const embeds = uploadedFiles
      .filter((u) => !body.includes(`!${u.filename}`))
      .map((u) => (u.caption ? `*${u.caption}:*\n!${u.filename}|width=1100!` : `!${u.filename}|width=1100!`))

    if (embeds.length > 0) {
      body = `${body}\n\n*Hình ảnh / Evidence nghiệm thu:*\n${embeds.join('\n\n')}`.trim()
    }
  }

  const posted = await jiraFetch(`/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  })

  return {
    commentId: String(posted?.id || ''),
    postedAt: posted?.created || new Date().toISOString(),
    author: posted?.author?.displayName || getJiraConfig().qcName,
    uploadedFiles,
    finalBody: body,
  }
}
