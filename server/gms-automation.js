import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  getMeta,
  setMeta,
  getTasksByKeys,
  saveGmsCycleSnapshot,
  getGmsCycleSnapshots,
  saveGmsQueueItem,
  getGmsQueueItems,
  deleteGmsQueueItem,
  recordGmsRunHistory,
  updateGmsRunHistoryRows,
  getGmsRunHistory,
  deleteGmsRunHistory,
  getGmsRegressionTasks,
  getGmsRegressionTaskById,
  getGmsRegressionTaskByIssueKey,
  saveGmsRegressionTask,
  deleteGmsRegressionTask,
  getGmsRegressionBatches,
  getGmsRegressionBatchById,
  saveGmsRegressionBatch,
} from './db.js'
import {
  TARGET_STABILITY_RATE,
  calcRate,
  toVietnamDateKey,
  parseVietnamDateBounds,
  groupRunsIntoSessions,
  aggregateReportData,
  computePeriodDeltas,
} from './gms-stability-engine.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const GMS_SUITES = JSON.parse(readFileSync(join(__dirname, 'gms-suites.json'), 'utf8'))
const GMS_TASK_CYCLES = JSON.parse(readFileSync(join(__dirname, 'gms-task-cycles.json'), 'utf8'))

const DEFAULT_GITLAB_URL = 'https://gitlab.vexere.net'
const DEFAULT_GITLAB_PROJECT_ID = '476'
const DEFAULT_GITLAB_REPO_PATH = 'anhduy.nguyen/vxr-playwright'
const PRODUCT_KB_REPO_URL = 'https://gitlab.vexere.net/SuongVXR/product-kb'

const GMS_MODULE_LABELS = {
  '01.tao-don-hang': 'Tạo đơn hàng',
  '02.cap-nhat-chinh-sua-don-hang': 'Cập nhật đơn hàng',
  '05.tim-kiem-don-hang': 'Tìm kiếm đơn hàng',
  '12.phoi-hang': 'Phơi hàng',
  '13.quan-ly-giao-nhan': 'Quản lý giao nhận',
  '15.loc-don-hang': 'Lọc đơn hàng',
  '18.bao-cao': 'Báo cáo',
  '19.cau-hinh-he-thong': 'Cấu hình hệ thống',
  '22.cau-hinh-don-hang': 'Cấu hình đơn hàng',
  '26.tac-vu-yeu-cau': 'Tác vụ yêu cầu',
  '27.kho-hang': 'Kho hàng',
}

const GMS_REGRESSION_META = {
  'SSD-C507': {
    displayName: 'Tạo đơn hàng',
    moduleId: 'don-hang-yeu-cau',
    moduleOrder: 1,
    moduleLabel: 'Đơn hàng & Yêu cầu',
  },
  'SSD-C495': {
    displayName: 'Cập nhật đơn hàng',
    moduleId: 'don-hang-yeu-cau',
    moduleOrder: 1,
    moduleLabel: 'Đơn hàng & Yêu cầu',
  },
  'SSD-C508': {
    displayName: 'Tạo và thu hồi yêu cầu',
    moduleId: 'don-hang-yeu-cau',
    moduleOrder: 1,
    moduleLabel: 'Đơn hàng & Yêu cầu',
  },
  'SSD-C494': {
    displayName: 'Ẩn yêu cầu khi hủy đơn',
    moduleId: 'don-hang-yeu-cau',
    moduleOrder: 1,
    moduleLabel: 'Đơn hàng & Yêu cầu',
  },
  'SSD-C504': {
    displayName: 'Nhập hàng',
    moduleId: 'kho-dieu-chuyen',
    moduleOrder: 2,
    moduleLabel: 'Kho & Điều chuyển',
  },
  'SSD-C498': {
    displayName: 'Chuyển kho',
    moduleId: 'kho-dieu-chuyen',
    moduleOrder: 2,
    moduleLabel: 'Kho & Điều chuyển',
  },
  'SSD-C499': {
    displayName: 'Chuyển kho mới',
    moduleId: 'kho-dieu-chuyen',
    moduleOrder: 2,
    moduleLabel: 'Kho & Điều chuyển',
  },
  'SSD-C496': {
    displayName: 'Chuyển hoàn',
    moduleId: 'kho-dieu-chuyen',
    moduleOrder: 2,
    moduleLabel: 'Kho & Điều chuyển',
  },
  'SSD-C497': {
    displayName: 'Chuyển hoàn mới',
    moduleId: 'kho-dieu-chuyen',
    moduleOrder: 2,
    moduleLabel: 'Kho & Điều chuyển',
  },
  'SSD-C503': {
    displayName: 'Lên hàng',
    moduleId: 'van-chuyen-phoi-hang',
    moduleOrder: 3,
    moduleLabel: 'Vận chuyển & Phơi hàng',
  },
  'SSD-C506': {
    displayName: 'Phơi hàng',
    moduleId: 'van-chuyen-phoi-hang',
    moduleOrder: 3,
    moduleLabel: 'Vận chuyển & Phơi hàng',
  },
  'SSD-C501': {
    displayName: 'Giao hàng',
    moduleId: 'giao-nhan-giao-hang',
    moduleOrder: 4,
    moduleLabel: 'Giao nhận & Giao hàng',
  },
  'SSD-C502': {
    displayName: 'Quản lý giao nhận',
    moduleId: 'giao-nhan-giao-hang',
    moduleOrder: 4,
    moduleLabel: 'Giao nhận & Giao hàng',
  },
  'SSD-C505': {
    displayName: 'Phím tắt',
    moduleId: 'he-thong-tien-ich',
    moduleOrder: 5,
    moduleLabel: 'Hệ thống & Tiện ích',
  },
  'SSD-C500': {
    displayName: 'Đổi mật khẩu lần đầu',
    moduleId: 'he-thong-tien-ich',
    moduleOrder: 5,
    moduleLabel: 'Hệ thống & Tiện ích',
  },
}

function resolveRegressionMeta(suite) {
  const m = GMS_REGRESSION_META[suite.cycleKey]
  if (m) return m
  return {
    displayName: suite.name,
    moduleId: 'other',
    moduleOrder: 99,
    moduleLabel: 'Khác',
  }
}

