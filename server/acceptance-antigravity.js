// Bridge from Dashboard UI -> Antigravity (ConversationService HTTP+JSON)
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseIssueKey, fetchAcceptanceCardContext } from './acceptance-jira.js'
import { SESSIONS_DIR } from './acceptance-env.js'
import {
  getAcceptanceSessionById,
  getNextAcceptanceRoundNumber,
  saveAcceptanceSession,
} from './db.js'

const BRIDGE_CONFIG_PATH = join(SESSIONS_DIR, 'antigravity-bridge.json')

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

  return {
    ready: conversationServiceReady,
    preferredMode: conversationServiceReady ? 'conversation_service' : 'unavailable',
    conversationServiceReady,
    agyCliAvailable: false,
    hasProjectId: Boolean(creds.projectId),
    source: creds.source,
  }
}

async function dispatchPromptToAntigravity({ title, tags = [], promptText }) {
  const creds = getBridgeCredentials()

  if (!creds.lsAddress || !creds.csrfToken) {
    throw new Error(
      'Chưa có thông tin cầu nối Antigravity. Hãy mở 1 chat bất kỳ trong Antigravity (hoặc bật Dashboard từ Antigravity) để tự đồng bộ cầu nối rồi thử lại.'
    )
  }

  const body = {
    title,
    tags,
    prompt: [{ text: promptText }],
  }
  if (creds.projectId) {
    body.projectId = creds.projectId
  }

  let res
  try {
    res = await fetch(`http://${creds.lsAddress}/product.v1.ConversationService/CreateConversation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': creds.csrfToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    })
  } catch (err) {
    throw new Error(
      `Không kết nối được Antigravity tại ${creds.lsAddress} (có thể Antigravity vừa khởi động lại đổi cổng). Hãy mở 1 chat bất kỳ trong Antigravity để hook tự cập nhật cổng mới rồi bấm gửi lại. (${err.message})`
    )
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(
      `Antigravity ConversationService từ chối (${res.status}): ${errText.slice(0, 180) || 'CSRF token cũ sau khi restart — hãy mở 1 chat trong Antigravity để tự làm mới.'}`
    )
  }

  const data = await res.json()
  const conv = data?.conversation || {}
  return {
    mode: 'conversation_service',
    conversationId: conv.id || '',
    pid: null,
  }
}

function isWaiterAlive(sessionId) {
  const safeId = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '')
  if (!safeId) return false
  const heartbeatPath = join(SESSIONS_DIR, `waiter-${safeId}.json`)
  if (!existsSync(heartbeatPath)) return false
  try {
    const data = JSON.parse(readFileSync(heartbeatPath, 'utf8'))
    const updatedMs = Date.parse(data?.updatedAt || '')
    return Number.isFinite(updatedMs) && Date.now() - updatedMs < 12000
  } catch {
    return false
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
    lines.push(`- Dashboard Session ID (để đồng bộ về UI): ${sessionId}`)
  }
  if (customNotes && String(customNotes).trim()) {
    lines.push(`- Ghi chú / dữ liệu mẫu bổ sung từ QC: ${String(customNotes).trim()}`)
  }
  lines.push(
    '',
    'QUY TẮC BẮT BUỘC (1 Task = 1 Phiên duy nhất):',
    '1. Đọc task Jira (Description, Comment QC Scope, Zephyr Test Cases) và lập checklist nghiệm thu chi tiết.',
    '2. Đồng bộ checklist vừa lập lên Dashboard bằng lệnh `sync-dashboard` với `"status": "awaiting_checklist_approval"`.',
    `3. DỪNG LẠI CHỜ DUYỆT — KHÔNG tự chạy test trên GMS trước khi QC duyệt! Hãy chạy lệnh nền \`node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs wait-approval ${sessionId || '<sessionId>'}\` (WaitMsBeforeAsync: 500) rồi kết thúc lượt để chờ tín hiệu từ Dashboard.`,
    '4. Khi tiến trình `wait-approval` đánh thức lại đúng phiên này với `action: "approve_and_run"` (hoặc `"revise_checklist"`), thực hiện tiếp trong chính phiên này mà không cần tạo phiên mới.'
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

  const dispatched = await dispatchPromptToAntigravity({
    title,
    tags: ['acceptance-test', issueKey, environment],
    promptText,
  })

  return {
    ok: true,
    ...dispatched,
    title,
    issueKey,
    environment,
    session,
    message:
      dispatched.mode === 'conversation_service'
        ? `Đã gửi ${issueKey} (${environment}) sang Antigravity để xuất Checklist! Sau khi đồng bộ về Dashboard, bạn xem & bấm Duyệt để chạy test.`
        : `Đã gửi ${issueKey} (${environment}) qua Antigravity CLI để xuất Checklist! Bấm Làm mới sau vài giây để duyệt checklist.`,
  }
}

export async function continueAcceptanceOnAntigravity(input = {}) {
  const sessionId = String(input.sessionId || '').trim()
  if (!sessionId) {
    throw new Error('Thiếu sessionId để gửi duyệt / phản hồi sang Antigravity.')
  }

  const session = getAcceptanceSessionById(sessionId)
  if (!session) {
    throw new Error('Không tìm thấy phiên nghiệm thu tương ứng trong Dashboard.')
  }

  const action = input.action === 'revise_checklist' ? 'revise_checklist' : 'approve_and_run'
  const feedback = String(input.feedback || '').trim()

  if (action === 'revise_checklist' && !feedback) {
    throw new Error('Hãy nhập nội dung phản hồi / yêu cầu chỉnh sửa checklist trước khi gửi.')
  }

  const issueKey = session.issueKey
  const environment = session.environment || 'Canary'

  // Preferred path: Wake up the EXACT SAME Antigravity conversation via local wait-approval watcher (no 2nd conversation!)
  if (isWaiterAlive(sessionId)) {
    const nextStatus = action === 'revise_checklist' ? 'revise_requested' : 'approved_to_run'
    const updatedSession = saveAcceptanceSession({
      ...session,
      status: nextStatus,
      customNotes: feedback
        ? [session.customNotes, `[QC Feedback]: ${feedback}`].filter(Boolean).join('\n')
        : session.customNotes,
      jiraSnapshot: {
        ...(session.jiraSnapshot || {}),
        pendingFeedback: feedback,
      },
    })

    return {
      ok: true,
      action,
      mode: 'same_conversation',
      conversationId: '',
      issueKey,
      environment,
      session: updatedSession,
      message:
        action === 'revise_checklist'
          ? `Đã gửi phản hồi sửa Checklist vào đúng phiên Antigravity hiện tại của ${issueKey}!`
          : `Đã duyệt Checklist! Phiên Antigravity hiện tại của ${issueKey} đang tự thức dậy để chạy test.`,
    }
  }

  // Fallback path (only if the original conversation was closed/restarted and waiter is no longer alive)
  const updatedSession = saveAcceptanceSession({
    ...session,
    status: 'running_antigravity',
    customNotes: feedback
      ? [session.customNotes, `[QC Feedback]: ${feedback}`].filter(Boolean).join('\n')
      : session.customNotes,
    jiraSnapshot: {
      ...(session.jiraSnapshot || {}),
      pendingFeedback: '',
    },
  })

  let title = ''
  let promptText = ''

  if (action === 'revise_checklist') {
    title = `Sửa Checklist ${issueKey} (${environment})`
    promptText = [
      `Dùng skill \`acceptance-test\` để CHỈNH SỬA lại Checklist cho task Jira ${issueKey} (${updatedSession.summary || ''}) trên môi trường ${environment} theo phản hồi của QC trên Dashboard.`,
      '',
      `- Dashboard Session ID: ${sessionId}`,
      `- Phản hồi chỉnh sửa từ QC: ${feedback}`,
      '',
      'Hãy thực hiện:',
      `1. Chạy \`node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs get-session ${sessionId}\` để đọc checklist hiện tại (kèm các chỉnh sửa tay của QC nếu có).`,
      '2. Cập nhật lại checklist đúng theo phản hồi của QC.',
      '3. Đồng bộ lại về Dashboard bằng `sync-dashboard` với `"status": "awaiting_checklist_approval"` và DỪNG LẠI CHỜ QC DUYỆT (chưa chạy test trên GMS).',
    ].join('\n')
  } else {
    title = `Chạy test ${issueKey} (${environment})`
    promptText = [
      `Dùng skill \`acceptance-test\` (Giai đoạn 2 — Thực thi Test sau khi QC đã duyệt Checklist trên Dashboard) cho task Jira ${issueKey} (${updatedSession.summary || ''}) trên môi trường ${environment}.`,
      '',
      `- Dashboard Session ID: ${sessionId}`,
      `- Môi trường: ${environment}`,
      feedback ? `- Lưu ý / dữ liệu mẫu bổ sung từ QC khi duyệt: ${feedback}` : '',
      '',
      'Hãy thực hiện:',
      `1. Chạy \`node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs get-session ${sessionId}\` để lấy đúng danh sách các mục checklist đã được QC duyệt (chỉ chạy các mục có \`selected !== false\`).`,
      '2. Thực thi kiểm thử thực tế trên GMS (Playwright + Vault/TOTP + API nếu có), chụp ảnh evidence và tự kiểm tra ảnh bằng `read_file`, ghi nhận Console/API lỗi 4xx-5xx.',
      '3. Đồng bộ đầy đủ 3 phần về Dashboard bằng `sync-dashboard` với `"status": "checklist_ready"`: Checklist đã cập nhật kết quả + ảnh evidence, Draft Bug Sub-task (nếu có FAIL), và Draft Comment Jira.',
      '4. DỪNG LẠI để QC duyệt log bug / đăng comment (trên Dashboard hoặc trong chat) — KHÔNG tự ghi lên Jira khi chưa được duyệt.',
    ]
      .filter(Boolean)
      .join('\n')
  }

  const dispatched = await dispatchPromptToAntigravity({
    title,
    tags: ['acceptance-test', action, issueKey, environment],
    promptText,
  })

  return {
    ok: true,
    action,
    ...dispatched,
    title,
    issueKey,
    environment,
    session: updatedSession,
    message:
      action === 'revise_checklist'
        ? `Đã gửi phản hồi sửa Checklist cho ${issueKey} sang Antigravity! Bấm Làm mới sau vài giây để xem bản cập nhật.`
        : `Đã duyệt Checklist ${issueKey} và gửi lệnh chạy test sang Antigravity! Kết quả sẽ tự đồng bộ về Dashboard.`,
  }
}
