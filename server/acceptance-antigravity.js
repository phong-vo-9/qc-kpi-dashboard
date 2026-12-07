// Bridge from Dashboard UI -> Antigravity (ConversationService HTTP+JSON with agy CLI fallback)
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { parseIssueKey, fetchAcceptanceCardContext } from './acceptance-jira.js'
import { SESSIONS_DIR } from './acceptance-env.js'
import {
  getAcceptanceSessionById,
  getNextAcceptanceRoundNumber,
  saveAcceptanceSession,
} from './db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '..')
const BRIDGE_CONFIG_PATH = join(SESSIONS_DIR, 'antigravity-bridge.json')

function resolveAgyBinary() {
  const candidates = [
    process.env.AGY_BIN,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe') : '',
  ].filter(Boolean)

  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return 'agy'
}

function loadSavedBridgeConfig() {
  if (!existsSync(BRIDGE_CONFIG_PATH)) return {}
  try {
    return JSON.parse(readFileSync(BRIDGE_CONFIG_PATH, 'utf8')) || {}
  } catch {
    return {}
  }
}

export function saveBridgeConfigFromEnv() {
  if (!process.env.ANTIGRAVITY_LS_ADDRESS || !process.env.ANTIGRAVITY_CSRF_TOKEN) return false
  const payload = {
    lsAddress: process.env.ANTIGRAVITY_LS_ADDRESS,
    csrfToken: process.env.ANTIGRAVITY_CSRF_TOKEN,
    projectId: process.env.ANTIGRAVITY_PROJECT_ID || '',
    updatedAt: new Date().toISOString(),
  }
  writeFileSync(BRIDGE_CONFIG_PATH, JSON.stringify(payload, null, 2), 'utf8')
  return true
}

function getBridgeCredentials() {
  const saved = loadSavedBridgeConfig()
  const lsAddress = String(process.env.ANTIGRAVITY_LS_ADDRESS || saved.lsAddress || '').trim()
  const csrfToken = String(process.env.ANTIGRAVITY_CSRF_TOKEN || saved.csrfToken || '').trim()
  const projectId = String(process.env.ANTIGRAVITY_PROJECT_ID || saved.projectId || '').trim()
  const source = process.env.ANTIGRAVITY_LS_ADDRESS
    ? 'process_env'
    : saved.lsAddress
      ? 'bridge_file'
      : 'none'
  return { lsAddress, csrfToken, projectId, source }
}