export function getGmsRegressionLocks() {
  try {
    const raw = getMeta('gms_regression_locks')
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function setGmsRegressionLock(cycleKey, locked, reason = '') {
  const suite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
  if (!suite) {
    throw new Error(`Không tìm thấy Regression suite ${cycleKey}`)
  }
  const locks = getGmsRegressionLocks()
  const trimmedReason = String(reason || '').trim()
  locks[cycleKey] = {
    locked: Boolean(locked),
    reason: Boolean(locked)
      ? trimmedReason || suite.blockedReason || 'Đã tạm khóa thủ công (không tính vào báo cáo).'
      : '',
    updatedAt: new Date().toISOString(),
  }
  setMeta('gms_regression_locks', JSON.stringify(locks))
  return locks[cycleKey]
}

function resolveEffectiveRegressionLock(suite, locksMap = null) {
  const locks = locksMap || getGmsRegressionLocks()
  const override = locks[suite.cycleKey]
  if (override && typeof override.locked === 'boolean') {
    return {
      isLocked: override.locked,
      reason: override.locked
        ? override.reason || suite.blockedReason || 'Đã tạm khóa thủ công (không tính vào báo cáo).'
        : null,
    }
  }
  if (suite.blockedReason) {
    return { isLocked: true, reason: suite.blockedReason }
  }
  return { isLocked: false, reason: null }
}

function resolveGmsModule(productKbPath = '') {
  const m = String(productKbPath || '').match(/modules\/([^/]+)/i)
  if (!m) {
    return { moduleId: 'other', moduleOrder: 999, moduleLabel: 'Khác' }
  }
  const slug = m[1]
  const numMatch = slug.match(/^(\d+)\./)
  const moduleOrder = numMatch ? Number(numMatch[1]) : 999
  if (GMS_MODULE_LABELS[slug]) {
    return { moduleId: slug, moduleOrder, moduleLabel: GMS_MODULE_LABELS[slug] }
  }
  const fallbackLabel = slug
    .replace(/^\d+\./, '')
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
  return { moduleId: slug, moduleOrder, moduleLabel: fallbackLabel || 'Khác' }
}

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
  const tagMatch = text.match(/^\[([A-Z0-9_-]+)\]/i)

  return {
    runId: runMatch ? runMatch[1] : null,
    runTag: tagMatch ? tagMatch[1] : null,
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
  const regressionSuite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
  const taskSuite = regressionSuite ? null : GMS_TASK_CYCLES.find((s) => s.cycleKey === cycleKey)
  const suite = regressionSuite || taskSuite
  if (!suite) throw new Error(`Không tìm thấy cycle ${cycleKey} trong danh mục GMS`)

  const isTask = Boolean(taskSuite)
  const existingSnapshots = isTask ? getGmsCycleSnapshots() : null
  const existingSnap = isTask ? existingSnapshots[cycleKey] : null

  const [cycleData, resultsData, glMap] = await Promise.all([
    fetchJiraAtm(`testrun/${cycleKey}`),
    fetchJiraAtm(`testrun/${cycleKey}/testresults`),
    !isTask
      ? gitlabPipelinesMap !== null
        ? Promise.resolve(gitlabPipelinesMap)
        : fetchLatestGitlabGmsPipelines()
      : Promise.resolve({}),
  ])

  const cycleItems = Array.isArray(cycleData?.items) ? cycleData.items : []
  const allResults = Array.isArray(resultsData) ? resultsData : []

  let baseCases = suite.cases || []
  if (isTask) {
    // Dynamically derive test cases from Jira cycle items, caching TC titles from existing snapshot
    const cachedByKey = new Map((existingSnap?.cases || []).map((c) => [c.key, c]))
    const seen = new Set()
    const orderedKeys = []
    for (const item of cycleItems) {
      if (item.testCaseKey && !seen.has(item.testCaseKey)) {
        seen.add(item.testCaseKey)
        orderedKeys.push(item.testCaseKey)
      }
    }
    const missingTitleKeys = orderedKeys.filter((k) => !cachedByKey.get(k)?.title)
    const fetchedTitles = {}
    const titleBatchSize = 6
    for (let i = 0; i < missingTitleKeys.length; i += titleBatchSize) {
      const batch = missingTitleKeys.slice(i, i + titleBatchSize)
      const settled = await Promise.allSettled(
        batch.map(async (tcKey) => {
          const tcData = await fetchJiraAtm(`testcase/${encodeURIComponent(tcKey)}`)
          return { key: tcKey, name: tcData?.name || tcKey }
        })
      )
      for (const s of settled) {
        if (s.status === 'fulfilled') {
          fetchedTitles[s.value.key] = s.value.name
        }
      }
    }

    baseCases = orderedKeys.map((tcKey) => {
      const cached = cachedByKey.get(tcKey)
      const title = fetchedTitles[tcKey] || cached?.title || cached?.name || tcKey
      return {
        key: tcKey,
        name: title,
        title,
        file: cached?.file || '',
        identity: cached?.identity || '',
      }
    })
  }

  const mappedCases = baseCases.map((tc) => {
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
      comment: stripHtml(result?.comment || ''),
      runId: parsedMeta.runId,
      runTag: parsedMeta.runTag,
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
  const blockedCount = mappedCases.filter((c) => c.status === 'Blocked').length
  const notExecutedCount = Math.max(0, mappedCases.length - passCount - failCount - blockedCount)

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

  // Count how many TCs participated in that latest runId / pipelineId / runTag
  let latestRunTcCount = 0
  let latestRunHadFail = false
  if (latestCase) {
    const sameRunCases = mappedCases.filter((c) => {
      if (latestCase.runId && c.runId) return c.runId === latestCase.runId
      if (latestPipelineId && c.pipelineId) return c.pipelineId === latestPipelineId
      if (latestCase.runTag && c.runTag) return c.runTag === latestCase.runTag
      return false
    })
    latestRunTcCount = sameRunCases.length || 1
    latestRunHadFail = sameRunCases.some((c) => c.status === 'Fail')
  }

  const effectiveLock = !isTask ? resolveEffectiveRegressionLock(suite) : { isLocked: false, reason: null }

  let statusNote = ''
  if (effectiveLock.isLocked) {
    statusNote = effectiveLock.reason
  } else if (failCount > 0 || latestRunHadFail) {
    statusNote = 'Lượt chạy lỗi'
  } else if (blockedCount > 0) {
    statusNote = `${blockedCount} Blocked`
  } else if (notExecutedCount > 0) {
    statusNote = `${notExecutedCount} chưa Pass/Fail`
  }

  // Merge newer GitLab API pipeline info if a newer pipeline exists on main (for regression suites)
  const glPipeline = glMap ? glMap[suite.cycleKey] : null
  if (glPipeline && (!latestPipelineId || glPipeline.id > latestPipelineId)) {
    latestPipelineId = glPipeline.id
    if (glPipeline.sha) latestGitSha = glPipeline.sha
    if (glPipeline.createdAt) latestRunAt = glPipeline.createdAt
    latestRunTcCount = glPipeline.caseKey === 'ALL' ? mappedCases.length : 1
    if (!effectiveLock.isLocked) {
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
    category: isTask ? 'task' : 'regression',
    passCount,
    failCount,
    blockedCount,
    notExecutedCount,
    totalCases: mappedCases.length,
    pipelineId: latestPipelineId,
    gitSha: latestGitSha,
    latestRunAt,
    latestRunTcCount,
    statusNote,
    cases: mappedCases,
    savedAt,
  }

  saveGmsCycleSnapshot(snapshot)

  // Tự động lưu lịch sử chạy vào gms_run_history nếu không bị tạm khóa và có kết quả thực thi mới
  if (!effectiveLock.isLocked) {
    try {
      recordSnapshotToHistory(suite, snapshot, isTask, 'sync_detected')
    } catch (e) {
      console.error(`Lỗi lưu lịch sử chạy ${suite.cycleKey}:`, e.message)
    }
  }

  return snapshot
}

export async function syncAllGmsCycles() {
  // Fetch latest GitLab GMS pipelines once and pass to all regression cycles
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

export async function syncAllGmsTaskCycles() {
  const results = {}
  const batchSize = 4
  for (let i = 0; i < GMS_TASK_CYCLES.length; i += batchSize) {
    const batch = GMS_TASK_CYCLES.slice(i, i + batchSize)
    const settled = await Promise.allSettled(batch.map((s) => syncGmsCycle(s.cycleKey, {})))
    settled.forEach((res, idx) => {
      const key = batch[idx].cycleKey
      if (res.status === 'fulfilled') {
        results[key] = res.value
      } else {
        console.error(`Lỗi đồng bộ task cycle ${key}:`, res.reason?.message)
      }
    })
  }
  setMeta('gms_task_last_sync', new Date().toISOString())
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
export async function enqueueGmsRun({
  cycleKey,
  caseKey = 'ALL',
  batchId = '',
  continueOnFail,
}) {
  const regressionSuite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
  const taskSuite = regressionSuite ? null : GMS_TASK_CYCLES.find((s) => s.cycleKey === cycleKey)
  const suite = regressionSuite || taskSuite
  if (!suite) throw new Error(`Không tìm thấy cycle ${cycleKey}`)
  if (taskSuite && !taskSuite.ciSuiteId) {
    throw new Error(
      `Cycle ${cycleKey} chưa được port script CI PROD lên vxr-playwright (sẽ mở khóa ở Phase 2).`
    )
  }
  if (regressionSuite) {
    const lock = resolveEffectiveRegressionLock(regressionSuite)
    if (lock.isLocked) {
      throw new Error(`Cycle ${cycleKey} đang tạm khóa: ${lock.reason}`)
    }
  }

  const snapForTask = taskSuite ? getGmsCycleSnapshots()[cycleKey] : null
  const suiteCases = taskSuite ? (snapForTask?.cases || []) : suite.cases
  let tcCount = suiteCases.length || 1
  if (caseKey !== 'ALL') {
    const foundTc = suiteCases.find((c) => c.key === caseKey)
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

  // 1. Create pipeline on GitLab:
  //    - GMS Task cycles: omit AUTOMATION_QUEUE_V1=true so test:gms-task-cycle runs with `when: on_success`
  //      and GitLab natively serializes all queued runs via `resource_group: qc-automation`.
  //      This allows subsequent cycles to auto-continue on TC Fail AND finish completely even if the user's PC shuts down.
  //    - Regression cycles: keep AUTOMATION_QUEUE_V1=true (manual gate) for controlled batch orchestration.
  const isTaskSuite = Boolean(taskSuite)
  const effectiveContinueOnFail =
    continueOnFail !== undefined ? Boolean(continueOnFail) : isTaskSuite
  const pipelineVariables = isTaskSuite
    ? [
        { key: 'TMS_DASHBOARD_RUN', value: 'true' },
        { key: 'GMS_TASK_DASHBOARD_RUN', value: 'true' },
        { key: 'AUTOMATION_QUEUE_V1', value: 'false' },
        { key: 'TMS_PIPELINE_NAME', value: pipelineName },
        { key: 'GMS_SUITE_KEY', value: suite.ciSuiteId || suite.id },
        { key: 'GMS_TASK_CYCLE_KEY', value: suite.cycleKey },
        { key: 'GMS_TASK_SPEC_FILE', value: suite.specFile || '' },
        { key: 'GMS_RUN_ID', value: runId },
        { key: 'GMS_CASE_KEY', value: caseKey },
      ]
    : [
        { key: 'TMS_DASHBOARD_RUN', value: 'true' },
        { key: 'GMS_DASHBOARD_RUN', value: 'true' },
        { key: 'AUTOMATION_QUEUE_V1', value: 'true' },
        { key: 'TMS_PIPELINE_NAME', value: pipelineName },
        { key: 'GMS_SUITE_KEY', value: suite.id },
        { key: 'GMS_RUN_ID', value: runId },
        { key: 'GMS_CASE_KEY', value: caseKey },
      ]

  const pipeline = await gitlabFetch('/pipeline', {
    method: 'POST',
    body: JSON.stringify({
      ref: cfg.branch || 'main',
      variables: pipelineVariables,
    }),
  })

  const pipelineId = pipeline?.id
  const gitSha = pipeline?.sha || ''

  // 2. Find the test:gms-cycle or test:gms-task-cycle job in the newly created pipeline
  const expectedJobName = isTaskSuite ? 'test:gms-task-cycle' : 'test:gms-cycle'
  let gmsJob = null
  try {
    const jobs = await gitlabFetch(`/pipelines/${pipelineId}/jobs`)
    if (Array.isArray(jobs)) {
      gmsJob =
        jobs.find((j) => j.name === expectedJobName) ||
        jobs.find((j) => j.name === 'test:gms-cycle' || j.name === 'test:gms-task-cycle') ||
        jobs[0] ||
        null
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

  // 3. Start or queue the job
  if (isTaskSuite) {
    // GitLab auto-starts & serializes via resource_group: qc-automation (no manual /play needed)
    if (hasActiveHead || gmsJob?.status === 'waiting_for_resource') {
      status = 'queued'
      warningMsg =
        'Đang chờ trong hàng đợi GitLab CI (resource_group: qc-automation) — tự chạy tiếp khi có TC Fail và kể cả khi tắt máy.'
    } else {
      status = 'running'
      warningMsg = ''
    }
  } else if (!hasActiveHead) {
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
    batchId: batchId || '',
    continueOnFail: effectiveContinueOnFail,
    createdAt: new Date().toISOString(),
  }

  saveGmsQueueItem(item)
  return item
}

// Enqueue multiple cycles sequentially into GitLab CI queue
export async function enqueueGmsBatch({
  cycleKeys = [],
  continueOnFail = true,
} = {}) {
  const normalizedKeys = []
  const seen = new Set()
  for (const raw of Array.isArray(cycleKeys) ? cycleKeys : []) {
    const key = String(raw || '').trim()
    if (key && !seen.has(key)) {
      seen.add(key)
      normalizedKeys.push(key)
    }
  }

  if (normalizedKeys.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 task để thêm vào hàng chờ.')
  }

  const cfg = getGmsGitlabConfig()
  if (!cfg.token) {
    const err = new Error(
      'Chưa cấu hình GitLab API Token để kích hoạt CI/CD. Vui lòng nhập Token trong mục "Cấu hình CI".'
    )
    err.needConfig = true
    throw err
  }

  const existingQueue = getGmsQueueItems().filter((q) =>
    ['queued', 'running', 'needs_check'].includes(q.status)
  )
  const activeCycleKeys = new Set(existingQueue.map((q) => q.cycleKey))
  const locksMap = getGmsRegressionLocks()

  const targets = []
  const skipped = []

  for (const cycleKey of normalizedKeys) {
    const regressionSuite = GMS_SUITES.find((s) => s.cycleKey === cycleKey)
    const taskSuite = regressionSuite ? null : GMS_TASK_CYCLES.find((s) => s.cycleKey === cycleKey)
    const suite = regressionSuite || taskSuite

    if (!suite) {
      skipped.push({ cycleKey, reason: 'Không tìm thấy cycle trong danh mục GMS' })
      continue
    }
    if (taskSuite && !taskSuite.ciSuiteId) {
      skipped.push({ cycleKey, reason: 'Chưa sẵn sàng CI PROD' })
      continue
    }
    if (regressionSuite) {
      const lock = resolveEffectiveRegressionLock(regressionSuite, locksMap)
      if (lock.isLocked) {
        skipped.push({ cycleKey, reason: `Đang tạm khóa: ${lock.reason}` })
        continue
      }
    }
    if (activeCycleKeys.has(cycleKey)) {
      skipped.push({ cycleKey, reason: 'Đã có lượt chạy trong hàng chờ' })
      continue
    }

    targets.push(cycleKey)
  }

  if (targets.length === 0) {
    const reasonSummary = skipped
      .slice(0, 3)
      .map((s) => `${s.cycleKey} (${s.reason})`)
      .join(', ')
    throw new Error(
      `Không có task hợp lệ nào để thêm vào hàng chờ${reasonSummary ? `: ${reasonSummary}` : ''}.`
    )
  }

  const batchId = randomUUID()
  const enqueued = []
  const errors = []

  for (const cycleKey of targets) {
    try {
      const item = await enqueueGmsRun({
        cycleKey,
        caseKey: 'ALL',
        batchId,
        continueOnFail,
      })
      enqueued.push(item)
    } catch (e) {
      if (e.needConfig) throw e
      errors.push({ cycleKey, error: e.message })
    }
  }

  if (enqueued.length === 0) {
    throw new Error(
      errors.map((e) => `${e.cycleKey}: ${e.error}`).join(' ; ') ||
        'Không thể thêm task nào vào hàng chờ CI/CD.'
    )
  }

  return {
    batchId,
    enqueuedCount: enqueued.length,
    enqueued,
    skipped,
    errors,
  }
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

  const liveJobStatusByRunId = new Map()

  for (const item of activeItems) {
    if (!item.pipelineId) continue
    try {
      const [pipeline, jobs] = await Promise.all([
        gitlabFetch(`/pipelines/${item.pipelineId}`),
        gitlabFetch(`/pipelines/${item.pipelineId}/jobs`),
      ])

      const gmsJob = Array.isArray(jobs)
        ? jobs.find((j) => j.name === 'test:gms-cycle' || j.name === 'test:gms-task-cycle') || jobs[0]
        : null
      const jobStatus = gmsJob?.status || pipeline?.status || ''
      const jobId = gmsJob?.id || item.jobId
      const gitSha = pipeline?.sha || item.gitSha
      liveJobStatusByRunId.set(item.runId, jobStatus)

      if (jobStatus === 'waiting_for_resource') {
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: 'queued',
          warningMsg:
            'Đang chờ trong hàng đợi GitLab CI (resource_group: qc-automation) — tự chạy tiếp kể cả khi tắt máy.',
        })
      } else if (['running', 'pending', 'preparing', 'created'].includes(jobStatus)) {
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: 'running',
          warningMsg: '',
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
        const autoContinue = Boolean(item.continueOnFail) && matched && jobStatus === 'failed'
        saveGmsQueueItem({
          ...item,
          jobId,
          gitSha,
          status: autoContinue ? 'completed_fail' : 'needs_check',
          synced: matched,
          warningMsg: autoContinue
            ? 'Có TC Fail (đã đồng bộ Jira) — tự động chạy tiếp cycle kế tiếp.'
            : matched
            ? 'Job kết thúc có TC Fail (đã đồng bộ lên Jira). Vui lòng kiểm tra kết quả hoặc kết thúc lượt lỗi.'
            : 'Chưa xác nhận lệnh bắt đầu job hoặc lượt chạy bị gián đoạn; hàng chờ giữ nguyên, không tự gửi lại.',
        })
      }
    } catch (e) {
      console.error(`Lỗi kiểm tra pipeline #${item.pipelineId}:`, e.message)
    }
  }

  // Advance manual queue if no item is currently 'running', 'needs_check', or GitLab 'waiting_for_resource'
  const updatedQueue = getGmsQueueItems()
  const stillBlocking = updatedQueue.some(
    (q) =>
      ['running', 'needs_check'].includes(q.status) ||
      liveJobStatusByRunId.get(q.runId) === 'waiting_for_resource'
  )
  if (!stillBlocking && cfg.token) {
    const nextQueued = updatedQueue.find((q) => {
      if (q.status !== 'queued' || !q.jobId) return false
      const liveStatus = liveJobStatusByRunId.get(q.runId)
      if (liveStatus && liveStatus !== 'manual') return false
      return true
    })
    if (nextQueued) {
      let liveStatus = liveJobStatusByRunId.get(nextQueued.runId)
      if (!liveStatus && nextQueued.pipelineId) {
        try {
          const jobs = await gitlabFetch(`/pipelines/${nextQueued.pipelineId}/jobs`)
          const gmsJob = Array.isArray(jobs)
            ? jobs.find((j) => j.name === 'test:gms-cycle' || j.name === 'test:gms-task-cycle') || jobs[0]
            : null
          liveStatus = gmsJob?.status || ''
        } catch {}
      }
      if (liveStatus === 'manual') {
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
  }

  // Update regression batch statuses based on latest queue states
  refreshRegressionBatchStatuses()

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
      ? jobs.find((j) => j.name === 'test:gms-cycle' || j.name === 'test:gms-task-cycle') || jobs[0]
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
    .filter((q) => ['completed', 'completed_fail', 'dismissed'].includes(q.status))
    .slice(-20)
    .reverse()

  const regressionLocks = getGmsRegressionLocks()

  const cycles = GMS_SUITES.map((suite) => {
    const snap = snapshots[suite.cycleKey] || null
    const queueItem = activeQueue.find((q) => q.cycleKey === suite.cycleKey) || null
    const lock = resolveEffectiveRegressionLock(suite, regressionLocks)

    const passCount = snap ? snap.passCount : 0
    const failCount = snap ? snap.failCount : 0
    const blockedCount = snap
      ? Number(snap.blockedCount) || (snap.cases || []).filter((c) => c.status === 'Blocked').length
      : 0
    const totalCases = suite.cases.length
    const notExecutedCount = snap
      ? Math.max(0, totalCases - passCount - failCount - blockedCount)
      : totalCases

    let statusNote = snap?.statusNote || ''
    if (lock.isLocked) {
      statusNote = lock.reason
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

    const regMeta = resolveRegressionMeta(suite)
    const specFile = suite.cases?.[0]?.file || ''

    return {
      id: suite.id,
      project: suite.project,
      name: suite.name,
      displayName: regMeta.displayName,
      moduleId: regMeta.moduleId,
      moduleOrder: regMeta.moduleOrder,
      moduleLabel: regMeta.moduleLabel,
      specFile,
      cycleKey: suite.cycleKey,
      caseDirectory: suite.caseDirectory,
      executionEnvironment: suite.executionEnvironment,
      isLocked: lock.isLocked,
      blockedReason: lock.isLocked ? lock.reason : null,
      jiraCycleUrl: `${jiraEnv.url}/secure/Tests.jspa#/testPlayer/${suite.cycleKey}`,
      passCount,
      failCount,
      blockedCount,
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

  // Chỉ tính KPI tổng hợp trên các suite đang hoạt động (loại trừ các suite tạm khóa)
  const activeRegressionCycles = cycles.filter((c) => !c.isLocked)
  const totalCycles = cycles.length
  const activeCycles = activeRegressionCycles.length
  const totalCases = activeRegressionCycles.reduce((sum, c) => sum + c.totalCases, 0)
  const totalPass = activeRegressionCycles.reduce((sum, c) => sum + c.passCount, 0)
  const totalFail = activeRegressionCycles.reduce((sum, c) => sum + c.failCount, 0)
  const totalBlocked = activeRegressionCycles.reduce((sum, c) => sum + (c.blockedCount || 0), 0)
  const totalExecuted = totalPass + totalFail + totalBlocked
  const totalNotExecuted = activeRegressionCycles.reduce((sum, c) => sum + c.notExecutedCount, 0)
  const totalBlockedSuites = cycles.filter((c) => c.isLocked).length

  const regModuleMap = new Map()
  for (const c of cycles) {
    const mKey = c.moduleId || 'other'
    if (!regModuleMap.has(mKey)) {
      regModuleMap.set(mKey, {
        id: mKey,
        label: c.moduleLabel || 'Khác',
        order: c.moduleOrder ?? 99,
        count: 0,
      })
    }
    regModuleMap.get(mKey).count += 1
  }
  const regressionModules = [...regModuleMap.values()].sort((a, b) => a.order - b.order)

  // Task-based automation cycles (separated from Regression modules)
  const taskLastSync = getMeta('gms_task_last_sync')
  const allTaskKeys = GMS_TASK_CYCLES.flatMap((s) => s.taskKeys || [])
  const taskMetaByKey = getTasksByKeys(allTaskKeys)

  const taskCycles = GMS_TASK_CYCLES.map((suite) => {
    const snap = snapshots[suite.cycleKey] || null
    const queueItem = activeQueue.find((q) => q.cycleKey === suite.cycleKey) || null

    const cases = Array.isArray(snap?.cases) ? snap.cases : []
    const totalTaskCases = snap ? snap.totalCases : cases.length
    const passCount = snap ? snap.passCount : 0
    const failCount = snap ? snap.failCount : 0
    const blockedCount = snap ? (snap.blockedCount || 0) : 0
    const notExecutedCount = snap ? snap.notExecutedCount : 0

    let statusNote = snap?.statusNote || ''
    if (queueItem?.status === 'needs_check') {
      statusNote = 'Cần kiểm tra'
    } else if (queueItem?.status === 'running') {
      statusNote = 'Đang chạy CI/CD...'
    } else if (queueItem?.status === 'queued') {
      statusNote = 'Đang trong hàng chờ'
    }

    const effectivePipelineId = queueItem?.pipelineId || snap?.pipelineId || null
    const effectiveGitSha = queueItem?.gitSha || snap?.gitSha || ''
    const effectiveRunAt = queueItem?.createdAt || snap?.latestRunAt || null
    const effectiveRunTcCount = queueItem?.tcCount || snap?.latestRunTcCount || 0
    const latestRunTag = cases.find((c) => c.runTag)?.runTag || null

    const taskKeys = Array.isArray(suite.taskKeys) ? suite.taskKeys : []
    const primaryTaskKey = taskKeys[0] || null
    const dbTask = primaryTaskKey ? taskMetaByKey[primaryTaskKey] : null
    const taskInfo = primaryTaskKey
      ? {
          key: primaryTaskKey,
          summary: dbTask?.summary || suite.name,
          status: dbTask?.status || 'Released',
          sprint: dbTask?.sprint || '',
          assignedQC: dbTask?.assignedQC || '',
          assignee: dbTask?.assignee || '',
          enddate: dbTask?.enddate || '',
        }
      : null

    const { moduleId, moduleOrder, moduleLabel } = resolveGmsModule(suite.productKbPath)

    return {
      id: suite.id,
      category: 'task',
      project: suite.project,
      name: suite.name,
      cycleKey: suite.cycleKey,
      taskKeys,
      primaryTaskKey,
      taskInfo,
      moduleId,
      moduleOrder,
      moduleLabel,
      specFile: suite.specFile || '',
      executionEnvironment: suite.executionEnvironment || 'prod',
      ciSuiteId: suite.ciSuiteId || null,
      ciReady: Boolean(suite.ciSuiteId),
      blockedReason: suite.ciSuiteId
        ? null
        : 'Chờ port script CI PROD lên vxr-playwright (Phase 2)',
      jiraCycleUrl: `${jiraEnv.url}/secure/Tests.jspa#/testPlayer/${suite.cycleKey}`,
      productKbUrl: suite.productKbPath
        ? `${PRODUCT_KB_REPO_URL}/-/tree/main/${suite.productKbPath}`
        : PRODUCT_KB_REPO_URL,
      passCount,
      failCount,
      blockedCount,
      notExecutedCount,
      totalCases: totalTaskCases,
      pipelineId: effectivePipelineId,
      pipelineUrl: effectivePipelineId
        ? `${gitlabConfig.repoWebUrl}/-/pipelines/${effectivePipelineId}`
        : null,
      gitSha: effectiveGitSha,
      gitCommitUrl: effectiveGitSha
        ? `${gitlabConfig.repoWebUrl}/-/commit/${effectiveGitSha}`
        : null,
      latestRunTag,
      latestRunAt: effectiveRunAt,
      latestRunTcCount: effectiveRunTcCount,
      savedAt: snap?.savedAt || null,
      statusNote,
      activeQueueItem: queueItem,
      cases,
    }
  })

  const taskTotalCycles = taskCycles.length
  const taskTotalCases = taskCycles.reduce((sum, c) => sum + c.totalCases, 0)
  const taskTotalPass = taskCycles.reduce((sum, c) => sum + c.passCount, 0)
  const taskTotalFail = taskCycles.reduce((sum, c) => sum + c.failCount, 0)
  const taskTotalBlocked = taskCycles.reduce((sum, c) => sum + c.blockedCount, 0)
  const taskTotalExecuted = taskTotalPass + taskTotalFail + taskTotalBlocked
  const taskTotalNotExecuted = taskCycles.reduce((sum, c) => sum + c.notExecutedCount, 0)

  const moduleMap = new Map()
  const sprintMap = new Map()
  for (const tc of taskCycles) {
    const mKey = tc.moduleId || 'other'
    if (!moduleMap.has(mKey)) {
      moduleMap.set(mKey, {
        id: mKey,
        label: tc.moduleLabel || 'Khác',
        order: tc.moduleOrder ?? 999,
        count: 0,
      })
    }
    moduleMap.get(mKey).count += 1

    const sp = tc.taskInfo?.sprint || 'Chưa gắn Sprint'
    sprintMap.set(sp, (sprintMap.get(sp) || 0) + 1)
  }

  const taskModules = [...moduleMap.values()].sort(
    (a, b) => b.count - a.count || a.order - b.order
  )
  const taskSprints = [...sprintMap.entries()].map(([name, count]) => ({ name, count }))

  const regressionTasks = buildRegressionTasksView({
    cycles,
    queue,
    jiraUrl: jiraEnv.url,
  })

  return {
    summary: {
      totalCycles,
      activeCycles,
      totalCases,
      totalPass,
      totalFail,
      totalBlocked,
      totalExecuted,
      totalNotExecuted,
      totalBlockedSuites,
      passRate: calcRate(totalPass, totalExecuted),
      executionCoverage: calcRate(totalExecuted, totalCases),
      lastSync,
      modules: regressionModules,
    },
    config: {
      gitlabUrl: gitlabConfig.gitlabUrl,
      projectId: gitlabConfig.projectId,
      repoPath: gitlabConfig.repoPath,
      branch: gitlabConfig.branch,
      repoWebUrl: gitlabConfig.repoWebUrl,
      productKbUrl: PRODUCT_KB_REPO_URL,
      hasToken: gitlabConfig.hasToken,
      jiraUrl: jiraEnv.url,
    },
    activeQueue,
    historyQueue,
    cycles,
    regressionTasks,
    taskAutomation: {
      summary: {
        totalCycles: taskTotalCycles,
        totalCases: taskTotalCases,
        totalPass: taskTotalPass,
        totalFail: taskTotalFail,
        totalBlocked: taskTotalBlocked,
        totalExecuted: taskTotalExecuted,
        totalNotExecuted: taskTotalNotExecuted,
        passRate: calcRate(taskTotalPass, taskTotalExecuted),
        executionCoverage: calcRate(taskTotalExecuted, taskTotalCases),
        lastSync: taskLastSync,
        modules: taskModules,
        sprints: taskSprints,
      },
      productKbUrl: PRODUCT_KB_REPO_URL,
      cycles: taskCycles,
    },
  }
}

// ─── Run History & Stability Report (Separated: regression vs task) ─────────

function extractCaseFailureReason(c) {
  if (!c) return ''
  const failedStep = (c.steps || []).find(
    (st) => st.status === 'Fail' || st.status === 'Blocked'
  )
  if (failedStep?.actualResult) return String(failedStep.actualResult).slice(0, 260)
  return String(c.comment || '')
    .replace(/^GMS CI Run [^;]+;\s*/i, '')
    .replace(/^pipeline \d+;\s*/i, '')
    .slice(0, 260)
}

function buildHistoryEntryFromSnapshot(suite, snap, isTask, triggerSource = 'sync_detected', note = '') {
  const cases = Array.isArray(snap?.cases) ? snap.cases : []
  const passCount = Number(snap?.passCount) || 0
  const failCount = Number(snap?.failCount) || 0
  const blockedCount = Number(snap?.blockedCount) || 0
  const notExecutedCount = Number(snap?.notExecutedCount) || 0
  const totalCases = Number(snap?.totalCases) || cases.length
  const executed = passCount + failCount + blockedCount
  if (executed === 0 && triggerSource !== 'manual_snapshot') return null

  // New formula: Pass / Executed (excludes Not Executed)
  const passRate = calcRate(passCount, executed)

  const pipelineId = snap?.pipelineId || null
  // Identify which TCs actually ran in this latest pipeline / runId to prevent rerun double-counting
  const executedCases = cases.filter((c) => ['Pass', 'Fail', 'Blocked'].includes(c.status))
  const sortedExecuted = [...executedCases].sort((a, b) => {
    const tA = Date.parse(a.endedAt || a.startedAt || '') || 0
    const tB = Date.parse(b.endedAt || b.startedAt || '') || 0
    if (tB !== tA) return tB - tA
    return (b.pipelineId || 0) - (a.pipelineId || 0)
  })
  const latestCase = sortedExecuted[0] || null
  const runId = latestCase?.runId || cases.find((c) => c.runId)?.runId || ''

  let inRunCases = []
  if (pipelineId) {
    inRunCases = executedCases.filter((c) => Number(c.pipelineId) === Number(pipelineId))
  }
  if (inRunCases.length === 0 && latestCase?.runId) {
    inRunCases = executedCases.filter((c) => c.runId === latestCase.runId)
  }
  if (inRunCases.length === 0 && latestCase?.runTag) {
    inRunCases = executedCases.filter((c) => c.runTag === latestCase.runTag)
  }

  let queueItemForPipeline = null
  if (pipelineId) {
    try {
      queueItemForPipeline = getGmsQueueItems().find(
        (q) => Number(q.pipelineId) === Number(pipelineId) && q.cycleKey === suite.cycleKey
      )
    } catch {}
  }

  let runScope = 'full'
  if (triggerSource === 'manual_snapshot') {
    runScope = 'snapshot'
  } else if (queueItemForPipeline && queueItemForPipeline.caseKey && queueItemForPipeline.caseKey !== 'ALL') {
    runScope = 'rerun_case'
    const matchedSingle = executedCases.filter((c) => c.key === queueItemForPipeline.caseKey)
    if (matchedSingle.length > 0) inRunCases = matchedSingle
  } else if (inRunCases.length > 0 && inRunCases.length < executed) {
    runScope = inRunCases.length === 1 ? 'rerun_case' : 'partial'
  }

  const inRunKeySet = new Set(inRunCases.map((c) => c.key))
  const isPartial = runScope === 'rerun_case' || runScope === 'partial'
  const scopedCases = isPartial && inRunCases.length > 0 ? inRunCases : executedCases
  const runPassCount = scopedCases.filter((c) => c.status === 'Pass').length
  const runFailCount = scopedCases.filter((c) => c.status === 'Fail').length
  const runBlockedCount = scopedCases.filter((c) => c.status === 'Blocked').length
  const executedInRun = isPartial
    ? Math.max(1, runPassCount + runFailCount + runBlockedCount)
    : executed

  const durationMs = scopedCases.reduce((s, c) => s + (Number(c.durationMs) || 0), 0)

  const failedCases = cases
    .filter((c) => c.status === 'Fail' || c.status === 'Blocked')
    .map((c) => ({
      key: c.key,
      title: c.title || c.name || c.key,
      status: c.status,
      passedSteps: Number(c.passedSteps) || 0,
      totalSteps: Number(c.totalSteps) || 0,
      executionId: c.executionId || null,
      reason: extractCaseFailureReason(c),
    }))

  const caseOutcomes = executedCases.map((c) => ({
    key: c.key,
    title: c.title || c.name || c.key,
    status: c.status,
    durationMs: Number(c.durationMs) || 0,
    inRun: isPartial ? inRunKeySet.has(c.key) : true,
    executionId: c.executionId || null,
    ...(c.status === 'Fail' || c.status === 'Blocked'
      ? { reason: extractCaseFailureReason(c) }
      : {}),
  }))

  const regMeta = !isTask ? resolveRegressionMeta(suite) : null
  const taskMod = isTask ? resolveGmsModule(suite.productKbPath) : null

  const runAt = snap?.latestRunAt || snap?.savedAt || new Date().toISOString()

  // Dedup key for auto-recorded runs so syncing twice doesn't duplicate the same run
  let dedupKey = null
  if (triggerSource !== 'manual_snapshot') {
    const signature = pipelineId
      ? `pl:${pipelineId}`
      : runId
      ? `run:${runId}`
      : `ts:${runAt}|p:${passCount}|f:${failCount}|b:${blockedCount}`
    dedupKey = `${isTask ? 'task' : 'regression'}|${suite.cycleKey}|${signature}`
  }

  return {
    id: randomUUID(),
    category: isTask ? 'task' : 'regression',
    cycleKey: suite.cycleKey,
    suiteName: isTask ? suite.name : regMeta?.displayName || suite.name,
    moduleLabel: isTask ? taskMod?.moduleLabel || 'Khác' : regMeta?.moduleLabel || 'Khác',
    taskKey: isTask && Array.isArray(suite.taskKeys) ? suite.taskKeys[0] || '' : '',
    triggerSource,
    runId,
    pipelineId,
    gitSha: snap?.gitSha || '',
    passCount,
    failCount,
    blockedCount,
    notExecutedCount,
    totalCases,
    passRate,
    durationMs,
    failedCases,
    caseOutcomes,
    runScope,
    executedInRun,
    runPassCount,
    runFailCount,
    runBlockedCount,
    note,
    runAt,
    recordedAt: new Date().toISOString(),
    dedupKey,
  }
}

function recordSnapshotToHistory(suite, snap, isTask, triggerSource = 'sync_detected') {
  const entry = buildHistoryEntryFromSnapshot(suite, snap, isTask, triggerSource)
  if (!entry) return { inserted: false }
  return recordGmsRunHistory(entry)
}

let historyBackfillChecked = false

export function ensureGmsRunHistoryBackfilled() {
  if (historyBackfillChecked) return
  if (getMeta('gms_run_history_v2_backfilled') === '1') {
    historyBackfillChecked = true
    return
  }

  try {
    const queueItems = getGmsQueueItems()
    const queueByPipeline = new Map()
    for (const q of queueItems) {
      if (q.pipelineId) {
        queueByPipeline.set(`${q.cycleKey}|${q.pipelineId}`, q)
      }
    }

    const allReg = getGmsRunHistory({ category: 'regression', days: 0, includeManual: true, limit: 3000 })
    const allTask = getGmsRunHistory({ category: 'task', days: 0, includeManual: true, limit: 3000 })
    const allRows = [...allReg, ...allTask]

    const updates = []
    for (const row of allRows) {
      const executed = row.passCount + row.failCount + row.blockedCount
      const passRate = calcRate(row.passCount, executed)
      const q = row.pipelineId ? queueByPipeline.get(`${row.cycleKey}|${row.pipelineId}`) : null

      let runScope = row.triggerSource === 'manual_snapshot' ? 'snapshot' : 'full'
      let executedInRun = executed
      let runPassCount = row.passCount
      let runFailCount = row.failCount
      let runBlockedCount = row.blockedCount

      if (q && q.caseKey && q.caseKey !== 'ALL') {
        runScope = 'rerun_case'
        executedInRun = Math.max(1, Number(q.tcCount) || 1)
        const matchedFail = (row.failedCases || []).find((fc) => fc.key === q.caseKey)
        if (matchedFail) {
          if (matchedFail.status === 'Blocked') {
            runPassCount = 0
            runFailCount = 0
            runBlockedCount = 1
          } else {
            runPassCount = 0
            runFailCount = 1
            runBlockedCount = 0
          }
        } else {
          runPassCount = 1
          runFailCount = 0
          runBlockedCount = 0
        }
      }

      updates.push({
        id: row.id,
        passRate,
        runScope,
        executedInRun,
        runPassCount,
        runFailCount,
        runBlockedCount,
      })
    }

    if (updates.length > 0) {
      updateGmsRunHistoryRows(updates)
    }
    setMeta('gms_run_history_v2_backfilled', '1')
    historyBackfillChecked = true
  } catch (e) {
    console.error('Lỗi backfill lịch sử GMS Automation:', e.message)
  }
}

export function saveManualReportSnapshot({ category = 'regression', cycleKey = '', note = '' } = {}) {
  const isTask = category === 'task'
  const suites = isTask ? GMS_TASK_CYCLES : GMS_SUITES
  const locksMap = !isTask ? getGmsRegressionLocks() : {}
  const targetSuites = cycleKey
    ? suites.filter((s) => s.cycleKey === cycleKey)
    : suites
  const snapshots = getGmsCycleSnapshots()

  let savedCount = 0
  for (const suite of targetSuites) {
    // Không lưu vào báo cáo nếu Regression suite đang tạm khóa
    if (!isTask && resolveEffectiveRegressionLock(suite, locksMap).isLocked) {
      continue
    }
    const snap = snapshots[suite.cycleKey]
    if (!snap) continue

    const entry = buildHistoryEntryFromSnapshot(
      suite,
      snap,
      isTask,
      'manual_snapshot',
      String(note || '').trim()
    )
    if (entry) {
      entry.runAt = new Date().toISOString()
      recordGmsRunHistory(entry)
      savedCount += 1
    }
  }
  return { ok: true, category: isTask ? 'task' : 'regression', savedCount }
}

export function getGmsStabilityReport({
  category = 'regression',
  days = 30,
  fromDate = '',
  toDate = '',
  cycleKey = '',
  moduleId = '',
  sprint = '',
  mode = 'first_run',
  sessionWindow = 'same_day',
  includeManual = false,
} = {}) {
  ensureGmsRunHistoryBackfilled()

  const safeCat = category === 'task' ? 'task' : 'regression'
  const isTask = safeCat === 'task'
  const suites = isTask ? GMS_TASK_CYCLES : GMS_SUITES
  const safeMode = mode === 'final' || mode === 'raw' ? mode : 'first_run'
  const safeWindow =
    sessionWindow === '2h' || sessionWindow === 'none' ? sessionWindow : 'same_day'

  // Xác định danh sách các Regression suite đang tạm khóa để loại trừ khỏi báo cáo
  const locksMap = !isTask ? getGmsRegressionLocks() : {}
  const lockedKeys = new Set()
  const excludedLockedSuites = []
  if (!isTask) {
    for (const suite of suites) {
      const lock = resolveEffectiveRegressionLock(suite, locksMap)
      if (lock.isLocked) {
        lockedKeys.add(suite.cycleKey)
        const regMeta = resolveRegressionMeta(suite)
        excludedLockedSuites.push({
          cycleKey: suite.cycleKey,
          displayName: regMeta.displayName,
          moduleLabel: regMeta.moduleLabel,
          reason: lock.reason,
        })
      }
    }
  }

  // Ensure existing unlocked snapshots that have never been recorded yet are seeded once into history
  const snapshots = getGmsCycleSnapshots()
  for (const suite of suites) {
    if (lockedKeys.has(suite.cycleKey)) continue
    const snap = snapshots[suite.cycleKey]
    if (snap) {
      try {
        recordSnapshotToHistory(suite, snap, isTask, 'sync_detected')
      } catch {}
    }
  }

  // Build suite metadata map (moduleId, moduleOrder, moduleLabel, sprint)
  const taskMetaByKey = isTask
    ? getTasksByKeys(suites.flatMap((s) => s.taskKeys || []))
    : {}
  const suiteMetaByKey = new Map()
  const snapshotCasesByCycle = new Map()

  for (const s of suites) {
    if (lockedKeys.has(s.cycleKey)) continue
    const regMeta = !isTask ? resolveRegressionMeta(s) : null
    const taskMod = isTask ? resolveGmsModule(s.productKbPath) : null
    const primaryTaskKey = isTask && Array.isArray(s.taskKeys) ? s.taskKeys[0] || '' : ''
    const dbTask = primaryTaskKey ? taskMetaByKey[primaryTaskKey] : null
    const sprintName = isTask ? dbTask?.sprint || 'Chưa gắn Sprint' : ''

    suiteMetaByKey.set(s.cycleKey, {
      cycleKey: s.cycleKey,
      suiteName: isTask ? s.name : regMeta?.displayName || s.name,
      moduleId: isTask ? taskMod?.moduleId || 'other' : regMeta?.moduleId || 'other',
      moduleOrder: isTask ? taskMod?.moduleOrder ?? 999 : regMeta?.moduleOrder ?? 99,
      moduleLabel: isTask ? taskMod?.moduleLabel || 'Khác' : regMeta?.moduleLabel || 'Khác',
      taskKey: primaryTaskKey,
      sprint: sprintName,
    })

    const snap = snapshots[s.cycleKey]
    if (snap && Array.isArray(snap.cases)) {
      snapshotCasesByCycle.set(
        s.cycleKey,
        new Map(snap.cases.map((tc) => [tc.key, tc]))
      )
    }
  }

  // Resolve current period bounds & previous period bounds (for period-over-period delta)
  const { fromMs: parsedFromMs, toMs: parsedToMs } = parseVietnamDateBounds(fromDate, toDate)
  const hasCustomRange = parsedFromMs !== null || parsedToMs !== null
  const daysNum = Number(days) || 0

  let curFromMs = parsedFromMs
  let curToMs = parsedToMs
  let prevFromMs = null
  let prevToMs = null

  if (hasCustomRange) {
    const start = curFromMs ?? (curToMs - 30 * 24 * 60 * 60 * 1000)
    const end = curToMs ?? Date.now()
    const span = Math.max(24 * 60 * 60 * 1000, end - start)
    prevToMs = start - 1
    prevFromMs = start - span
  } else if (daysNum > 0) {
    const now = Date.now()
    const span = daysNum * 24 * 60 * 60 * 1000
    curFromMs = now - span
    curToMs = now
    prevToMs = curFromMs - 1
    prevFromMs = curFromMs - span
  }

  const enrichAndFilter = (rawRows) =>
    rawRows
      .filter((h) => !lockedKeys.has(h.cycleKey))
      .map((h) => {
        const meta = suiteMetaByKey.get(h.cycleKey)
        return {
          ...h,
          suiteName: meta?.suiteName || h.suiteName,
          moduleId: meta?.moduleId || 'other',
          moduleOrder: meta?.moduleOrder ?? 999,
          moduleLabel: meta?.moduleLabel || h.moduleLabel || 'Khác',
          taskKey: meta?.taskKey || h.taskKey || '',
          sprint: meta?.sprint || '',
        }
      })
      .filter((h) => {
        if (moduleId && moduleId !== 'all' && h.moduleId !== moduleId) return false
        if (isTask && sprint && sprint !== 'all' && h.sprint !== sprint) return false
        return true
      })

  const rawCurrent = getGmsRunHistory({
    category: safeCat,
    cycleKey,
    days: hasCustomRange ? 0 : daysNum,
    fromMs: curFromMs,
    toMs: curToMs,
    includeManual: Boolean(includeManual),
    limit: 2000,
  })
  const currentRuns = enrichAndFilter(rawCurrent)
  const currentSessions = groupRunsIntoSessions(currentRuns, safeWindow)

  const currentAgg = aggregateReportData({
    runs: currentRuns,
    sessions: currentSessions,
    mode: safeMode,
    snapshotCasesByCycle,
  })

  // Compute previous period overview for delta badges (when period is bounded)
  let deltas = null
  if (prevFromMs !== null && prevToMs !== null) {
    const rawPrev = getGmsRunHistory({
      category: safeCat,
      cycleKey,
      days: 0,
      fromMs: prevFromMs,
      toMs: prevToMs,
      includeManual: Boolean(includeManual),
      limit: 2000,
    })
    const prevRuns = enrichAndFilter(rawPrev)
    if (prevRuns.length > 0) {
      const prevSessions = groupRunsIntoSessions(prevRuns, safeWindow)
      const prevAgg = aggregateReportData({
        runs: prevRuns,
        sessions: prevSessions,
        mode: safeMode,
        snapshotCasesByCycle,
      })
      deltas = computePeriodDeltas(currentAgg.overview, prevAgg.overview)
    }
  }

  // Filter options for UI dropdowns
  const moduleOptMap = new Map()
  const sprintOptSet = new Set()
  const cycleOptions = []

  for (const meta of suiteMetaByKey.values()) {
    if (!moduleOptMap.has(meta.moduleId)) {
      moduleOptMap.set(meta.moduleId, {
        id: meta.moduleId,
        label: meta.moduleLabel,
        order: meta.moduleOrder,
        count: 0,
      })
    }
    moduleOptMap.get(meta.moduleId).count += 1
    if (isTask && meta.sprint) sprintOptSet.add(meta.sprint)

    cycleOptions.push({
      cycleKey: meta.cycleKey,
      label: isTask
        ? `${meta.taskKey || meta.cycleKey} — ${meta.suiteName}`
        : `${meta.cycleKey} — ${meta.suiteName}`,
      moduleId: meta.moduleId,
      moduleLabel: meta.moduleLabel,
      sprint: meta.sprint,
    })
  }

  const moduleOptions = [...moduleOptMap.values()].sort(
    (a, b) => a.order - b.order || a.label.localeCompare(b.label)
  )
  const sprintOptions = [...sprintOptSet]

  // Compact sessions list for Run Log (strip verbose caseOutcomes from child runs)
  const sessionsForUi = currentSessions.slice(0, 150).map((s) => ({
    ...s,
    runs: s.runs.map(({ caseOutcomes, ...rest }) => rest),
  }))
  const historyForUi = currentRuns.slice(0, 150).map(({ caseOutcomes, ...rest }) => rest)

  return {
    category: safeCat,
    days: hasCustomRange ? 0 : daysNum,
    fromDate: String(fromDate || ''),
    toDate: String(toDate || ''),
    cycleKey: cycleKey || 'all',
    moduleId: moduleId || 'all',
    sprint: sprint || 'all',
    mode: safeMode,
    sessionWindow: safeWindow,
    includeManual: Boolean(includeManual),
    targetRate: TARGET_STABILITY_RATE,
    excludedLockedSuites,
    overview: {
      ...currentAgg.overview,
      deltas,
    },
    trend: currentAgg.trend,
    moduleBreakdown: currentAgg.moduleBreakdown,
    cycleStability: currentAgg.cycleStability,
    flakyCases: currentAgg.flakyCases,
    sessions: sessionsForUi,
    history: historyForUi,
    cycleOptions,
    moduleOptions,
    sprintOptions,
  }
}

export function removeGmsReportEntry(id) {
  return deleteGmsRunHistory(id)
}

// ─── Sprint Regression Task Management (Jira + Zephyr TraceLinks + Batch Run + Confirmed Comment) ───

const GMS_AGILE_BOARD_ID = 40

async function jiraRequest(path, options = {}) {
  const { url } = getJiraEnv()
  const auth = getJiraAuthHeader()
  const isForm = options.body instanceof FormData
  const res = await fetch(`${url}${path}`, {
    ...options,
    headers: {
      Authorization: auth,
      Accept: 'application/json',
      ...(!isForm && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(options.timeoutMs || 25000),
  })
  const text = await res.text().catch(() => '')
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    let detail = ''
    if (data && typeof data === 'object') {
      const msgs = []
      if (Array.isArray(data.errorMessages) && data.errorMessages.length) {
        msgs.push(...data.errorMessages)
      }
      if (data.errors && typeof data.errors === 'object') {
        for (const [k, v] of Object.entries(data.errors)) {
          msgs.push(`${k}: ${v}`)
        }
      }
      if (data.message) msgs.push(data.message)
      detail = msgs.join(' | ')
    } else if (typeof data === 'string') {
      detail = data.slice(0, 300)
    }
    throw new Error(`Jira API lỗi (${res.status}) ${path}: ${detail || res.statusText}`)
  }
  return data
}

function toVietnamDateParts(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date()
  if (Number.isNaN(d.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const map = {}
  for (const p of parts) map[p.type] = p.value
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    isoDate: `${map.year}-${map.month}-${map.day}`,
    vnDate: `${map.day}/${map.month}/${map.year}`,
  }
}

function buildDefaultSummaryFromSprint(sprint) {
  if (!sprint?.name) {
    const today = toVietnamDateParts(new Date())
    return `[Regression Test] Sprint GMS - ${today?.vnDate || ''}`
  }
  const name = String(sprint.name).trim()
  // "GMS 01/12/2026 - 14/12/2026" -> "[Regression Test] Sprint GMS - 01/12/2026 → 14/12/2026"
  const m = name.match(/^GMS\s+(\d{1,2}\/\d{1,2}\/\d{4})\s*[-–→]\s*(\d{1,2}\/\d{1,2}\/\d{4})/i)
  if (m) {
    return `[Regression Test] Sprint GMS - ${m[1]} → ${m[2]}`
  }
  return `[Regression Test] Sprint ${name}`
}

function computeQuarterLabel(isoDate) {
  const p = toVietnamDateParts(isoDate || new Date())
  const month = p?.month || new Date().getMonth() + 1
  const year = p?.year || new Date().getFullYear()
  const q = Math.ceil(month / 3)
  return `Q${q}-${year}`
}

function resolveOrderedRegressionSuites(cycleKeys = []) {
  const keySet = new Set(
    (Array.isArray(cycleKeys) ? cycleKeys : [])
      .map((k) => String(k || '').trim().toUpperCase())
      .filter(Boolean)
  )
  const metaOrder = Object.keys(GMS_REGRESSION_META)
  // Order by logical business flow defined in GMS_REGRESSION_META (Tạo đơn -> Cập nhật -> ... -> Giao hàng)
  return GMS_SUITES.filter((s) => keySet.has(s.cycleKey.toUpperCase())).sort((a, b) => {
    const ia = metaOrder.indexOf(a.cycleKey)
    const ib = metaOrder.indexOf(b.cycleKey)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return GMS_SUITES.indexOf(a) - GMS_SUITES.indexOf(b)
  })
}

export function buildRegressionTaskDescription({ cycleKeys = [], priorityNotes = '', jiraUrl } = {}) {
  const baseUrl = String(jiraUrl || getJiraEnv().url || 'https://jira.vexere.net').replace(/\/$/, '')
  const suites = resolveOrderedRegressionSuites(cycleKeys)
  const lines = ['h2. Checklist theo module']

  suites.forEach((suite, idx) => {
    const meta = resolveRegressionMeta(suite)
    const displayName = meta.displayName || suite.name
    const cases = Array.isArray(suite.cases) ? suite.cases : []
    const cycleUrl = `${baseUrl}/secure/Tests.jspa#/testPlayer/${suite.cycleKey}`

    lines.push(`h3. ${idx + 1}. ${displayName} (${cases.length} testcase)`)
    lines.push('')
    lines.push(`*Test cycle:* [${suite.cycleKey} — ${displayName}|${cycleUrl}]`)

    for (const tc of cases) {
      const cleanTitle = String(tc.title || tc.name || tc.key)
        .replace(/^GMS PROD\s*-\s*[^-]+\s*-\s*/i, '')
        .trim()
      const suffix = cleanTitle.endsWith('.') ? '' : '.'
      lines.push(` * ${cleanTitle} (${tc.key})${suffix}`)
    }
    lines.push('')
  })

  const trimmedNotes = String(priorityNotes || '').trim()
  if (trimmedNotes) {
    lines.push('h2. Các điểm cần ưu tiên kiểm tra lại')
    for (const rawLine of trimmedNotes.split(/\r?\n/)) {
      const l = rawLine.trim()
      if (!l) continue
      if (/^[*#]\s+/.test(l)) {
        lines.push(` ${l}`)
      } else {
        lines.push(` * ${l}`)
      }
    }
  }

  return lines.join('\n').trim()
}

export async function getRegressionTaskCreateMeta() {
  const [sprintsRes, myselfRes] = await Promise.allSettled([
    jiraRequest(`/rest/agile/1.0/board/${GMS_AGILE_BOARD_ID}/sprint?state=active,future`),
    jiraRequest('/rest/api/2/myself'),
  ])

  const rawSprints =
    sprintsRes.status === 'fulfilled' && Array.isArray(sprintsRes.value?.values)
      ? sprintsRes.value.values
      : []

  const sprints = rawSprints
    .filter((s) => s && s.name && !/^bug backlog$/i.test(String(s.name).trim()))
    .map((s) => ({
      id: s.id,
      name: s.name,
      state: s.state,
      startDate: toVietnamDateParts(s.startDate)?.isoDate || '',
      endDate: toVietnamDateParts(s.endDate)?.isoDate || '',
      goal: s.goal || '',
    }))
    .sort((a, b) => {
      if (a.state === 'active' && b.state !== 'active') return -1
      if (b.state === 'active' && a.state !== 'active') return 1
      return (b.id || 0) - (a.id || 0)
    })

  const activeSprint = sprints.find((s) => s.state === 'active') || sprints[0] || null
  const myself =
    myselfRes.status === 'fulfilled' && myselfRes.value
      ? {
          key: myselfRes.value.key || '',
          name: myselfRes.value.name || '',
          displayName: myselfRes.value.displayName || myselfRes.value.name || '',
        }
      : null

  const quarterLabel = computeQuarterLabel(activeSprint?.startDate || new Date())
  const defaultLabels = [
    'AutomationTest',
    'RegressionTest',
    quarterLabel,
    'Review1',
    'TestCase1',
    'TestDesign1',
  ]

  // Default ticked modules: all currently unlocked Regression Modules
  const locksMap = getGmsRegressionLocks()
  const defaultCycleKeys = GMS_SUITES.filter(
    (s) => !resolveEffectiveRegressionLock(s, locksMap).isLocked
  ).map((s) => s.cycleKey)

  return {
    myself,
    sprints,
    activeSprint,
    defaults: {
      project: 'GOP',
      summary: buildDefaultSummaryFromSprint(activeSprint),
      sprintId: activeSprint?.id || null,
      sprintName: activeSprint?.name || '',
      startDate: activeSprint?.startDate || toVietnamDateParts(new Date())?.isoDate || '',
      endDate: activeSprint?.endDate || '',
      environment: 'Production',
      qcWeight: 5,
      labels: defaultLabels,
      cycleKeys: defaultCycleKeys,
    },
  }
}

async function linkCycleToJiraIssue(cycleKey, issueId, issueKey) {
  const resultBase = {
    cycleKey,
    issueKey,
    issueId: String(issueId || ''),
    linkedAt: new Date().toISOString(),
  }

  try {
    const current = await jiraRequest(
      `/rest/tests/1.0/testrun/${encodeURIComponent(cycleKey)}?fields=id,key,name,projectId,traceLinks`
    )
    const testRunId = current?.id
    const existingLinks = Array.isArray(current?.traceLinks) ? current.traceLinks : []

    if (existingLinks.some((l) => String(l.issueId) === String(issueId))) {
      return { ...resultBase, ok: true, status: 'linked', method: 'already_linked' }
    }

    const errors = []

    // Strategy 1: Zephyr internal PUT /rest/tests/1.0/testrun/{id} appending traceLinks (preserves old links)
    if (testRunId) {
      const mergedLinks = [
        ...existingLinks.map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          issueId: String(l.issueId),
          type: l.type?.id ? { id: l.type.id } : { id: 2 },
        })),
        {
          issueId: String(issueId),
          type: { id: 2, systemKey: 'RELATED' },
        },
      ]
      try {
        await jiraRequest(`/rest/tests/1.0/testrun/${testRunId}`, {
          method: 'PUT',
          body: JSON.stringify({
            id: testRunId,
            traceLinks: mergedLinks,
          }),
        })
        const verify = await jiraRequest(
          `/rest/tests/1.0/testrun/${encodeURIComponent(cycleKey)}?fields=id,traceLinks`
        )
        if (
          Array.isArray(verify?.traceLinks) &&
          verify.traceLinks.some((l) => String(l.issueId) === String(issueId))
        ) {
          return { ...resultBase, ok: true, status: 'linked', method: 'tests_put' }
        }
      } catch (e) {
        errors.push(`tests_put: ${e.message}`)
      }

      // Strategy 2: Zephyr internal POST /rest/tests/1.0/tracelink
      try {
        await jiraRequest('/rest/tests/1.0/tracelink', {
          method: 'POST',
          body: JSON.stringify({
            testRunId,
            issueId: Number(issueId),
            typeId: 2,
          }),
        })
        const verify = await jiraRequest(
          `/rest/tests/1.0/testrun/${encodeURIComponent(cycleKey)}?fields=id,traceLinks`
        )
        if (
          Array.isArray(verify?.traceLinks) &&
          verify.traceLinks.some((l) => String(l.issueId) === String(issueId))
        ) {
          return { ...resultBase, ok: true, status: 'linked', method: 'tracelink_post' }
        }
      } catch (e) {
        errors.push(`tracelink_post: ${e.message}`)
      }
    }

    // Strategy 3: ATM public API PUT /rest/atm/1.0/testrun/{cycleKey} (ONLY if cycle has no existing links so we never overwrite)
    if (existingLinks.length === 0) {
      try {
        await jiraRequest(`/rest/atm/1.0/testrun/${encodeURIComponent(cycleKey)}`, {
          method: 'PUT',
          body: JSON.stringify({ issueKey }),
        })
        const verify = await jiraRequest(
          `/rest/tests/1.0/testrun/${encodeURIComponent(cycleKey)}?fields=id,traceLinks`
        )
        if (
          Array.isArray(verify?.traceLinks) &&
          verify.traceLinks.some((l) => String(l.issueId) === String(issueId))
        ) {
          return { ...resultBase, ok: true, status: 'linked', method: 'atm_put' }
        }
      } catch (e) {
        errors.push(`atm_put: ${e.message}`)
      }
    }

    return {
      ...resultBase,
      ok: false,
      status: 'manual_required',
      error:
        errors.join(' ; ').slice(0, 350) ||
        'Zephyr không cho phép tự động gắn cycle khác project, vui lòng mở link cycle trong Description.',
    }
  } catch (e) {
    return {
      ...resultBase,
      ok: false,
      status: 'manual_required',
      error: e.message,
    }
  }
}

async function linkCyclesBatch(cycleKeys, issueId, issueKey) {
  const results = {}
  const batchSize = 3
  for (let i = 0; i < cycleKeys.length; i += batchSize) {
    const chunk = cycleKeys.slice(i, i + batchSize)
    const settled = await Promise.all(
      chunk.map((ck) => linkCycleToJiraIssue(ck, issueId, issueKey))
    )
    for (const r of settled) {
      results[r.cycleKey] = r
    }
  }
  return results
}

export async function createGmsRegressionTask(input = {}) {
  const rawCycleKeys = Array.isArray(input.cycleKeys) ? input.cycleKeys : []
  const validSuites = resolveOrderedRegressionSuites(rawCycleKeys)
  if (validSuites.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 Regression Module để tạo task.')
  }
  const orderedCycleKeys = validSuites.map((s) => s.cycleKey)
  const summary = String(input.summary || '').trim()
  if (!summary) {
    throw new Error('Vui lòng nhập tiêu đề (Summary) cho Task Regression.')
  }

  const priorityNotes = String(input.priorityNotes || '').trim()
  const description = String(input.description || '').trim() ||
    buildRegressionTaskDescription({
      cycleKeys: orderedCycleKeys,
      priorityNotes,
    })

  const environment = String(input.environment || 'Production').trim() || 'Production'
  const qcWeight = Number(input.qcWeight) > 0 ? Number(input.qcWeight) : 5
  const startDate = String(input.startDate || '').trim()
  const endDate = String(input.endDate || '').trim()
  const sprintId = input.sprintId ? Number(input.sprintId) : null
  const sprintName = String(input.sprintName || '').trim()
  const labels = Array.isArray(input.labels)
    ? Array.from(new Set(input.labels.map((l) => String(l || '').trim()).filter(Boolean)))
    : ['AutomationTest', 'RegressionTest', computeQuarterLabel(startDate)]

  let myself = null
  try {
    myself = await jiraRequest('/rest/api/2/myself')
  } catch { }

  const fields = {
    project: { key: 'GOP' },
    issuetype: { name: 'Task' },
    summary,
    description,
    priority: { name: 'Medium' },
    labels,
  }
  if (myself?.name) {
    fields.assignee = { name: myself.name }
    fields.reporter = { name: myself.name }
    fields.customfield_10503 = { name: myself.name }
  }
  if (sprintId && Number.isFinite(sprintId)) {
    fields.customfield_10107 = sprintId
  }
  if (environment) {
    fields.customfield_10500 = { value: environment }
  }
  if (qcWeight) {
    fields.customfield_13212 = qcWeight
  }
  if (startDate) {
    fields.customfield_11203 = startDate
  }
  if (endDate) {
    fields.customfield_11204 = endDate
    fields.duedate = endDate
  }

  const created = await jiraRequest('/rest/api/2/issue', {
    method: 'POST',
    body: JSON.stringify({ fields }),
  })

  const issueKey = created?.key
  const issueId = String(created?.id || '')
  if (!issueKey) {
    throw new Error('Jira không trả về mã task sau khi tạo.')
  }

  let linkedCycles = {}
  if (input.linkCycles !== false) {
    linkedCycles = await linkCyclesBatch(orderedCycleKeys, issueId, issueKey)
  }

  const task = saveGmsRegressionTask({
    id: randomUUID(),
    issueKey,
    issueId,
    summary,
    sprintId,
    sprintName,
    environment,
    qcWeight,
    startDate,
    endDate,
    labels,
    cycleKeys: orderedCycleKeys,
    linkedCycles,
    priorityNotes,
    description,
    status: 'created',
    jiraComments: [],
  })

  return {
    task,
    linkedCycles,
    state: buildGmsAutomationState(),
  }
}

export async function linkExistingGmsRegressionTask(input = {}) {
  const rawKey = String(input.issueKey || '').trim().toUpperCase()
  const keyMatch = rawKey.match(/[A-Z][A-Z0-9]+-\d+/)
  if (!keyMatch) {
    throw new Error('Mã Task Jira không hợp lệ (VD: GOP-4694).')
  }
  const issueKey = keyMatch[0]

  const existingLocal = getGmsRegressionTaskByIssueKey(issueKey)
  if (existingLocal) {
    throw new Error(`Task ${issueKey} đã được thêm vào danh sách quản lý Regression.`)
  }

  const rawCycleKeys = Array.isArray(input.cycleKeys) ? input.cycleKeys : []
  const validSuites = resolveOrderedRegressionSuites(rawCycleKeys)
  if (validSuites.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 Regression Module cho task này.')
  }
  const orderedCycleKeys = validSuites.map((s) => s.cycleKey)

  const issue = await jiraRequest(`/rest/api/2/issue/${encodeURIComponent(issueKey)}`)
  const f = issue?.fields || {}
  const issueId = String(issue?.id || '')
  const summary = f.summary || issueKey
  const sprintArr = Array.isArray(f.customfield_10107) ? f.customfield_10107 : []
  let sprintName = ''
  let sprintId = null
  if (sprintArr.length > 0) {
    const lastSp = String(sprintArr[sprintArr.length - 1] || '')
    const nameM = lastSp.match(/name=([^,\]]+)/)
    const idM = lastSp.match(/id=(\d+)/)
    if (nameM) sprintName = nameM[1].trim()
    if (idM) sprintId = Number(idM[1])
  }

  const priorityNotes = String(input.priorityNotes || '').trim()
  let description = f.description || ''
  if (input.updateDescription) {
    description = String(input.description || '').trim() ||
      buildRegressionTaskDescription({ cycleKeys: orderedCycleKeys, priorityNotes })
    await jiraRequest(`/rest/api/2/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      body: JSON.stringify({ fields: { description } }),
    })
  }

  let linkedCycles = {}
  if (input.linkCycles !== false && issueId) {
    linkedCycles = await linkCyclesBatch(orderedCycleKeys, issueId, issueKey)
  }

  const task = saveGmsRegressionTask({
    id: randomUUID(),
    issueKey,
    issueId,
    summary,
    sprintId,
    sprintName,
    environment: f.customfield_10500?.value || 'Production',
    qcWeight: Number(f.customfield_13212) || 5,
    startDate: f.customfield_11203 || '',
    endDate: f.customfield_11204 || f.duedate || '',
    labels: Array.isArray(f.labels) ? f.labels : [],
    cycleKeys: orderedCycleKeys,
    linkedCycles,
    priorityNotes,
    description,
    status: 'created',
    jiraComments: [],
  })

  return {
    task,
    linkedCycles,
    state: buildGmsAutomationState(),
  }
}

export async function updateGmsRegressionTask(taskId, input = {}) {
  const existing = getGmsRegressionTaskById(taskId)
  if (!existing) throw new Error('Không tìm thấy Task Regression.')

  const rawCycleKeys = Array.isArray(input.cycleKeys) ? input.cycleKeys : existing.cycleKeys
  const validSuites = resolveOrderedRegressionSuites(rawCycleKeys)
  if (validSuites.length === 0) {
    throw new Error('Task Regression phải có ít nhất 1 Regression Module.')
  }
  const orderedCycleKeys = validSuites.map((s) => s.cycleKey)
  const priorityNotes = input.priorityNotes !== undefined ? String(input.priorityNotes || '').trim() : existing.priorityNotes
  const summary = input.summary !== undefined ? String(input.summary || '').trim() || existing.summary : existing.summary

  let description = existing.description
  if (input.syncDescriptionToJira) {
    description = String(input.description || '').trim() ||
      buildRegressionTaskDescription({ cycleKeys: orderedCycleKeys, priorityNotes })
    await jiraRequest(`/rest/api/2/issue/${encodeURIComponent(existing.issueKey)}`, {
      method: 'PUT',
      body: JSON.stringify({
        fields: {
          summary,
          description,
        },
      }),
    })
  } else if (input.description !== undefined) {
    description = String(input.description || '')
  }

  let linkedCycles = { ...(existing.linkedCycles || {}) }
  if (input.linkNewCycles !== false && existing.issueId) {
    const needLink = orderedCycleKeys.filter((ck) => !linkedCycles[ck]?.ok)
    if (needLink.length > 0) {
      const newlyLinked = await linkCyclesBatch(needLink, existing.issueId, existing.issueKey)
      linkedCycles = { ...linkedCycles, ...newlyLinked }
    }
  }

  const updated = saveGmsRegressionTask({
    ...existing,
    summary,
    cycleKeys: orderedCycleKeys,
    linkedCycles,
    priorityNotes,
    description,
  })

  return {
    task: updated,
    state: buildGmsAutomationState(),
  }
}

export async function relinkGmsRegressionTaskCycles(taskId) {
  const existing = getGmsRegressionTaskById(taskId)
  if (!existing) throw new Error('Không tìm thấy Task Regression.')

  let issueId = existing.issueId
  if (!issueId) {
    const issue = await jiraRequest(`/rest/api/2/issue/${encodeURIComponent(existing.issueKey)}?fields=summary`)
    issueId = String(issue?.id || '')
  }
  if (!issueId) throw new Error(`Không lấy được Issue ID của ${existing.issueKey} từ Jira.`)

  const linkedCycles = await linkCyclesBatch(existing.cycleKeys || [], issueId, existing.issueKey)
  const updated = saveGmsRegressionTask({
    ...existing,
    issueId,
    linkedCycles,
  })

  return {
    task: updated,
    linkedCycles,
    state: buildGmsAutomationState(),
  }
}

export function removeGmsRegressionTask(taskId) {
  deleteGmsRegressionTask(taskId)
  return buildGmsAutomationState()
}

export async function runGmsRegressionTaskBatch(taskId, options = {}) {
  const task = getGmsRegressionTaskById(taskId)
  if (!task) throw new Error('Không tìm thấy Task Regression.')

  const mode = options.mode || 'all' // 'all' | 'failed_modules' | 'failed_cases' | 'selected'
  const continueOnFail = options.continueOnFail !== false
  const locksMap = getGmsRegressionLocks()
  const snapshots = getGmsCycleSnapshots()

  // Build target list of { cycleKey, caseKey }
  const targets = []
  const skipped = []

  const taskCycleKeys = Array.isArray(task.cycleKeys) ? task.cycleKeys : []

  if (mode === 'failed_cases') {
    const selectedCaseKeys = Array.isArray(options.caseKeys)
      ? new Set(options.caseKeys.map((k) => String(k).toUpperCase()))
      : null

    for (const ck of taskCycleKeys) {
      const suite = GMS_SUITES.find((s) => s.cycleKey === ck)
      if (!suite) continue
      const lock = resolveEffectiveRegressionLock(suite, locksMap)
      if (lock.isLocked) {
        skipped.push({ cycleKey: ck, reason: `Đang tạm khóa: ${lock.reason}` })
        continue
      }
      const snap = snapshots[ck]
      const failedCases = (snap?.cases || []).filter(
        (c) =>
          (c.status === 'Fail' || c.status === 'Blocked') &&
          (!selectedCaseKeys || selectedCaseKeys.has(String(c.key).toUpperCase()))
      )
      for (const tc of failedCases) {
        targets.push({ cycleKey: ck, caseKey: tc.key })
      }
    }
    if (targets.length === 0) {
      throw new Error('Không có Test Case Fail/Blocked nào để chạy lại.')
    }
  } else {
    let candidateCycles = taskCycleKeys
    if (mode === 'failed_modules') {
      candidateCycles = taskCycleKeys.filter((ck) => {
        const snap = snapshots[ck]
        if (!snap) return true
        return (snap.failCount || 0) > 0 || (snap.blockedCount || 0) > 0 || (snap.notExecutedCount || 0) > 0
      })
      if (candidateCycles.length === 0) {
        throw new Error('Tất cả các module trong task đã Pass 100%, không có module Fail/chưa chạy.')
      }
    } else if (mode === 'selected' && Array.isArray(options.cycleKeys) && options.cycleKeys.length > 0) {
      const wanted = new Set(options.cycleKeys)
      candidateCycles = taskCycleKeys.filter((ck) => wanted.has(ck))
    }

    for (const ck of candidateCycles) {
      const suite = GMS_SUITES.find((s) => s.cycleKey === ck)
      if (!suite) continue
      const lock = resolveEffectiveRegressionLock(suite, locksMap)
      if (lock.isLocked) {
        skipped.push({ cycleKey: ck, reason: `Đang tạm khóa: ${lock.reason}` })
        continue
      }
      targets.push({ cycleKey: ck, caseKey: options.caseKey || 'ALL' })
    }
  }

  if (targets.length === 0) {
    throw new Error('Không có module hợp lệ (đang mở khóa) nào để đưa vào hàng chờ chạy.')
  }

  const batchId = randomUUID()
  const enqueuedItems = []
  const errors = []

  for (const t of targets) {
    try {
      const item = await enqueueGmsRun({
        cycleKey: t.cycleKey,
        caseKey: t.caseKey,
        batchId,
        continueOnFail,
      })
      enqueuedItems.push(item)
    } catch (e) {
      if (e.needConfig) throw e
      errors.push({ cycleKey: t.cycleKey, caseKey: t.caseKey, error: e.message })
    }
  }

  if (enqueuedItems.length === 0) {
    throw new Error(
      errors.map((e) => `${e.cycleKey}${e.caseKey !== 'ALL' ? '/' + e.caseKey : ''}: ${e.error}`).join(' ; ') ||
        'Không thể thêm module nào vào hàng chờ CI/CD.'
    )
  }

  const batch = saveGmsRegressionBatch({
    id: batchId,
    taskId: task.id,
    issueKey: task.issueKey,
    batchType: mode,
    cycleKeys: Array.from(new Set(enqueuedItems.map((i) => i.cycleKey))),
    queueRunIds: enqueuedItems.map((i) => i.runId),
    continueOnFail,
    status: 'running',
    startedAt: new Date().toISOString(),
  })

  saveGmsRegressionTask({
    ...task,
    status: 'running',
  })

  return {
    batch,
    enqueuedCount: enqueuedItems.length,
    skipped,
    errors,
    state: buildGmsAutomationState(),
  }
}

function refreshRegressionBatchStatuses() {
  const batches = getGmsRegressionBatches()
  const runningBatches = batches.filter((b) => b.status === 'running')
  if (runningBatches.length === 0) return

  const queueByRunId = new Map(getGmsQueueItems().map((q) => [q.runId, q]))

  for (const batch of runningBatches) {
    const items = (batch.queueRunIds || []).map((id) => queueByRunId.get(id)).filter(Boolean)
    if (items.length === 0) continue

    const stillActive = items.some((q) => ['running', 'queued', 'needs_check'].includes(q.status))
    if (!stillActive) {
      const hadFail = items.some((q) => q.status === 'completed_fail' || q.status === 'dismissed')
      saveGmsRegressionBatch({
        ...batch,
        status: hadFail ? 'completed_with_fail' : 'completed',
        finishedAt: new Date().toISOString(),
      })

      const task = getGmsRegressionTaskById(batch.taskId)
      if (task) {
        saveGmsRegressionTask({
          ...task,
          status: 'completed',
        })
      }
    }
  }
}

function buildRegressionTasksView({ cycles = [], queue = [], jiraUrl = 'https://jira.vexere.net' } = {}) {
  const tasks = getGmsRegressionTasks()
  const allBatches = getGmsRegressionBatches()
  const cycleByKey = new Map(cycles.map((c) => [c.cycleKey, c]))
  const queueByRunId = new Map(queue.map((q) => [q.runId, q]))

  return tasks.map((task) => {
    const taskCycles = (task.cycleKeys || [])
      .map((ck) => cycleByKey.get(ck))
      .filter(Boolean)

    const batches = allBatches.filter((b) => b.taskId === task.id)
    const latestBatch = batches[0] || null

    // Compute live queue progress for this task (from latest running batch or any active queue item matching task cycles)
    const activeBatch = batches.find((b) => b.status === 'running') || null
    let batchProgress = null
    if (activeBatch) {
      const items = (activeBatch.queueRunIds || []).map((id) => queueByRunId.get(id)).filter(Boolean)
      const doneCount = items.filter((q) =>
        ['completed', 'completed_fail', 'dismissed'].includes(q.status)
      ).length
      const runningItem = items.find((q) => q.status === 'running') || null
      const needsCheckCount = items.filter((q) => q.status === 'needs_check').length
      batchProgress = {
        batchId: activeBatch.id,
        batchType: activeBatch.batchType,
        totalJobs: items.length,
        doneJobs: doneCount,
        needsCheckCount,
        runningCycleKey: runningItem?.cycleKey || null,
        runningCaseKey: runningItem?.caseKey || null,
        startedAt: activeBatch.startedAt,
      }
    }

    const totalCases = taskCycles.reduce((s, c) => s + (c.totalCases || 0), 0)
    const totalPass = taskCycles.reduce((s, c) => s + (c.passCount || 0), 0)
    const totalFail = taskCycles.reduce((s, c) => s + (c.failCount || 0), 0)
    const totalBlocked = taskCycles.reduce(
      (s, c) => s + (c.cases || []).filter((tc) => tc.status === 'Blocked').length,
      0
    )
    const totalExecuted = totalPass + totalFail + totalBlocked
    const totalNotExecuted = Math.max(0, totalCases - totalExecuted)
    const passRate = calcRate(totalPass, totalExecuted)
    const executionCoverage = calcRate(totalExecuted, totalCases)

    const failedCases = []
    for (const c of taskCycles) {
      for (const tc of c.cases || []) {
        if (tc.status === 'Fail' || tc.status === 'Blocked') {
          failedCases.push({
            cycleKey: c.cycleKey,
            moduleName: c.displayName || c.name,
            key: tc.key,
            title: tc.title || tc.name,
            status: tc.status,
            executionId: tc.executionId,
            passedSteps: tc.passedSteps,
            totalSteps: tc.totalSteps,
            comment: tc.comment || '',
            videoFilename: tc.videoFilename || null,
          })
        }
      }
    }

    const activeQueueForTask = queue.filter(
      (q) =>
        ['running', 'queued', 'needs_check'].includes(q.status) &&
        (task.cycleKeys || []).includes(q.cycleKey)
    )

    const linkedValues = Object.values(task.linkedCycles || {})
    const linkedOkCount = linkedValues.filter((v) => v?.ok).length

    return {
      ...task,
      jiraIssueUrl: `${jiraUrl}/browse/${task.issueKey}`,
      isRunning: activeQueueForTask.length > 0,
      activeQueueCount: activeQueueForTask.length,
      batchProgress,
      latestBatch,
      batchesCount: batches.length,
      linkedOkCount,
      metrics: {
        totalModules: taskCycles.length,
        totalCases,
        totalPass,
        totalFail,
        totalBlocked,
        totalExecuted,
        totalNotExecuted,
        passRate,
        executionCoverage,
      },
      failedCases,
      modules: taskCycles.map((c) => {
        const activeQ = activeQueueForTask.find((q) => q.cycleKey === c.cycleKey) || null
        const blockedInCycle = (c.cases || []).filter((tc) => tc.status === 'Blocked').length
        return {
          cycleKey: c.cycleKey,
          displayName: c.displayName || c.name,
          moduleLabel: c.moduleLabel,
          isLocked: c.isLocked,
          blockedReason: c.blockedReason,
          jiraCycleUrl: c.jiraCycleUrl,
          totalCases: c.totalCases,
          passCount: c.passCount,
          failCount: c.failCount,
          blockedCount: blockedInCycle,
          notExecutedCount: Math.max(0, c.totalCases - c.passCount - c.failCount - blockedInCycle),
          pipelineId: c.pipelineId,
          pipelineUrl: c.pipelineUrl,
          latestRunAt: c.latestRunAt,
          linkStatus: task.linkedCycles?.[c.cycleKey] || null,
          activeQueueItem: activeQ,
        }
      }),
    }
  })
}

export function buildGmsRegressionTaskReport(taskId) {
  const task = getGmsRegressionTaskById(taskId)
  if (!task) throw new Error('Không tìm thấy Task Regression.')

  const state = buildGmsAutomationState()
  const taskView = (state.regressionTasks || []).find((t) => t.id === taskId)
  const cycleByKey = new Map((state.cycles || []).map((c) => [c.cycleKey, c]))
  const selectedCycles = (task.cycleKeys || []).map((ck) => cycleByKey.get(ck)).filter(Boolean)

  let totalDurationMs = 0
  const moduleBreakdown = selectedCycles.map((c) => {
    const cases = c.cases || []
    const passCount = cases.filter((tc) => tc.status === 'Pass').length
    const failCount = cases.filter((tc) => tc.status === 'Fail').length
    const blockedCount = cases.filter((tc) => tc.status === 'Blocked').length
    const executedCases = passCount + failCount + blockedCount
    const notExecutedCount = Math.max(0, cases.length - executedCases)
    const durationMs = cases.reduce((s, tc) => s + (Number(tc.durationMs) || 0), 0)
    totalDurationMs += durationMs

    return {
      cycleKey: c.cycleKey,
      displayName: c.displayName || c.name,
      moduleLabel: c.moduleLabel,
      jiraCycleUrl: c.jiraCycleUrl,
      pipelineId: c.pipelineId,
      pipelineUrl: c.pipelineUrl,
      latestRunAt: c.latestRunAt,
      totalCases: cases.length,
      executedCases,
      passCount,
      failCount,
      blockedCount,
      notExecutedCount,
      passRate: calcRate(passCount, executedCases),
      executionCoverage: calcRate(executedCases, cases.length),
      durationMs,
      cases,
    }
  })

  const totalCases = moduleBreakdown.reduce((s, m) => s + m.totalCases, 0)
  const totalPass = moduleBreakdown.reduce((s, m) => s + m.passCount, 0)
  const totalFail = moduleBreakdown.reduce((s, m) => s + m.failCount, 0)
  const totalBlocked = moduleBreakdown.reduce((s, m) => s + m.blockedCount, 0)
  const totalExecuted = totalPass + totalFail + totalBlocked
  const totalNotExecuted = moduleBreakdown.reduce((s, m) => s + m.notExecutedCount, 0)
  const passRate = calcRate(totalPass, totalExecuted)
  const executionCoverage = calcRate(totalExecuted, totalCases)

  const issueCases = []
  for (const mod of moduleBreakdown) {
    for (const tc of mod.cases) {
      if (tc.status === 'Fail' || tc.status === 'Blocked') {
        const failedStep = (tc.steps || []).find((st) => st.status === 'Fail' || st.status === 'Blocked')
        const reason =
          failedStep?.actualResult ||
          tc.comment
            ?.replace(/^GMS CI Run [^;]+;\s*/i, '')
            ?.replace(/^pipeline \d+;\s*/i, '')
            ?.slice(0, 260) ||
          ''
        issueCases.push({
          cycleKey: mod.cycleKey,
          moduleName: mod.displayName,
          key: tc.key,
          title: tc.title || tc.name,
          status: tc.status,
          executionId: tc.executionId,
          passedSteps: tc.passedSteps,
          totalSteps: tc.totalSteps,
          reason,
          videoFilename: tc.videoFilename || null,
        })
      }
    }
  }

  // Generate default Jira Wiki Markup comment (exact GOP-4602 style)
  const todayVn = toVietnamDateParts(new Date())?.vnDate || ''
  const envLabel = task.environment || 'Production'
  const lines = [
    `*Báo cáo Auto Regression cập nhật ngày ${todayVn} – môi trường ${envLabel}*`,
    '',
    `*Tổng kết:* ${totalExecuted}/${totalCases} testcase đã chạy (${moduleBreakdown.length} module) — *${totalPass} PASS / ${totalFail} FAIL / ${totalBlocked} BLOCKED*${
      totalNotExecuted > 0 ? ` / ${totalNotExecuted} CHƯA CHẠY` : ''
    } (Pass rate: *${passRate}%* tính trên TC đã chạy).`,
    '',
    '*Kết quả theo module:*',
  ]

  for (const mod of moduleBreakdown) {
    let statusStr = ''
    if (mod.failCount === 0 && mod.blockedCount === 0 && mod.notExecutedCount === 0 && mod.totalCases > 0) {
      statusStr = `${mod.passCount}/${mod.totalCases} PASS`
    } else {
      const parts = []
      if (mod.passCount > 0) parts.push(`${mod.passCount} PASS`)
      if (mod.failCount > 0) parts.push(`${mod.failCount} FAIL`)
      if (mod.blockedCount > 0) parts.push(`${mod.blockedCount} BLOCKED`)
      if (mod.notExecutedCount > 0) parts.push(`${mod.notExecutedCount} CHƯA CHẠY`)
      statusStr = parts.join(' / ') || '0 testcase'
    }
    const pipelinePart =
      mod.pipelineId && mod.pipelineUrl
        ? ` — [Pipeline #${mod.pipelineId}|${mod.pipelineUrl}]`
        : ''
    lines.push(
      `* *[${mod.cycleKey} — ${mod.displayName}|${mod.jiraCycleUrl}]:* ${statusStr}${pipelinePart}.`
    )
  }

  if (issueCases.length > 0) {
    lines.push('')
    lines.push('*Các case Fail / Blocked cần theo dõi:*')
    for (const ic of issueCases) {
      const detail = ic.reason ? ` ${ic.reason}` : ` (${ic.title})`
      lines.push(`* *${ic.key} (${ic.moduleName}) – ${ic.status.toUpperCase()}:*${detail}`)
    }
  }

  lines.push('')
  lines.push(
    'Kết quả, chi tiết các bước và video evidence đã được đồng bộ trên Jira Zephyr Scale. Báo cáo tính theo *kết quả chạy mới nhất (lần cuối cùng) của từng testcase*, không cộng trùng các lần chạy.'
  )

  return {
    task: taskView || task,
    generatedAt: new Date().toISOString(),
    isRunning: Boolean(taskView?.isRunning),
    activeQueueCount: taskView?.activeQueueCount || 0,
    summary: {
      totalModules: moduleBreakdown.length,
      totalCases,
      totalExecuted,
      totalPass,
      totalFail,
      totalBlocked,
      totalNotExecuted,
      passRate,
      executionCoverage,
      totalDurationMs,
    },
    modules: moduleBreakdown.map(({ cases, ...rest }) => rest),
    issueCases,
    suggestedComment: lines.join('\n'),
    jiraComments: task.jiraComments || [],
  }
}

export async function postGmsRegressionTaskComment(taskId, input = {}) {
  const task = getGmsRegressionTaskById(taskId)
  if (!task) throw new Error('Không tìm thấy Task Regression.')

  let commentBody = String(input.commentBody || '').trim()
  if (!commentBody) {
    throw new Error('Nội dung comment không được để trống.')
  }

  let uploadedFilename = ''
  if (input.attachmentBase64) {
    const rawBase64 = String(input.attachmentBase64).replace(/^data:image\/\w+;base64,/, '')
    const buffer = Buffer.from(rawBase64, 'base64')
    if (buffer.length > 0) {
      const nowParts = toVietnamDateParts(new Date())
      const stamp = nowParts
        ? `${nowParts.year}${String(nowParts.month).padStart(2, '0')}${String(nowParts.day).padStart(2, '0')}`
        : Date.now()
      const filename =
        String(input.attachmentFilename || '').trim() ||
        `${task.issueKey}-${(task.environment || 'PROD').toUpperCase()}-Auto-Regression-Report-${stamp}.png`

      const form = new FormData()
      form.append('file', new Blob([buffer], { type: 'image/png' }), filename)

      const uploadRes = await jiraRequest(
        `/rest/api/2/issue/${encodeURIComponent(task.issueKey)}/attachments`,
        {
          method: 'POST',
          headers: { 'X-Atlassian-Token': 'no-check' },
          body: form,
          timeoutMs: 60000,
        }
      )
      const firstAtt = Array.isArray(uploadRes) ? uploadRes[0] : uploadRes
      uploadedFilename = firstAtt?.filename || filename

      if (!commentBody.includes(`!${uploadedFilename}`)) {
        commentBody += `\n\n*Hình test report tổng hợp:*\n!${uploadedFilename}|width=1200!`
      }
    }
  }

  const posted = await jiraRequest(
    `/rest/api/2/issue/${encodeURIComponent(task.issueKey)}/comment`,
    {
      method: 'POST',
      body: JSON.stringify({ body: commentBody }),
    }
  )

  const reportNow = buildGmsRegressionTaskReport(taskId)
  const commentRecord = {
    commentId: String(posted?.id || ''),
    postedAt: posted?.created || new Date().toISOString(),
    author: posted?.author?.displayName || '',
    attachmentFilename: uploadedFilename,
    summarySnapshot: reportNow.summary,
    body: commentBody,
  }

  const nextComments = [commentRecord, ...(task.jiraComments || [])]
  const updatedTask = saveGmsRegressionTask({
    ...task,
    jiraComments: nextComments,
  })

  return {
    ok: true,
    comment: commentRecord,
    task: updatedTask,
    state: buildGmsAutomationState(),
  }
}
