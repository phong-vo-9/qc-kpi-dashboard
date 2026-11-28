import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  getMeta,
  setMeta,
  saveGmsCycleSnapshot,
  getGmsCycleSnapshots,
  saveGmsQueueItem,
  getGmsQueueItems,
  deleteGmsQueueItem,
} from './db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const GMS_SUITES = JSON.parse(readFileSync(join(__dirname, 'gms-suites.json'), 'utf8'))

const DEFAULT_GITLAB_URL = 'https://gitlab.vexere.net'
const DEFAULT_GITLAB_PROJECT_ID = '476'
const DEFAULT_GITLAB_REPO_PATH = 'anhduy.nguyen/vxr-playwright'

function getJiraEnv() {
  return {
    url: (process.env.JIRA_URL || 'https://jira.vexere.net').replace(/\/$/, ''),
    user: process.env.JIRA_USER,
    pass: process.env.JIRA_PASS,
    token: process.env.JIRA_TOKEN,
  }
}

function getJiraAuthHeader() {
  const e = getJiraEnv()
  if (e.token) return `Bearer ${e.token}`
  if (e.user && e.pass) return `Basic ${Buffer.from(`${e.user}:${e.pass}`).toString('base64')}`
  throw new Error('Thiếu cấu hình đăng nhập Jira trong .env')
}

export function getGmsGitlabConfig() {
  let saved = {}
  try {
    const raw = getMeta('gms_gitlab_config')
    if (raw) saved = JSON.parse(raw)
  } catch {
    saved = {}
  }

  const gitlabUrl = (saved.gitlabUrl || process.env.GITLAB_URL || DEFAULT_GITLAB_URL).replace(/\/$/, '')
  const projectId = String(saved.projectId || process.env.GITLAB_PROJECT_ID || DEFAULT_GITLAB_PROJECT_ID).trim()
  const repoPath = (saved.repoPath || process.env.GITLAB_REPO_PATH || DEFAULT_GITLAB_REPO_PATH).replace(/^\/+|\/+$/g, '')
  const branch = (saved.branch || process.env.GITLAB_BRANCH || 'main').trim()
  const token = (saved.token || process.env.GITLAB_TOKEN || process.env.TMS_GITLAB_API_TOKEN || '').trim()

  return {
    gitlabUrl,
    projectId,
    repoPath,
    branch,
    token,
    hasToken: Boolean(token),
    repoWebUrl: `${gitlabUrl}/${repoPath}`,
  }
}

export function saveGmsGitlabConfig(input = {}) {
  const current = getGmsGitlabConfig()
  const next = {
    gitlabUrl: (input.gitlabUrl ?? current.gitlabUrl).replace(/\/$/, ''),
    projectId: String(input.projectId ?? current.projectId).trim(),
    repoPath: (input.repoPath ?? current.repoPath).replace(/^\/+|\/+$/g, ''),
    branch: (input.branch ?? current.branch).trim() || 'main',
    token: input.token !== undefined ? String(input.token).trim() : current.token,
  }
  setMeta('gms_gitlab_config', JSON.stringify(next))
  return getGmsGitlabConfig()
}

function formatGitlabErrorDetail(body, status) {
  if (!body) return ''
  if (typeof body === 'string') return body
  const raw = body.message ?? body.error ?? body
  let text = ''
  if (typeof raw === 'string') {
    text = raw
  } else if (Array.isArray(raw)) {
    text = raw.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('; ')
  } else if (typeof raw === 'object' && raw !== null) {
    text = Object.entries(raw)
      .map(([k, v]) => {
        const valStr = Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : JSON.stringify(v)
        return k === 'base' ? valStr : `${k}: ${valStr}`
      })
      .join('; ')
  } else {
    text = JSON.stringify(raw)
  }

  if (/Insufficient permissions to create a new pipeline/i.test(text)) {
    return `${text} — Token hiện tại chỉ có quyền Developer (30), trong khi nhánh 'main' đang bật Protected Branch chỉ cho phép Maintainer (40) hoặc Owner (50) tạo Pipeline. Vui lòng nhờ Owner (anhduy.nguyen / SuongVXR) nâng quyền tài khoản của bạn lên Maintainer hoặc dùng Token có quyền Maintainer.`
  }
  return text
}

