#!/usr/bin/env node
/**
 * CLI & Helper module for the `acceptance-test` skill.
 * Reuses the dashboard's Jira, SQLite DB, Vault, TOTP, and Playwright session infrastructure
 * without exposing raw credentials or requiring any external AI API key.
 *
 * Usage:
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs fetch <ISSUE_KEY_OR_URL>
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs env-status
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs ensure-login <Canary|Production|UAT> [targetUrl]
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs get-session <sessionId>
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs wait-approval <sessionId>
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs sync-dashboard <payload.json>
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs log-bug <payload.json>
 *   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs post-comment <payload.json>
 */

import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '../../../..')

// 1. Load .env FIRST (same order as server/index.js)
await import(pathToFileURL(resolve(REPO_ROOT, 'server/env.js')).href)

const {
  fetchAcceptanceCardContext,
  createBugSubtaskOnJira,
  postAcceptanceCommentOnJira,
  computeCurrentQuarterLabel,
  parseIssueKey,
} = await import(pathToFileURL(resolve(REPO_ROOT, 'server/acceptance-jira.js')).href)

const {
  getAcceptanceSessionById,
  getNextAcceptanceRoundNumber,
  saveAcceptanceSession,
  saveAcceptanceBugDraft,
  saveAcceptanceComment,
} = await import(pathToFileURL(resolve(REPO_ROOT, 'server/db.js')).href)

const {
  SESSIONS_DIR,
  getEnvironmentProfiles,
  getEnvironmentProfile,
  launchEnvBrowserContext,
  injectSavedSessionStorage,
  performAutoLoginOnPage,
  captureContextAuthState,
  detectLoginScreen,
} = await import(pathToFileURL(resolve(REPO_ROOT, 'server/acceptance-env.js')).href)

const DEFAULT_GMS_URLS = {
  Canary: 'https://canary-guihang.vexere.com',
  Production: 'https://guihang.vexere.com',
  UAT: '',
}

/**
 * Resolve effective profile for an environment.
 * If Production/UAT has no credentials in the vault, falls back to Canary's credentials
 * (same GMS account + TOTP works for CAN and PROD).
 */
export function resolveEffectiveProfile(envId = 'Canary', overrideUrl = '') {
  const normalized = ['UAT', 'Canary', 'Production'].find(
    (e) => e.toLowerCase() === String(envId || 'Canary').toLowerCase()
  ) || 'Canary'

  const target = getEnvironmentProfile(normalized, { includeSecrets: true })
  const canary = getEnvironmentProfile('Canary', { includeSecrets: true })

  const useFallbackCreds = !target.username && !target.password && Boolean(canary.username || canary.password)
  const baseUrl = overrideUrl || target.baseUrl || DEFAULT_GMS_URLS[normalized] || ''

  return {
    ...target,
    id: normalized,
    baseUrl,
    username: useFallbackCreds ? canary.username : target.username,
    password: useFallbackCreds ? canary.password : target.password,
    totpSecret: useFallbackCreds ? canary.totpSecret : target.totpSecret,
    usedCanaryCredsFallback: useFallbackCreds,
  }
}

/**
 * Helper for ad-hoc Playwright verification scripts:
 * Opens an authenticated Playwright page for `envId`, automatically handles login + TOTP if needed,
 * collects failed 4xx/5xx API requests and console/page errors, and closes cleanly.
 */