async function pingConversationService({ lsAddress, csrfToken }) {
  if (!lsAddress || !csrfToken) return false
  try {
    const res = await fetch(`http://${lsAddress}/product.v1.ConversationService/ListConversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': csrfToken,
      },
      body: JSON.stringify({ pageSize: 1, includeArchived: false }),
      signal: AbortSignal.timeout(2500),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function getAntigravityBridgeStatus() {
  const creds = getBridgeCredentials()
  const conversationServiceReady = await pingConversationService(creds)
  const agyBin = resolveAgyBinary()
  const agyCliAvailable = agyBin !== 'agy' ? existsSync(agyBin) : true

  return {
    ready: conversationServiceReady || agyCliAvailable,
    preferredMode: conversationServiceReady ? 'conversation_service' : agyCliAvailable ? 'agy_cli' : 'unavailable',
    conversationServiceReady,
    agyCliAvailable,
    hasProjectId: Boolean(creds.projectId),
    source: creds.source,
  }
}

export function buildAcceptancePrompt({ cardInput, issueKey, environment = 'Canary', customNotes = '', summary = '', sessionId = '' }) {
  const lines = [
    `Dùng skill \`acceptance-test\` để nghiệm thu task Jira ${issueKey}${summary ? ` (${summary})` : ''} trên môi trường ${environment}.`,
    '',
    `- Link / Mã card Jira: ${cardInput || issueKey}`,
    `- Môi trường nghiệm thu: ${environment}`,
  ]
  if (sessionId) {
    lines.push(`- Dashboard Session ID (để đồng bộ 3 bước về UI): ${sessionId}`)
  }
  if (customNotes && String(customNotes).trim()) {
    lines.push(`- Ghi chú / dữ liệu mẫu bổ sung từ QC: ${String(customNotes).trim()}`)
  }
  lines.push(
    '',
    'Hãy thực hiện đúng quy trình skill `acceptance-test` và ĐỒNG BỘ kết quả về Dashboard bằng lệnh `sync-dashboard`:',
    '1. Đọc task Jira (Description, Comment QC Scope, Zephyr Test Cases), lập checklist nghiệm thu và đồng bộ lên Dashboard.',
    '2. Chạy kiểm thử thực tế trên GMS (dùng Vault + TOTP sẵn có), chụp ảnh evidence và bắt lỗi Console / API 4xx-5xx.',
    '3. Đồng bộ đầy đủ 3 phần (Checklist + Ảnh evidence, Draft Bug Sub-task nếu có lỗi, Draft Comment Jira) về Dashboard Session ID trên, đồng thời trình bày trong chat để tôi duyệt (trên Chat hoặc trên Dashboard) trước khi ghi lên Jira.'
  )
  return lines.join('\n')
}

export async function sendAcceptanceTaskToAntigravity(input = {}) {
  const rawCard = String(input.cardInput || input.issueKey || '').trim()
  const issueKey = parseIssueKey(rawCard)
  if (!issueKey) {
    throw new Error('Link hoặc mã card Jira không hợp lệ (VD: GOP-4654 hoặc https://jira.vexere.net/browse/GOP-4654).')
  }

  const environment = ['UAT', 'Canary', 'Production'].find(
    (e) => e.toLowerCase() === String(input.environment || 'Canary').toLowerCase()
  ) || 'Canary'

  const customNotes = String(input.customNotes || '').trim()
  let summary = String(input.summary || '').trim()

  // Pre-create (or reuse) a Dashboard Acceptance Session so Antigravity can sync all 3 steps back into SQLite
  let session = input.sessionId ? getAcceptanceSessionById(input.sessionId) : null
  if (!session || session.issueKey !== issueKey) {
    let jiraSnapshot = { key: issueKey, summary }
    try {
      jiraSnapshot = await fetchAcceptanceCardContext(rawCard)
      summary = jiraSnapshot.summary || summary
    } catch {
      // Keep minimal snapshot if Jira is slow/unreachable; Antigravity will fetch it in Step 1
    }
    session = saveAcceptanceSession({
      id: randomUUID(),
      issueKey,
      project: jiraSnapshot.project || issueKey.split('-')[0] || 'GOP',
      summary,
      roundNumber: getNextAcceptanceRoundNumber(issueKey),
      environment,
      status: 'running_antigravity',
      jiraSnapshot,
      customNotes,
      checklist: [],
    })
  } else {
    session = saveAcceptanceSession({
      ...session,
      environment,
      customNotes: customNotes || session.customNotes || '',
      status: 'running_antigravity',
    })
  }

  const title = `Nghiệm thu ${issueKey} (${environment})`
  const promptText = buildAcceptancePrompt({
    cardInput: rawCard,
    issueKey,
    environment,
    customNotes,
    summary: session.summary || summary,
    sessionId: session.id,
  })

  const creds = getBridgeCredentials()

  // Mode 1: Direct Antigravity ConversationService (creates a new conversation right in the Antigravity UI)
  if (creds.lsAddress && creds.csrfToken) {
    try {
      const body = {
        title,
        tags: ['acceptance-test', issueKey, environment],
        prompt: [{ text: promptText }],
      }
      if (creds.projectId) {
        body.projectId = creds.projectId
      }

      const res = await fetch(`http://${creds.lsAddress}/product.v1.ConversationService/CreateConversation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': creds.csrfToken,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      })

      if (res.ok) {
        const data = await res.json()
        const conv = data?.conversation || {}
        return {
          ok: true,
          mode: 'conversation_service',
          conversationId: conv.id || '',
          title,
          issueKey,
          environment,
          session,
          message: `Đã gửi ${issueKey} (${environment}) sang Antigravity! Kết quả 3 bước sẽ tự đồng bộ về phiên Vòng ${session.roundNumber} trên Dashboard.`,
        }
      }
    } catch {
      // Fall through to agy CLI fallback
    }
  }

  // Mode 2: Fallback via local `agy.exe` CLI (works even when Dashboard is started outside Antigravity IDE)
  const agyBin = resolveAgyBinary()
  const args = ['-p', promptText]
  if (creds.projectId) {
    args.unshift('--project', creds.projectId)
  }

  const child = spawn(agyBin, args, {
    cwd: REPO_ROOT,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  child.unref()

  return {
    ok: true,
    mode: 'agy_cli',
    conversationId: '',
    pid: child.pid || null,
    title,
    issueKey,
    environment,
    session,
    message: `Đã gửi ${issueKey} (${environment}) qua Antigravity CLI! Kết quả 3 bước sẽ tự đồng bộ về phiên Vòng ${session.roundNumber} trên Dashboard.`,
  }
}