async function fetchLatestGitlabGmsPipelines() {
  const cfg = getGmsGitlabConfig()
  if (!cfg.token) return {}
  try {
    const url = `${cfg.gitlabUrl}/api/v4/projects/${encodeURIComponent(
      cfg.projectId
    )}/pipelines?ref=${encodeURIComponent(cfg.branch || 'main')}&source=api&per_page=50`
    const res = await fetch(url, {
      headers: {
        'PRIVATE-TOKEN': cfg.token,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) return {}
    const list = await res.json()
    if (!Array.isArray(list)) return {}

    const mapByCycle = {}
    for (const p of list) {
      const name = String(p.name || '')
      // Match GMS-SSD-C495 or GMS-SSD-C494-SSD-T7693
      const m = name.match(/^GMS-(SSD-C\d+)(?:-(SSD-T\d+))?$/i)
      if (!m) continue
      const cycleKey = m[1].toUpperCase()
      const caseKey = m[2] ? m[2].toUpperCase() : 'ALL'
      if (!mapByCycle[cycleKey] || p.id > mapByCycle[cycleKey].id) {
        mapByCycle[cycleKey] = {
          id: p.id,
          sha: p.sha || '',
          status: p.status || '',
          createdAt: p.created_at || null,
          updatedAt: p.updated_at || null,
          caseKey,
        }
      }
    }
    return mapByCycle
  } catch {
    return {}
  }
}
// Parse CI execution comment written by scripts/tms-cycle-ci.cjs:
// "GMS CI Run 8ba158e6-770e-4d93-b4d9-9888cd675fbf; pipeline 327619; main d73ffa7c72dc82a4347164752cb27f14284fb1ab; GMS PROD approved test operator27091; status Fail. Actual: 17/21 bước Pass. Video: SSD-T7698-pipeline-327619-8ba158e6-770e-4d93-b4d9-9888cd675fbf.webm."
export function parseCiComment(comment = '') {
  const text = String(comment || '')
  const runMatch = text.match(/CI Run\s+([a-f0-9-]{36})/i)
  const pipelineMatch = text.match(/pipeline\s+(\d+)/i)
  const commitMatch = text.match(/\bmain\s+([a-f0-9]{7,40})/i)
  const stepsMatch = text.match(/Actual:\s*(\d+)\/(\d+)\s*bước Pass/i)
  const videoMatch = text.match(/Video:\s*([^\s.]+\.webm)/i)

  return {
    runId: runMatch ? runMatch[1] : null,
    pipelineId: pipelineMatch ? Number(pipelineMatch[1]) : null,
    gitSha: commitMatch ? commitMatch[1] : null,
    passedSteps: stepsMatch ? Number(stepsMatch[1]) : null,
    totalSteps: stepsMatch ? Number(stepsMatch[2]) : null,
    videoFilename: videoMatch ? videoMatch[1] : null,
  }
}

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim()
}

async function fetchJiraAtm(endpoint) {
  const { url } = getJiraEnv()
  const auth = getJiraAuthHeader()
  const res = await fetch(`${url}/rest/atm/1.0/${endpoint}`, {
    headers: {
      Authorization: auth,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(25000),
  })
  if (!res.ok) {
    throw new Error(`Jira ATM API lỗi (${res.status}) khi gọi ${endpoint}`)
  }
  return res.json()
}

export async function syncGmsCycle(cycleKey, gitlabPipelinesMap = null) {
  const suite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
  if (!suite) throw new Error(`Không tìm thấy cycle ${cycleKey} trong danh mục GMS`)

  const [cycleData, resultsData, glMap] = await Promise.all([
    fetchJiraAtm(`testrun/${cycleKey}`),
    fetchJiraAtm(`testrun/${cycleKey}/testresults`),
    gitlabPipelinesMap !== null ? Promise.resolve(gitlabPipelinesMap) : fetchLatestGitlabGmsPipelines(),
  ])

  const cycleItems = Array.isArray(cycleData?.items) ? cycleData.items : []
  const allResults = Array.isArray(resultsData) ? resultsData : []

  const mappedCases = suite.cases.map((tc) => {
    const item = cycleItems.find((i) => i.testCaseKey === tc.key)
    // Match latest execution by item.id, or fallback to latest matching testCaseKey
    let result = item
      ? allResults.find((r) => r.testCaseKey === tc.key && r.id === item.id)
      : null
    if (!result) {
      const candidates = allResults.filter((r) => r.testCaseKey === tc.key)
      result = candidates.sort((a, b) => (b.id || 0) - (a.id || 0))[0] || null
    }

    const status = result?.status || 'Not Executed'
    const parsedMeta = parseCiComment(result?.comment)
    const steps = Array.isArray(result?.scriptResults)
      ? [...result.scriptResults]
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((s) => ({
          index: s.index,
          status: s.status || 'Not Executed',
          description: stripHtml(s.description),
          expectedResult: stripHtml(s.expectedResult),
          testData: stripHtml(s.testData),
          actualResult: stripHtml(s.comment),
        }))
      : []

    const passedStepsCount =
      parsedMeta.passedSteps ?? steps.filter((s) => s.status === 'Pass').length
    const totalStepsCount = parsedMeta.totalSteps ?? steps.length

    return {
      key: tc.key,
      name: tc.name,
      title: tc.title,
      file: tc.file,
      identity: tc.identity,
      executionId: result?.id || item?.id || null,
      status,
      durationMs: Number(result?.executionTime) || 0,
      startedAt: result?.actualStartDate || null,
      endedAt: result?.actualEndDate || null,
      comment: result?.comment || '',
      runId: parsedMeta.runId,
      pipelineId: parsedMeta.pipelineId,
      gitSha: parsedMeta.gitSha,
      passedSteps: passedStepsCount,
      totalSteps: totalStepsCount,
      videoFilename: parsedMeta.videoFilename,
      steps,
    }
  })

  const passCount = mappedCases.filter((c) => c.status === 'Pass').length
  const failCount = mappedCases.filter((c) => c.status === 'Fail').length
  const notExecutedCount = mappedCases.length - passCount - failCount

  // Find the most recent run across all cases in this cycle
  const executedCases = mappedCases.filter((c) => c.endedAt || c.startedAt || c.pipelineId)
  executedCases.sort((a, b) => {
    const tA = Date.parse(a.endedAt || a.startedAt || '') || 0
    const tB = Date.parse(b.endedAt || b.startedAt || '') || 0
    if (tB !== tA) return tB - tA
    return (b.pipelineId || 0) - (a.pipelineId || 0)
  })

  const latestCase = executedCases[0] || null
  let latestPipelineId = latestCase?.pipelineId || null
  let latestGitSha = latestCase?.gitSha || ''
  let latestRunAt = latestCase?.endedAt || latestCase?.startedAt || null

  // Count how many TCs participated in that latest runId / pipelineId
  let latestRunTcCount = 0
  let latestRunHadFail = false
  if (latestCase) {
    const sameRunCases = mappedCases.filter((c) => {
      if (latestCase.runId && c.runId) return c.runId === latestCase.runId
      if (latestPipelineId && c.pipelineId) return c.pipelineId === latestPipelineId
      return false
    })
    latestRunTcCount = sameRunCases.length || 1
    latestRunHadFail = sameRunCases.some((c) => c.status === 'Fail')
  }

  let statusNote = ''
  if (suite.blockedReason) {
    statusNote = suite.blockedReason
  } else if (notExecutedCount > 0) {
    statusNote = `${notExecutedCount} chưa Pass/Fail`
  } else if (latestRunHadFail) {
    statusNote = 'Lượt chạy lỗi'
  }

  // Merge newer GitLab API pipeline info if a newer pipeline exists on main (e.g., #333398, #332891)
  const glPipeline = glMap ? glMap[suite.cycleKey] : null
  if (glPipeline && (!latestPipelineId || glPipeline.id > latestPipelineId)) {
    latestPipelineId = glPipeline.id
    if (glPipeline.sha) latestGitSha = glPipeline.sha
    if (glPipeline.createdAt) latestRunAt = glPipeline.createdAt
    latestRunTcCount = glPipeline.caseKey === 'ALL' ? suite.cases.length : 1
    if (!suite.blockedReason) {
      if (glPipeline.status === 'failed') {
        statusNote = 'Lượt chạy lỗi'
      } else if (glPipeline.status === 'canceled' || glPipeline.status === 'manual') {
        statusNote = 'Cần kiểm tra'
      } else if (glPipeline.status === 'running' || glPipeline.status === 'pending') {
        statusNote = 'Đang chạy CI/CD...'
      }
    }
  }

  const savedAt = new Date().toISOString()
  const snapshot = {
    cycleKey: suite.cycleKey,
    suiteId: suite.id,
    passCount,
    failCount,
    notExecutedCount,
    totalCases: suite.cases.length,
    pipelineId: latestPipelineId,
    gitSha: latestGitSha,
    latestRunAt,
    latestRunTcCount,
    statusNote,
    cases: mappedCases,
    savedAt,
  }

  saveGmsCycleSnapshot(snapshot)
  return snapshot
}

export async function syncAllGmsCycles() {
  // Fetch latest GitLab GMS pipelines once and pass to all cycles
  const glMap = await fetchLatestGitlabGmsPipelines()
  const results = {}
  const batchSize = 4
  for (let i = 0; i < GMS_SUITES.length; i += batchSize) {
    const batch = GMS_SUITES.slice(i, i + batchSize)
    const settled = await Promise.allSettled(batch.map((s) => syncGmsCycle(s.cycleKey, glMap)))
    settled.forEach((res, idx) => {
      const key = batch[idx].cycleKey
      if (res.status === 'fulfilled') {
        results[key] = res.value
      } else {
        console.error(`Lỗi đồng bộ cycle ${key}:`, res.reason?.message)
      }
    })
  }
  setMeta('gms_last_sync', new Date().toISOString())
  return results
}

export async function getExecutionAttachments(executionId) {
  if (!executionId) return []
  const list = await fetchJiraAtm(`testresult/${encodeURIComponent(executionId)}/attachments`)
  if (!Array.isArray(list)) return []
  return list
    .map((att) => ({
      id: att.id,
      filename: att.filename || `attachment-${att.id}.webm`,
      filesize: att.filesize || 0,
      jiraUrl: att.url,
      streamUrl: `/api/gms-automation/video/${att.id}`,
    }))
    .sort((a, b) => (b.id || 0) - (a.id || 0))
}

export async function streamVideoAttachment(attachmentId, req, res) {
  const { url } = getJiraEnv()
  const auth = getJiraAuthHeader()
  const headers = {
    Authorization: auth,
  }
  if (req.headers.range) {
    headers.Range = req.headers.range
  }

  const upstream = await fetch(`${url}/rest/tests/1.0/attachment/${encodeURIComponent(attachmentId)}`, {
    headers,
    signal: AbortSignal.timeout(60000),
  })

  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status).json({ error: `Không tải được video từ Jira (${upstream.status})` })
    return
  }

  res.status(upstream.status)
  const contentType = upstream.headers.get('content-type') || 'video/webm'
  res.setHeader('Content-Type', contentType)
  const contentLength = upstream.headers.get('content-length')
  if (contentLength) res.setHeader('Content-Length', contentLength)
  const contentRange = upstream.headers.get('content-range')
  if (contentRange) res.setHeader('Content-Range', contentRange)
  res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes')

  if (!upstream.body) {
    res.end()
    return
  }

  const reader = upstream.body.getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(Buffer.from(value))
    }
    res.end()
  } catch {
    res.end()
  }
}