export async function withAuthenticatedPage(envId, { url = '', headless = true } = {}, callback) {
  const profile = resolveEffectiveProfile(envId, url)
  const targetUrl = url || profile.loginUrl || profile.baseUrl
  if (!targetUrl) {
    throw new Error(`Chưa có URL cho môi trường ${profile.id}. Hãy truyền URL mục tiêu.`)
  }

  const { context, browser, cleanup } = await launchEnvBrowserContext(profile.id, { headless })
  const diagnostics = { consoleErrors: [], pageErrors: [], failedRequests: [] }

  try {
    await injectSavedSessionStorage(context, profile.id)
    const page = context.pages()[0] || (await context.newPage())
    page.setDefaultTimeout(20000)

    page.on('console', (msg) => {
      if (msg.type() === 'error') diagnostics.consoleErrors.push(msg.text().slice(0, 400))
    })
    page.on('pageerror', (err) => {
      diagnostics.pageErrors.push(String(err?.message || err).slice(0, 400))
    })
    page.on('response', async (res) => {
      const status = res.status()
      if (status >= 400) {
        let snippet = ''
        try {
          snippet = (await res.text()).slice(0, 300)
        } catch {}
        diagnostics.failedRequests.push({
          method: res.request().method(),
          status,
          url: res.url(),
          snippet,
        })
      }
    })

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const loginCheck = await detectLoginScreen(page)
    if (loginCheck.isLoginPage) {
      const loginResult = await performAutoLoginOnPage(
        page,
        context,
        profile,
        (level, msg) => console.error(`[login:${level}] ${msg}`),
        { headless }
      )
      if (!loginResult.loggedIn) {
        throw new Error(`Không thể tự động đăng nhập ${profile.id}: ${loginResult.reason || 'Unknown'}`)
      }
      await captureContextAuthState(context, profile.id, { requireNonEmpty: false })
      if (url && !page.url().startsWith(url)) {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      }
    }

    return await callback({ page, context, profile, diagnostics })
  } finally {
    if (typeof cleanup === 'function') {
      await cleanup()
    } else {
      await context?.close().catch(() => {})
      await browser?.close().catch(() => {})
    }
  }
}

function loadAttachmentsFromPaths(attachmentPaths = []) {
  const result = []
  for (const item of attachmentPaths) {
    const filePath = typeof item === 'string' ? item : item?.path
    const caption = typeof item === 'object' ? item?.caption || '' : ''
    if (!filePath || !existsSync(filePath)) continue
    const ext = extname(filePath).toLowerCase()
    const mimeType =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
            ? 'image/gif'
            : 'image/png'
    const base64 = readFileSync(filePath).toString('base64')
    result.push({
      id: randomUUID(),
      filename: basename(filePath),
      mimeType,
      dataUrl: `data:${mimeType};base64,${base64}`,
      caption,
    })
  }
  return result
}

function normalizeChecklistForDb(items = []) {
  return items.map((item, idx) => {
    const evidenceFromPaths = loadAttachmentsFromPaths(item.evidencePaths || [])
    const existingImages = Array.isArray(item.evidenceImages) ? item.evidenceImages : []
    return {
      id: item.id || randomUUID(),
      code: item.code || `AC-${String(idx + 1).padStart(2, '0')}`,
      group: String(item.group || 'Luồng chính (Happy Path)').trim(),
      title: String(item.title || `Hạng mục nghiệm thu #${idx + 1}`).trim(),
      precondition: String(item.precondition || '').trim(),
      steps: Array.isArray(item.steps) ? item.steps.map(String) : [],
      expectedResult: String(item.expectedResult || '').trim(),
      priority: ['P0', 'P1', 'P2'].includes(item.priority) ? item.priority : 'P1',
      testType: ['auto_ui', 'auto_api', 'ci_playwright', 'manual'].includes(item.testType)
        ? item.testType
        : 'auto_ui',
      sourceRef: String(item.sourceRef || 'Antigravity Acceptance').trim(),
      selected: item.selected !== false,
      status: ['pending', 'pass', 'fail', 'blocked', 'skipped'].includes(item.status)
        ? item.status
        : 'pending',
      actualResult: String(item.actualResult || '').trim(),
      notes: String(item.notes || '').trim(),
      evidenceImages: [...existingImages, ...evidenceFromPaths],
      apiSpec: item.apiSpec || null,
      apiResult: item.apiResult || null,
      diagnostics: item.diagnostics || null,
    }
  })
}

async function syncToDashboardDb(payload = {}) {
  let existing = payload.sessionId ? getAcceptanceSessionById(payload.sessionId) : null
  const issueKey = parseIssueKey(payload.issueKey || existing?.issueKey || '')
  if (!issueKey) {
    throw new Error('Thiếu issueKey hoặc sessionId hợp lệ để đồng bộ vào Dashboard.')
  }

  let jiraSnapshot = payload.jiraSnapshot || existing?.jiraSnapshot || null
  if (!jiraSnapshot || !jiraSnapshot.key) {
    try {
      jiraSnapshot = await fetchAcceptanceCardContext(issueKey)
    } catch {
      jiraSnapshot = { key: issueKey, summary: payload.summary || '' }
    }
  }
  if (Array.isArray(payload.outOfScope)) {
    jiraSnapshot = { ...jiraSnapshot, outOfScope: payload.outOfScope }
  }

  const sessionId = existing?.id || payload.sessionId || randomUUID()
  const environment = payload.environment || existing?.environment || 'Canary'
  const checklist = Array.isArray(payload.checklist)
    ? normalizeChecklistForDb(payload.checklist)
    : existing?.checklist || []

  const savedSession = saveAcceptanceSession({
    id: sessionId,
    issueKey,
    project: payload.project || existing?.project || jiraSnapshot.project || issueKey.split('-')[0] || 'GOP',
    summary: payload.summary || existing?.summary || jiraSnapshot.summary || '',
    roundNumber: existing?.roundNumber || payload.roundNumber || getNextAcceptanceRoundNumber(issueKey),
    environment,
    status: payload.status || 'checklist_ready',
    jiraSnapshot,
    customNotes: payload.customNotes !== undefined ? payload.customNotes : existing?.customNotes || '',
    checklist,
    createdAt: existing?.createdAt,
  })

  const syncedBugs = []
  if (Array.isArray(payload.bugDrafts)) {
    for (const b of payload.bugDrafts) {
      const attachments = [
        ...(Array.isArray(b.attachments) ? b.attachments : []),
        ...loadAttachmentsFromPaths(b.attachmentPaths || []),
      ]
      const savedBug = saveAcceptanceBugDraft({
        id: b.id || randomUUID(),
        sessionId: savedSession.id,
        issueKey,
        status: b.status || 'draft',
        selected: b.selected !== false,
        sourceItemIds: Array.isArray(b.sourceItemIds) ? b.sourceItemIds : [],
        summary: String(b.summary || `[BUG] Lỗi nghiệm thu ${issueKey}`).trim(),
        description: String(b.description || '').trim(),
        priority: ['Critical', 'High', 'Medium', 'Low'].includes(b.priority) ? b.priority : 'Medium',
        severity: ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None'].includes(b.severity)
          ? b.severity
          : 'Minor',
        environment: b.environment || environment,
        assigneeName: b.assigneeName || jiraSnapshot.assigneeUsername || '',
        assigneeDisplay: b.assigneeDisplay || jiraSnapshot.assignee || '',
        labels: Array.isArray(b.labels) && b.labels.length ? b.labels : [computeCurrentQuarterLabel()],
        attachments,
        jiraBugKey: b.jiraBugKey || '',
        jiraBugUrl: b.jiraBugUrl || '',
        loggedAt: b.loggedAt || null,
        errorMsg: b.errorMsg || '',
      })
      syncedBugs.push({ id: savedBug.id, summary: savedBug.summary, status: savedBug.status })
    }
  }

  let syncedComment = null
  if (payload.commentDraft && payload.commentDraft.body) {
    const c = payload.commentDraft
    const attachments = [
      ...(Array.isArray(c.attachments) ? c.attachments : []),
      ...loadAttachmentsFromPaths(c.attachmentPaths || []),
    ]
    const savedComment = saveAcceptanceComment({
      id: c.id || randomUUID(),
      sessionId: savedSession.id,
      issueKey,
      commentType: c.commentType || 'acceptance_result',
      status: c.status || 'draft',
      body: String(c.body).trim(),
      attachments,
      jiraCommentId: c.jiraCommentId || '',
      postedBy: c.postedBy || '',
      postedAt: c.postedAt || null,
    })
    syncedComment = { id: savedComment.id, status: savedComment.status }
  }

  return {
    ok: true,
    sessionId: savedSession.id,
    issueKey: savedSession.issueKey,
    roundNumber: savedSession.roundNumber,
    environment: savedSession.environment,
    status: savedSession.status,
    checklistCount: (savedSession.checklist || []).length,
    summaryStats: savedSession.summaryStats,
    syncedBugsCount: syncedBugs.length,
    syncedBugs,
    syncedComment,
  }
}