// ─── GitLab API Helpers ─────────────────────────────────────────────────────

async function gitlabFetch(endpoint, options = {}) {
  const cfg = getGmsGitlabConfig()
  if (!cfg.token) {
    const err = new Error('Chưa cấu hình GitLab API Token. Vui lòng bấm "Cấu hình CI" để thiết lập token.')
    err.needConfig = true
    throw err
  }

  const url = `${cfg.gitlabUrl}/api/v4/projects/${encodeURIComponent(cfg.projectId)}${endpoint}`
  const res = await fetch(url, {
    ...options,
    headers: {
      'PRIVATE-TOKEN': cfg.token,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(25000),
  })

  if (!res.ok) {
    let detail = ''
    try {
      const body = await res.json()
      detail = formatGitlabErrorDetail(body, res.status)
    } catch {
      detail = await res.text().catch(() => '')
    }
    throw new Error(`GitLab API lỗi (${res.status}): ${detail || res.statusText}`)
  }

  if (res.status === 204) return null
  return res.json()
}

export async function testGitlabConnection() {
  const cfg = getGmsGitlabConfig()
  if (!cfg.token) {
    return { ok: false, error: 'Chưa nhập GitLab Personal Access Token.' }
  }
  try {
    const project = await gitlabFetch('')
    const pipelines = await gitlabFetch('/pipelines?per_page=3&ref=' + encodeURIComponent(cfg.branch))
    return {
      ok: true,
      projectName: project?.name_with_namespace || cfg.repoPath,
      defaultBranch: project?.default_branch || cfg.branch,
      webUrl: project?.web_url || cfg.repoWebUrl,
      recentPipelinesCount: Array.isArray(pipelines) ? pipelines.length : 0,
    }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}

// Enqueue a cycle or single testcase run on GitLab CI
export async function enqueueGmsRun({ cycleKey, caseKey = 'ALL' }) {
  const suite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
  if (!suite) throw new Error(`Không tìm thấy cycle ${cycleKey}`)
  if (suite.blockedReason) {
    throw new Error(`Cycle ${cycleKey} đang tạm khóa: ${suite.blockedReason}`)
  }

  let tcCount = suite.cases.length
  if (caseKey !== 'ALL') {
    const foundTc = suite.cases.find((c) => c.key === caseKey)
    if (!foundTc) throw new Error(`Test case ${caseKey} không thuộc cycle ${cycleKey}`)
    tcCount = 1
  }

  // Check if there is already an active/queued run for the exact same cycleKey + caseKey
  const existingQueue = getGmsQueueItems().filter((q) =>
    ['queued', 'running', 'needs_check'].includes(q.status)
  )
  const duplicate = existingQueue.find(
    (q) => q.cycleKey === cycleKey && (q.caseKey === caseKey || q.caseKey === 'ALL')
  )
  if (duplicate) {
    throw new Error(
      `Cycle ${cycleKey} đang có lượt chạy trong hàng chờ (Pipeline ${duplicate.pipelineId ? '#' + duplicate.pipelineId : 'đang khởi tạo'}). Vui lòng kiểm tra hoặc kết thúc lượt chạy hiện tại trước.`
    )
  }

  const cfg = getGmsGitlabConfig()
  if (!cfg.token) {
    const err = new Error('Chưa cấu hình GitLab API Token để kích hoạt CI/CD. Vui lòng nhập Token trong mục "Cấu hình CI".')
    err.needConfig = true
    throw err
  }

  const runId = randomUUID()
  const pipelineName =
    caseKey === 'ALL' ? `GMS-${suite.cycleKey}` : `GMS-${suite.cycleKey}-${caseKey}`

  // 1. Create pipeline on GitLab with AUTOMATION_QUEUE_V1=true so test:gms-cycle is created in 'manual' state
  const pipeline = await gitlabFetch('/pipeline', {
    method: 'POST',
    body: JSON.stringify({
      ref: cfg.branch || 'main',
      variables: [
        { key: 'TMS_DASHBOARD_RUN', value: 'true' },
        { key: 'GMS_DASHBOARD_RUN', value: 'true' },
        { key: 'AUTOMATION_QUEUE_V1', value: 'true' },
        { key: 'TMS_PIPELINE_NAME', value: pipelineName },
        { key: 'GMS_SUITE_KEY', value: suite.id },
        { key: 'GMS_RUN_ID', value: runId },
        { key: 'GMS_CASE_KEY', value: caseKey },
      ],
    }),
  })

  const pipelineId = pipeline?.id
  const gitSha = pipeline?.sha || ''

  // 2. Find the test:gms-cycle job in the newly created pipeline
  let gmsJob = null
  try {
    const jobs = await gitlabFetch(`/pipelines/${pipelineId}/jobs`)
    if (Array.isArray(jobs)) {
      gmsJob = jobs.find((j) => j.name === 'test:gms-cycle') || jobs[0] || null
    }
  } catch (e) {
    console.error('Lỗi lấy danh sách job của pipeline mới:', e.message)
  }

  const hasActiveHead = existingQueue.some((q) =>
    ['running', 'needs_check'].includes(q.status)
  )

  let status = 'queued'
  let warningMsg = ''
  let jobId = gmsJob?.id || null

  // 3. If no other job is currently running/blocking the queue, play the manual job immediately
  if (!hasActiveHead) {
    if (jobId) {
      try {
        const playedJob = await gitlabFetch(`/jobs/${jobId}/play`, { method: 'POST' })
        jobId = playedJob?.id || jobId
        status = 'running'
        warningMsg = ''
      } catch (playErr) {
        status = 'needs_check'
        warningMsg =
          'Chưa xác nhận lệnh bắt đầu job; hàng chờ giữ nguyên, không tự gửi lại.'
      }
    } else {
      status = 'needs_check'
      warningMsg =
        'Chưa xác nhận lệnh bắt đầu job; hàng chờ giữ nguyên, không tự gửi lại.'
    }
  } else {
    status = 'queued'
    warningMsg = 'Đang nằm trong hàng chờ (chờ lượt chạy trước hoàn tất).'
  }

  const item = {
    runId,
    cycleKey: suite.cycleKey,
    suiteId: suite.id,
    suiteName: suite.name,
    caseKey,
    tcCount,
    pipelineId,
    jobId,
    gitSha,
    status,
    warningMsg,
    synced: false,
    createdAt: new Date().toISOString(),
  }

  saveGmsQueueItem(item)
  return item
}

// Recheck a specific queue item or all active queue items against GitLab & Jira
export async function recheckGmsQueue(targetRunId = null) {
  const cfg = getGmsGitlabConfig()
  const allQueue = getGmsQueueItems()
  const activeItems = allQueue.filter((q) =>
    targetRunId ? q.runId === targetRunId : ['running', 'queued', 'needs_check'].includes(q.status)
  )

  if (!cfg.token) {
    // Even without GitLab token, if user clicks "Kiểm tra lại đồng bộ", we can sync the cycle from Jira!
    for (const item of activeItems) {
      try {
        const snap = await syncGmsCycle(item.cycleKey)
        const matchedCases = (snap.cases || []).filter(
          (c) =>
            (item.runId && c.runId === item.runId) ||
            (item.pipelineId && c.pipelineId === item.pipelineId)
        )
        if (matchedCases.length > 0) {
          saveGmsQueueItem({
            ...item,
            status: 'completed',
            synced: true,
            warningMsg: '',
          })
        }
      } catch { }
    }
    return getGmsQueueItems()
  }

  for (const item of activeItems) {
    if (!item.pipelineId) continue
    try {
      const [pipeline, jobs] = await Promise.all([
        gitlabFetch(`/pipelines/${item.pipelineId}`),
        gitlabFetch(`/pipelines/${item.pipelineId}/jobs`),
      ])

      const gmsJob = Array.isArray(jobs)
        ? jobs.find((j) => j.name === 'test:gms-cycle') || jobs[0]
        : null
      const jobStatus = gmsJob?.status || pipeline?.status || ''
      const jobId = gmsJob?.id || item.jobId
      const gitSha = pipeline?.sha || item.gitSha

      if (['running', 'pending', 'preparing', 'created', 'waiting_for_resource'].includes(jobStatus)) {
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: 'running',
          warningMsg:
            jobStatus === 'waiting_for_resource'
              ? 'Đang chờ tài nguyên runner (resource_group: qc-automation)...'
              : '',
        })
      } else if (jobStatus === 'manual') {
        // Still manual -> has not been started yet
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: item.status === 'queued' ? 'queued' : 'needs_check',
          warningMsg:
            item.status === 'queued'
              ? 'Đang chờ trong hàng đợi để bắt đầu job.'
              : 'Chưa xác nhận lệnh bắt đầu job; hàng chờ giữ nguyên, không tự gửi lại.',
        })
      } else if (jobStatus === 'success') {
        const snap = await syncGmsCycle(item.cycleKey)
        const matched = (snap.cases || []).some(
          (c) =>
            (item.runId && c.runId === item.runId) ||
            (item.pipelineId && c.pipelineId === item.pipelineId)
        )
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: 'completed',
          synced: matched,
          warningMsg: '',
        })
      } else if (['failed', 'canceled', 'skipped'].includes(jobStatus)) {
        const snap = await syncGmsCycle(item.cycleKey)
        const matched = (snap.cases || []).some(
          (c) =>
            (item.runId && c.runId === item.runId) ||
            (item.pipelineId && c.pipelineId === item.pipelineId)
        )
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: 'needs_check',
          synced: matched,
          warningMsg: matched
            ? 'Job kết thúc có TC Fail (đã đồng bộ lên Jira). Vui lòng kiểm tra kết quả hoặc kết thúc lượt lỗi.'
            : 'Chưa xác nhận lệnh bắt đầu job hoặc lượt chạy bị gián đoạn; hàng chờ giữ nguyên, không tự gửi lại.',
        })
      }
    } catch (e) {
      console.error(`Lỗi kiểm tra pipeline #${item.pipelineId}:`, e.message)
    }
  }

  // Advance queue if no item is currently 'running' or 'needs_check'
  const updatedQueue = getGmsQueueItems()
  const stillBlocking = updatedQueue.some((q) => ['running', 'needs_check'].includes(q.status))
  if (!stillBlocking && cfg.token) {
    const nextQueued = updatedQueue.find((q) => q.status === 'queued')
    if (nextQueued && nextQueued.jobId) {
      try {
        await gitlabFetch(`/jobs/${nextQueued.jobId}/play`, { method: 'POST' })
        saveGmsQueueItem({
          ...nextQueued,
          status: 'running',
          warningMsg: '',
        })
      } catch {
        saveGmsQueueItem({
          ...nextQueued,
          status: 'needs_check',
          warningMsg: 'Chưa xác nhận lệnh bắt đầu job; hàng chờ giữ nguyên, không tự gửi lại.',
        })
      }
    }
  }

  return getGmsQueueItems()
}