// ─── CLI Entrypoint ───
const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isDirectRun) {
  const [cmd, arg1, arg2] = process.argv.slice(2)

  try {
    if (cmd === 'fetch') {
      if (!arg1) throw new Error('Thiếu mã card hoặc URL Jira. VD: fetch GOP-4654')
      const ctx = await fetchAcceptanceCardContext(arg1)
      console.log(JSON.stringify(ctx, null, 2))
    } else if (cmd === 'env-status') {
      const profiles = getEnvironmentProfiles({ includeSecrets: false }).map((p) => ({
        id: p.id,
        baseUrl: p.baseUrl || DEFAULT_GMS_URLS[p.id] || '',
        username: p.username,
        hasPassword: p.hasPassword,
        hasTotpSecret: p.hasTotpSecret,
        hasSession: p.hasSession,
        hasPersistentProfile: p.hasPersistentProfile,
        cookieCount: p.cookieCount,
        safeReadOnly: p.safeReadOnly,
        sessionUpdatedAt: p.sessionUpdatedAt,
      }))
      console.log(JSON.stringify(profiles, null, 2))
    } else if (cmd === 'ensure-login') {
      const envId = arg1 || 'Canary'
      const targetUrl = arg2 || ''
      const out = await withAuthenticatedPage(envId, { url: targetUrl, headless: true }, async ({ page, profile, diagnostics }) => {
        await page.waitForTimeout(1500)
        const check = await detectLoginScreen(page)
        return {
          ok: !check.isLoginPage,
          env: profile.id,
          usedCanaryCredsFallback: profile.usedCanaryCredsFallback,
          currentUrl: page.url(),
          title: await page.title(),
          failedRequestsCount: diagnostics.failedRequests.length,
          consoleErrorsCount: diagnostics.consoleErrors.length,
        }
      })
      console.log(JSON.stringify(out, null, 2))
    } else if (cmd === 'get-session') {
      if (!arg1) throw new Error('Thiếu sessionId cho lệnh get-session.')
      const sess = getAcceptanceSessionById(arg1)
      if (!sess) throw new Error(`Không tìm thấy phiên nghiệm thu: ${arg1}`)
      // Strip base64 image payloads so stdout stays compact for LLM context
      const compact = {
        ...sess,
        checklist: (sess.checklist || []).map((it) => ({
          ...it,
          evidenceImagesCount: Array.isArray(it.evidenceImages) ? it.evidenceImages.length : 0,
          evidenceImages: undefined,
        })),
        bugDrafts: (sess.bugDrafts || []).map((b) => ({
          ...b,
          attachmentsCount: Array.isArray(b.attachments) ? b.attachments.length : 0,
          attachments: undefined,
        })),
      }
      console.log(JSON.stringify(compact, null, 2))
    } else if (cmd === 'wait-approval') {
      if (!arg1) throw new Error('Thiếu sessionId cho lệnh wait-approval.')
      const sessionId = String(arg1).trim()
      const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '')
      const heartbeatPath = join(SESSIONS_DIR, `waiter-${safeId}.json`)
      const maxWaitMs = Number(arg2) > 0 ? Number(arg2) * 1000 : 4 * 60 * 60 * 1000 // default 4 hours
      const startedAt = Date.now()

      const writeHeartbeat = () => {
        try {
          writeFileSync(
            heartbeatPath,
            JSON.stringify({ sessionId, pid: process.pid, updatedAt: new Date().toISOString() }),
            'utf8'
          )
        } catch {}
      }
      const cleanupHeartbeat = () => {
        try {
          if (existsSync(heartbeatPath)) unlinkSync(heartbeatPath)
        } catch {}
      }

      process.on('SIGINT', () => { cleanupHeartbeat(); process.exit(0) })
      process.on('SIGTERM', () => { cleanupHeartbeat(); process.exit(0) })

      try {
        writeHeartbeat()
        while (Date.now() - startedAt < maxWaitMs) {
          const sess = getAcceptanceSessionById(sessionId)
          if (!sess) {
            throw new Error(`Phiên nghiệm thu ${sessionId} đã bị xóa.`)
          }

          if (sess.status === 'approved_to_run' || sess.status === 'revise_requested') {
            const action = sess.status === 'revise_requested' ? 'revise_checklist' : 'approve_and_run'
            const feedback = String(sess.jiraSnapshot?.pendingFeedback || '').trim()

            // Transition back to running_antigravity and clear pendingFeedback
            saveAcceptanceSession({
              ...sess,
              status: 'running_antigravity',
              jiraSnapshot: {
                ...(sess.jiraSnapshot || {}),
                pendingFeedback: '',
              },
            })

            const compactChecklist = (sess.checklist || []).map((it) => ({
              id: it.id,
              code: it.code,
              group: it.group,
              title: it.title,
              precondition: it.precondition,
              steps: it.steps,
              expectedResult: it.expectedResult,
              priority: it.priority,
              testType: it.testType,
              selected: it.selected !== false,
              status: it.status,
              notes: it.notes,
            }))

            console.log(
              JSON.stringify(
                {
                  ok: true,
                  action,
                  sessionId: sess.id,
                  issueKey: sess.issueKey,
                  environment: sess.environment,
                  feedback,
                  selectedItemsCount: compactChecklist.filter((i) => i.selected).length,
                  checklist: compactChecklist,
                },
                null,
                2
              )
            )
            break
          }

          writeHeartbeat()
          await new Promise((r) => setTimeout(r, 1500))
        }
      } finally {
        cleanupHeartbeat()
      }
    } else if (cmd === 'sync-dashboard') {
      if (!arg1) throw new Error('Thiếu đường dẫn file JSON payload cho sync-dashboard.')
      const payload = JSON.parse(readFileSync(arg1, 'utf8'))
      const result = await syncToDashboardDb(payload)
      console.log(JSON.stringify(result, null, 2))
    } else if (cmd === 'log-bug') {
      if (!arg1) throw new Error('Thiếu đường dẫn file JSON payload cho log-bug.')
      const payload = JSON.parse(readFileSync(arg1, 'utf8'))
      const attachments = [
        ...(Array.isArray(payload.attachments) ? payload.attachments : []),
        ...loadAttachmentsFromPaths(payload.attachmentPaths || []),
      ]
      const created = await createBugSubtaskOnJira({ ...payload, attachments })
      if (payload.sessionId) {
        saveAcceptanceBugDraft({
          id: payload.bugId || randomUUID(),
          sessionId: payload.sessionId,
          issueKey: payload.parentKey || payload.issueKey,
          status: 'logged',
          selected: true,
          sourceItemIds: payload.sourceItemIds || [],
          summary: payload.summary,
          description: payload.description,
          priority: payload.priority || 'Medium',
          severity: payload.severity || 'Minor',
          environment: payload.environment || 'Canary',
          assigneeName: payload.assigneeName || '',
          assigneeDisplay: payload.assigneeDisplay || '',
          labels: payload.labels || [computeCurrentQuarterLabel()],
          attachments,
          jiraBugKey: created.key,
          jiraBugUrl: created.url,
          loggedAt: new Date().toISOString(),
          errorMsg: '',
        })
      }
      console.log(JSON.stringify(created, null, 2))
    } else if (cmd === 'post-comment') {
      if (!arg1) throw new Error('Thiếu đường dẫn file JSON payload cho post-comment.')
      const payload = JSON.parse(readFileSync(arg1, 'utf8'))
      const attachments = [
        ...(Array.isArray(payload.attachments) ? payload.attachments : []),
        ...loadAttachmentsFromPaths(payload.attachmentPaths || []),
      ]
      const posted = await postAcceptanceCommentOnJira({ ...payload, attachments })
      if (payload.sessionId) {
        saveAcceptanceComment({
          id: payload.commentId || randomUUID(),
          sessionId: payload.sessionId,
          issueKey: payload.issueKey,
          commentType: payload.commentType || 'acceptance_result',
          status: 'posted',
          body: posted.finalBody,
          attachments: posted.uploadedFiles,
          jiraCommentId: posted.commentId,
          postedBy: posted.author,
          postedAt: posted.postedAt,
        })
        const sess = getAcceptanceSessionById(payload.sessionId)
        if (sess && (payload.commentType || 'acceptance_result') === 'acceptance_result') {
          saveAcceptanceSession({ ...sess, status: 'completed' })
        }
      }
      console.log(JSON.stringify(posted, null, 2))
    } else {
      console.error('Lệnh không hợp lệ. Hỗ trợ: fetch | env-status | ensure-login | get-session | wait-approval | sync-dashboard | log-bug | post-comment')
      process.exit(1)
    }
  } catch (err) {
    console.error(`[acceptance-cli] Lỗi: ${err.message}`)
    process.exit(1)
  }
}