// Manually confirm/play a job that is stuck in manual state
export async function playGmsQueueJob(runId) {
  const item = getGmsQueueItems().find((q) => q.runId === runId)
  if (!item) throw new Error('Không tìm thấy lượt chạy trong hàng chờ')

  let jobId = item.jobId
  if (!jobId && item.pipelineId) {
    const jobs = await gitlabFetch(`/pipelines/${item.pipelineId}/jobs`)
    const gmsJob = Array.isArray(jobs)
      ? jobs.find((j) => j.name === 'test:gms-cycle') || jobs[0]
      : null
    jobId = gmsJob?.id
  }
  if (!jobId) throw new Error('Không tìm thấy Job ID trên GitLab để bắt đầu')

  await gitlabFetch(`/jobs/${jobId}/play`, { method: 'POST' })
  saveGmsQueueItem({
    ...item,
    jobId,
    status: 'running',
    warningMsg: '',
  })
  return getGmsQueueItems()
}

// Finish/acknowledge an error or needs_check run ("Kết thúc lượt lỗi")
export async function finishGmsErrorRun(runId) {
  const item = getGmsQueueItems().find((q) => q.runId === runId)
  if (!item) throw new Error('Không tìm thấy lượt chạy')

  saveGmsQueueItem({
    ...item,
    status: 'dismissed',
    warningMsg: '',
  })

  // Try to advance next queued item if GitLab token is available
  try {
    await recheckGmsQueue()
  } catch { }

  return getGmsQueueItems()
}

export function buildGmsAutomationState() {
  const snapshots = getGmsCycleSnapshots()
  const queue = getGmsQueueItems()
  const gitlabConfig = getGmsGitlabConfig()
  const jiraEnv = getJiraEnv()
  const lastSync = getMeta('gms_last_sync')

  const activeQueue = queue.filter((q) =>
    ['running', 'queued', 'needs_check'].includes(q.status)
  )
  const historyQueue = queue
    .filter((q) => ['completed', 'dismissed'].includes(q.status))
    .slice(-20)
    .reverse()

  const cycles = GMS_SUITES.map((suite) => {
    const snap = snapshots[suite.cycleKey] || null
    const queueItem = activeQueue.find((q) => q.cycleKey === suite.cycleKey) || null

    const passCount = snap ? snap.passCount : 0
    const failCount = snap ? snap.failCount : 0
    const totalCases = suite.cases.length
    const notExecutedCount = snap ? snap.notExecutedCount : totalCases

    let statusNote = snap?.statusNote || ''
    if (suite.blockedReason) {
      statusNote = suite.blockedReason
    } else if (queueItem?.status === 'needs_check') {
      statusNote = 'Cần kiểm tra'
    } else if (queueItem?.status === 'running') {
      statusNote = 'Đang chạy CI/CD...'
    } else if (queueItem?.status === 'queued') {
      statusNote = 'Đang trong hàng chờ'
    }

    const cases = suite.cases.map((tc) => {
      const savedTc = snap?.cases?.find((c) => c.key === tc.key)
      return (
        savedTc || {
          key: tc.key,
          name: tc.name,
          title: tc.title,
          file: tc.file,
          identity: tc.identity,
          executionId: null,
          status: 'Not Executed',
          durationMs: 0,
          startedAt: null,
          endedAt: null,
          comment: '',
          runId: null,
          pipelineId: null,
          gitSha: null,
          passedSteps: 0,
          totalSteps: 0,
          videoFilename: null,
          steps: [],
        }
      )
    })

    const effectivePipelineId = queueItem?.pipelineId || snap?.pipelineId || null
    const effectiveGitSha = queueItem?.gitSha || snap?.gitSha || ''
    const effectiveRunAt = queueItem?.createdAt || snap?.latestRunAt || null
    const effectiveRunTcCount = queueItem?.tcCount || snap?.latestRunTcCount || 0

    return {
      id: suite.id,
      project: suite.project,
      name: suite.name,
      cycleKey: suite.cycleKey,
      caseDirectory: suite.caseDirectory,
      executionEnvironment: suite.executionEnvironment,
      blockedReason: suite.blockedReason || null,
      jiraCycleUrl: `${jiraEnv.url}/secure/Tests.jspa#/testPlayer/${suite.cycleKey}`,
      passCount,
      failCount,
      notExecutedCount,
      totalCases,
      pipelineId: effectivePipelineId,
      pipelineUrl: effectivePipelineId
        ? `${gitlabConfig.repoWebUrl}/-/pipelines/${effectivePipelineId}`
        : null,
      gitSha: effectiveGitSha,
      gitCommitUrl: effectiveGitSha
        ? `${gitlabConfig.repoWebUrl}/-/commit/${effectiveGitSha}`
        : null,
      latestRunAt: effectiveRunAt,
      latestRunTcCount: effectiveRunTcCount,
      savedAt: snap?.savedAt || null,
      statusNote,
      activeQueueItem: queueItem,
      cases,
    }
  })

  const totalCycles = cycles.length
  const totalCases = cycles.reduce((sum, c) => sum + c.totalCases, 0)
  const totalPass = cycles.reduce((sum, c) => sum + c.passCount, 0)
  const totalFail = cycles.reduce((sum, c) => sum + c.failCount, 0)
  const totalNotExecuted = cycles.reduce((sum, c) => sum + c.notExecutedCount, 0)

  return {
    summary: {
      totalCycles,
      totalCases,
      totalPass,
      totalFail,
      totalNotExecuted,
      passRate: totalCases > 0 ? Math.round((totalPass / totalCases) * 100) : 0,
      lastSync,
    },
    config: {
      gitlabUrl: gitlabConfig.gitlabUrl,
      projectId: gitlabConfig.projectId,
      repoPath: gitlabConfig.repoPath,
      branch: gitlabConfig.branch,
      repoWebUrl: gitlabConfig.repoWebUrl,
      hasToken: gitlabConfig.hasToken,
      jiraUrl: jiraEnv.url,
    },
    activeQueue,
    historyQueue,
    cycles,
  }
}
