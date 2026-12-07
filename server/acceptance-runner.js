// Local Playwright AI Auto-Test Runner with Live SSE streaming, evidence capture, and Safe Mode guardrails
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync, renameSync, readdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { getAcceptanceSessionById, saveAcceptanceSession } from './db.js'
import { getAiConfig } from './release.js'
import {
  ARTIFACTS_DIR,
  getEnvironmentProfile,
  getSessionStateInfo,
  launchEnvBrowserContext,
  performAutoLoginOnPage,
} from './acceptance-env.js'
import { planNextPlaywrightAction } from './acceptance-ai.js'

const activeRuns = new Map() // sessionId -> runState
const sseClients = new Map() // sessionId -> Set<res>

const DESTRUCTIVE_KEYWORDS = [
  'xóa',
  'xoá',
  'hủy đơn',
  'huỷ đơn',
  'xác nhận hủy',
  'delete',
  'remove',
  'cancel order',
  'destroy',
  'thanh toán',
  'hoàn tiền',
]

function emitSse(sessionId, eventName, payload) {
  const clients = sseClients.get(sessionId)
  if (!clients || clients.size === 0) return
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`
  for (const res of clients) {
    try {
      res.write(msg)
    } catch {}
  }
}

export function attachAcceptanceSseClient(sessionId, res) {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()

  if (!sseClients.has(sessionId)) {
    sseClients.set(sessionId, new Set())
  }
  sseClients.get(sessionId).add(res)

  // Immediately push current run snapshot if any
  const run = activeRuns.get(sessionId)
  if (run) {
    res.write(`event: state\ndata: ${JSON.stringify(serializeRunState(run))}\n\n`)
  } else {
    res.write(`event: state\ndata: ${JSON.stringify({ status: 'idle', sessionId })}\n\n`)
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n')
    } catch {}
  }, 15000)

  res.on('close', () => {
    clearInterval(heartbeat)
    const set = sseClients.get(sessionId)
    if (set) {
      set.delete(res)
      if (set.size === 0) sseClients.delete(sessionId)
    }
  })
}

function serializeRunState(run) {
  if (!run) return { status: 'idle' }
  return {
    runId: run.runId,
    sessionId: run.sessionId,
    status: run.status, // running | completed | stopped | error
    environment: run.environment,
    browserName: run.browserName,
    headless: run.headless,
    safeMode: run.safeMode,
    aiMode: run.aiMode,
    keepPageBetweenItems: run.keepPageBetweenItems,
    startUrl: run.startUrl,
    totalItems: run.totalItems,
    completedItems: run.completedItems,
    currentItemId: run.currentItemId,
    currentItemCode: run.currentItemCode,
    currentItemTitle: run.currentItemTitle,
    currentStep: run.currentStep,
    maxSteps: run.maxSteps,
    liveScreenshot: run.liveScreenshot,
    videoUrl: run.videoUrl,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    logs: run.logs.slice(-60),
    error: run.error || '',
  }
}

export function getAcceptanceRunState(sessionId) {
  return serializeRunState(activeRuns.get(sessionId))
}

export function stopAcceptanceAutoRun(sessionId) {
  const run = activeRuns.get(sessionId)
  if (!run || run.status !== 'running') {
    return { ok: true, status: run?.status || 'idle' }
  }
  run.abortRequested = true
  addRunLog(run, 'warn', 'Đã nhận yêu cầu dừng (Abort) từ người dùng...')
  return { ok: true, status: 'stopping' }
}

function addRunLog(run, level, message, extra = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...extra,
  }
  run.logs.push(entry)
  if (run.logs.length > 200) run.logs.shift()
  emitSse(run.sessionId, 'log', entry)
}

/**
 * Modal/Dropdown-first, Label-aware DOM scanner.
 * Stamps `data-qc-ref="eN"` onto up to 160 visible interactive elements prioritized as:
 * 1) Active Modals / Drawers / AntD Dropdowns / Popovers
 * 2) Main content area
 * 3) Header / Sidebar navigation
 */
async function captureInteractiveDomSnapshot(page) {
  try {
    return await page.evaluate(() => {
      document.querySelectorAll('[data-qc-ref]').forEach((el) => el.removeAttribute('data-qc-ref'))
      const oldOverlay = document.getElementById('__qc_som_overlay__')
      if (oldOverlay) oldOverlay.remove()

      const vw = window.innerWidth || 1440
      const vh = window.innerHeight || 900

      const isVisible = (el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width < 3 || rect.height < 3) return false
        if (rect.bottom < 0 || rect.top > vh + 120 || rect.right < 0 || rect.left > vw + 50) return false
        const style = window.getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
        return true
      }

      const resolveZone = (el) => {
        if (
          el.closest(
            '.ant-select-dropdown:not(.ant-select-dropdown-hidden), .ant-dropdown:not(.ant-dropdown-hidden), .ant-popover:not(.ant-popover-hidden), .ant-picker-dropdown:not(.ant-picker-dropdown-hidden), [role="listbox"], [role="menu"]'
          )
        ) {
          return 'DROPDOWN'
        }
        if (el.closest('[role="dialog"], .ant-modal-content, .ant-drawer-content')) {
          return 'MODAL'
        }
        if (el.closest('nav, aside, header, .ant-layout-sider, .ant-menu-root')) {
          return 'NAV'
        }
        return 'MAIN'
      }

      const resolveInputLabel = (el) => {
        // 1. Explicit <label for="id">
        if (el.id) {
          try {
            const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
            if (lbl && lbl.innerText.trim()) return lbl.innerText.replace(/\s+/g, ' ').trim().slice(0, 60)
          } catch {}
        }
        // 2. Ant Design form item label
        const antItem = el.closest('.ant-form-item, .ant-row, [class*="form-group"], [class*="field"]')
        if (antItem) {
          const lbl = antItem.querySelector('.ant-form-item-label label, .ant-form-item-label, label')
          if (lbl && lbl !== el && lbl.innerText.trim()) {
            return lbl.innerText.replace(/\s+/g, ' ').trim().slice(0, 60)
          }
        }
        // 3. Ancestor <label>
        const parentLbl = el.closest('label')
        if (parentLbl && parentLbl.innerText.trim()) {
          return parentLbl.innerText.replace(/\s+/g, ' ').trim().slice(0, 60)
        }
        // 4. aria-label / title
        return (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 60)
      }

      const selector = [
        'a[href]',
        'button',
        'input:not([type="hidden"])',
        'textarea',
        'select',
        '[role="button"]',
        '[role="tab"]',
        '[role="menuitem"]',
        '[role="option"]',
        '[role="checkbox"]',
        '[role="switch"]',
        '[role="combobox"]',
        '[contenteditable="true"]',
        '.ant-select',
        '.ant-select-item-option',
        '.ant-dropdown-menu-item',
        '.ant-picker',
        '.ant-radio-wrapper',
        '.ant-checkbox-wrapper',
        '.ant-tabs-tab',
      ].join(',')

      const rawNodes = Array.from(document.querySelectorAll(selector))
      const zonePriority = { DROPDOWN: 1, MODAL: 2, MAIN: 3, NAV: 4 }
      const candidates = []

      for (const el of rawNodes) {
        if (!isVisible(el)) continue
        // Skip inner input of ant-select if ant-select wrapper is also matched (avoid duplicate tags)
        if (el.tagName === 'INPUT' && el.classList.contains('ant-select-selection-search-input')) {
          // Keep it only if combobox allows typing; otherwise wrapper handles click
        }
        const rect = el.getBoundingClientRect()
        const zone = resolveZone(el)
        candidates.push({ el, rect, zone, priority: zonePriority[zone] || 3 })
      }

      // Sort by zone priority (DROPDOWN -> MODAL -> MAIN -> NAV), then top-to-bottom
      candidates.sort((a, b) => a.priority - b.priority || a.rect.top - b.rect.top || a.rect.left - b.rect.left)

      const elements = []
      let idx = 1

      for (const c of candidates) {
        if (elements.length >= 160) break
        const { el, rect, zone } = c
        const ref = `e${idx++}`
        el.setAttribute('data-qc-ref', ref)

        const tag = el.tagName.toLowerCase()
        const isAntSelect = el.classList.contains('ant-select')
        const role = isAntSelect
          ? 'ant-select'
          : el.getAttribute('role') || (tag === 'input' ? `input[${el.type || 'text'}]` : tag)
        const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80)
        const placeholder = (el.getAttribute('placeholder') || '').trim().slice(0, 60)
        const ariaLabel = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 60)
        const label =
          tag === 'input' || tag === 'textarea' || tag === 'select' || isAntSelect
            ? resolveInputLabel(el)
            : ''
        const value =
          tag === 'input' || tag === 'textarea' || tag === 'select'
            ? el.type === 'password'
              ? '***'
              : String(el.value || '').slice(0, 60)
            : ''
        const checked = Boolean(el.checked || el.getAttribute('aria-checked') === 'true')
        const disabled = Boolean(
          el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('ant-btn-disabled')
        )

        elements.push({
          ref,
          zone,
          tag,
          role,
          label,
          text,
          placeholder,
          ariaLabel,
          value,
          checked,
          disabled,
          box: {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: Math.round(rect.width),
            h: Math.round(rect.height),
          },
        })
      }

      // Collect visible alerts, toasts, modal titles, and validation errors
      const alertSelectors = [
        '.ant-message-notice-content',
        '.ant-notification-notice',
        '.ant-alert',
        '.ant-modal-title',
        '.ant-drawer-title',
        '.ant-form-item-explain-error',
        '[role="alert"]',
      ].join(',')
      const alerts = Array.from(document.querySelectorAll(alertSelectors))
        .filter(isVisible)
        .map((el) => (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 8)

      const bodyText = (document.body?.innerText || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 3000)

      return {
        url: window.location.href,
        title: document.title || '',
        alerts,
        textExcerpt: bodyText,
        elements,
      }
    })
  } catch (err) {
    return {
      url: page.url(),
      title: '',
      alerts: [],
      textExcerpt: `(Không thể đọc DOM: ${err.message})`,
      elements: [],
    }
  }
}

/**
 * Paint temporary Set-of-Mark (SoM) badges `[e1]`, `[e2]` directly onto the page,
 * capture JPEG screenshot for Gemini Vision, and immediately remove the overlay.
 */
async function captureSomAnnotatedScreenshot(page, elements = []) {
  try {
    await page.evaluate((items) => {
      const existing = document.getElementById('__qc_som_overlay__')
      if (existing) existing.remove()

      const overlay = document.createElement('div')
      overlay.id = '__qc_som_overlay__'
      overlay.style.cssText =
        'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;'

      const vw = window.innerWidth || 1440
      const vh = window.innerHeight || 900

      for (const item of items.slice(0, 110)) {
        const b = item.box
        if (!b || b.y < -10 || b.y > vh || b.x < -10 || b.x > vw) continue

        const isInput =
          item.tag === 'input' ||
          item.tag === 'textarea' ||
          item.tag === 'select' ||
          item.role === 'ant-select'
        const bg =
          item.zone === 'MODAL' || item.zone === 'DROPDOWN'
            ? '#7c3aed'
            : isInput
              ? '#059669'
              : '#2563eb'

        // Subtle outline box
        const boxEl = document.createElement('div')
        boxEl.style.cssText = `position:fixed;left:${b.x}px;top:${b.y}px;width:${Math.max(b.w, 8)}px;height:${Math.max(b.h, 8)}px;border:1.5px solid ${bg};border-radius:3px;box-sizing:border-box;opacity:0.75;`
        overlay.appendChild(boxEl)

        // Crisp numbered pill tag at top-left
        const tag = document.createElement('div')
        const topPos = Math.max(0, b.y - 12)
        const leftPos = Math.max(0, Math.min(vw - 38, b.x))
        tag.textContent = item.ref
        tag.style.cssText = `position:fixed;left:${leftPos}px;top:${topPos}px;background:${bg};color:#fff;font:700 10px/13px monospace;padding:1px 4px;border-radius:3px;box-shadow:0 1px 2px rgba(0,0,0,0.45);letter-spacing:0.2px;`
        overlay.appendChild(tag)
      }

      document.body.appendChild(overlay)
    }, elements)

    const jpegBuf = await page.screenshot({ type: 'jpeg', quality: 75 })
    return jpegBuf.toString('base64')
  } catch {
    const fallbackBuf = await page.screenshot({ type: 'jpeg', quality: 70 }).catch(() => null)
    return fallbackBuf ? fallbackBuf.toString('base64') : ''
  } finally {
    await page
      .evaluate(() => {
        const el = document.getElementById('__qc_som_overlay__')
        if (el) el.remove()
      })
      .catch(() => {})
  }
}

function summarizeDiagnostics(diag) {
  const parts = []
  if (diag.failedRequests.length > 0) {
    const sample = diag.failedRequests
      .slice(0, 3)
      .map((r) => `${r.method} ${r.status} ${r.url.replace(/^https?:\/\/[^/]+/, '')}`)
      .join('; ')
    parts.push(`${diag.failedRequests.length} API lỗi (${sample})`)
  }
  if (diag.consoleErrors.length > 0) {
    parts.push(`${diag.consoleErrors.length} Console/JS errors (${diag.consoleErrors[0].slice(0, 120)})`)
  }
  return parts.join(' | ')
}

async function executePlaywrightAction(page, plan, pageSnapshot, safeMode) {
  const action = plan.action

  if (action === 'navigate') {
    const url = plan.url
    if (!url || !/^https?:\/\//i.test(url)) {
      return { ok: false, outcome: 'URL không hợp lệ' }
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 })
    await page.waitForTimeout(1000)
    return { ok: true, outcome: `Đã mở ${page.url()}` }
  }

  if (action === 'wait') {
    await page.waitForTimeout(plan.ms || 1500)
    return { ok: true, outcome: `Đã chờ ${plan.ms || 1500}ms` }
  }

  if (action === 'scroll') {
    const delta = (plan.direction === 'up' ? -1 : 1) * (Number(plan.amount) || 500)
    await page.mouse.wheel(0, delta)
    await page.waitForTimeout(500)
    return { ok: true, outcome: `Đã cuộn ${plan.direction} ${Math.abs(delta)}px` }
  }

  if (action === 'press') {
    await page.keyboard.press(plan.key || 'Enter')
    await page.waitForTimeout(600)
    return { ok: true, outcome: `Đã nhấn phím ${plan.key || 'Enter'}` }
  }

  // Element-targeted actions
  if (!plan.ref) {
    return { ok: false, outcome: 'Thiếu mã ref phần tử để thao tác' }
  }

  const targetMeta = (pageSnapshot.elements || []).find((e) => e.ref === plan.ref)
  const labelText = `${targetMeta?.text || ''} ${targetMeta?.ariaLabel || ''}`.toLowerCase()

  if (safeMode && (action === 'click' || action === 'press')) {
    const hit = DESTRUCTIVE_KEYWORDS.find((kw) => labelText.includes(kw))
    if (hit) {
      return {
        ok: false,
        blockedBySafeMode: true,
        outcome: `Safe Mode (Production) đã chặn thao tác "${targetMeta?.text || plan.ref}" (chứa từ khóa nhạy cảm "${hit}").`,
      }
    }
  }

  const locator = page.locator(`[data-qc-ref="${plan.ref}"]`).first()
  const count = await locator.count()
  if (count === 0) {
    return { ok: false, outcome: `Không tìm thấy phần tử ${plan.ref} trên trang hiện tại.` }
  }

  if (action === 'click') {
    await locator.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
    await locator.click({ timeout: 10000 })
    await page.waitForTimeout(900)
    return { ok: true, outcome: `Đã click [${plan.ref}] ${targetMeta?.text || ''}`.trim() }
  }

  if (action === 'hover') {
    await locator.hover({ timeout: 8000 })
    await page.waitForTimeout(500)
    return { ok: true, outcome: `Đã hover [${plan.ref}]` }
  }

  if (action === 'fill') {
    await locator.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
    if (plan.clearFirst !== false) {
      await locator.fill('', { timeout: 8000 }).catch(() => {})
    }
    await locator.fill(plan.value || '', { timeout: 10000 })
    await page.waitForTimeout(500)
    return { ok: true, outcome: `Đã nhập "${String(plan.value || '').slice(0, 40)}" vào [${plan.ref}]` }
  }

  if (action === 'select') {
    // Support BOTH native <select> AND Ant Design .ant-select dropdowns
    const tagName = await locator.evaluate((el) => el.tagName.toLowerCase()).catch(() => '')
    if (tagName === 'select') {
      await locator.selectOption({ label: plan.value || '' }, { timeout: 6000 }).catch(async () => {
        await locator.selectOption(plan.value || '', { timeout: 6000 })
      })
      await page.waitForTimeout(500)
      return { ok: true, outcome: `Đã chọn "${plan.value}" tại [${plan.ref}]` }
    }

    // Ant Design / custom combobox dropdown flow
    await locator.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
    await locator.click({ timeout: 8000 })
    await page.waitForTimeout(500)
    if (plan.value) {
      const opt = page
        .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option, [role="listbox"] [role="option"]')
        .filter({ hasText: plan.value })
        .first()
      if ((await opt.count()) > 0) {
        await opt.click({ timeout: 6000 })
        await page.waitForTimeout(500)
        return { ok: true, outcome: `Đã chọn option "${plan.value}" từ dropdown [${plan.ref}]` }
      }
    }
    return { ok: true, outcome: `Đã mở dropdown [${plan.ref}] (chờ lượt sau chọn option)` }
  }

  return { ok: false, outcome: `Hành động chưa hỗ trợ: ${action}` }
}

async function runSingleChecklistItem({
  page,
  context,
  run,
  session,
  item,
  envProfile,
  itemDiag,
  hasAi,
  attempt = 1,
  isFirstItem = true,
}) {
  const history = []
  const maxSteps = run.maxSteps

  // Navigate to startUrl (skip reload if keepPageBetweenItems is enabled and not the first item)
  const shouldNavigate = run.startUrl && (isFirstItem || !run.keepPageBetweenItems || page.url() === 'about:blank')
  if (shouldNavigate) {
    try {
      await page.goto(run.startUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await page.waitForLoadState('networkidle', { timeout: 5500 }).catch(() => {})
      await page.waitForTimeout(700)

      // Auto-login if redirected to login/2FA screen (supports Acc/Pass + TOTP + interactive OTP wait)
      const loginRes = await performAutoLoginOnPage(
        page,
        context,
        envProfile,
        (lvl, msg) => addRunLog(run, lvl, msg),
        { headless: run.headless }
      )
      if (loginRes.attempted && !loginRes.loggedIn) {
        addRunLog(run, 'error', `[${item.code}] ${loginRes.reason}`)
        return {
          verdict: 'blocked',
          actualResult: loginRes.reason,
          history,
        }
      }
      if (loginRes.attempted && loginRes.loggedIn) {
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      }
    } catch (err) {
      return {
        verdict: 'blocked',
        actualResult: `Không thể mở trang ${run.startUrl}: ${err.message}`,
        history,
      }
    }
  }

  // Fallback deterministic smoke mode if no AI key configured
  if (!hasAi) {
    const snap = await captureInteractiveDomSnapshot(page)
    const jpegBuf = await page.screenshot({ type: 'jpeg', quality: 65 }).catch(() => null)
    if (jpegBuf) {
      run.liveScreenshot = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`
      emitSse(run.sessionId, 'screenshot', {
        itemId: item.id,
        itemCode: item.code,
        dataUrl: run.liveScreenshot,
        url: snap.url,
      })
    }
    const diagSummary = summarizeDiagnostics(itemDiag)
    if (itemDiag.failedRequests.some((r) => r.status >= 500)) {
      return {
        verdict: 'fail',
        actualResult: `Phát hiện lỗi Server 5xx khi tải trang ${snap.url}. ${diagSummary}`,
        history,
      }
    }
    return {
      verdict: 'blocked',
      actualResult: `Đã tải trang thành công (${snap.title || snap.url})${diagSummary ? ` | Cảnh báo: ${diagSummary}` : ''}. Cần cấu hình AI API Key để AI tự động thao tác chi tiết các bước.`,
      history,
    }
  }

  for (let step = 1; step <= maxSteps; step++) {
    if (run.abortRequested) {
      return {
        verdict: 'pending',
        actualResult: 'Đã dừng bởi người dùng trước khi hoàn tất mục này.',
        history,
        aborted: true,
      }
    }

    run.currentStep = step
    emitSse(run.sessionId, 'state', serializeRunState(run))

    const pageSnapshot = await captureInteractiveDomSnapshot(page)
    const screenshotBase64 = await captureSomAnnotatedScreenshot(page, pageSnapshot.elements)
    if (screenshotBase64) {
      run.liveScreenshot = `data:image/jpeg;base64,${screenshotBase64}`
      emitSse(run.sessionId, 'screenshot', {
        itemId: item.id,
        itemCode: item.code,
        step,
        url: pageSnapshot.url,
        dataUrl: run.liveScreenshot,
      })
    }

    let plan
    try {
      plan = await planNextPlaywrightAction({
        session,
        item,
        stepIndex: step,
        maxSteps,
        pageSnapshot,
        history,
        diagnostics: itemDiag,
        screenshotBase64,
        safeMode: run.safeMode,
        envProfile,
        aiMode: run.aiMode,
        testDataHint: run.testDataHint,
      })
    } catch (aiErr) {
      addRunLog(run, 'error', `[${item.code}] Lỗi AI Planner tại lượt ${step}: ${aiErr.message}`)
      return {
        verdict: 'blocked',
        actualResult: `Lỗi AI Planner tại lượt ${step}: ${aiErr.message}`,
        history,
      }
    }

    if (plan.done) {
      addRunLog(
        run,
        plan.verdict === 'pass' ? 'success' : plan.verdict === 'fail' ? 'error' : 'warn',
        `[${item.code}] Kết luận (${attempt > 1 ? `Lần ${attempt} - ` : ''}${plan.verdict.toUpperCase()}): ${plan.actualResult}`
      )
      return {
        verdict: plan.verdict,
        actualResult: plan.actualResult,
        history,
      }
    }

    // Execute batched actions (1..4 sequential steps on the current screen)
    const batch = Array.isArray(plan.actions) ? plan.actions : []
    const urlBeforeBatch = page.url()

    for (let bi = 0; bi < batch.length; bi++) {
      if (run.abortRequested) break
      const act = batch[bi]
      const batchLabel = batch.length > 1 ? ` (${bi + 1}/${batch.length})` : ''
      addRunLog(
        run,
        'info',
        `[${item.code}] Lượt ${step}/${maxSteps}${batchLabel}: ${act.action}${act.ref ? ' [' + act.ref + ']' : ''}${act.value ? '="' + act.value.slice(0, 30) + '"' : ''} — ${act.reason}`
      )

      try {
        const execRes = await executePlaywrightAction(page, act, pageSnapshot, run.safeMode)
        history.push({
          step,
          action: act.action,
          ref: act.ref,
          value: act.value,
          reason: act.reason,
          outcome: execRes.outcome,
        })

        if (execRes.blockedBySafeMode) {
          addRunLog(run, 'warn', `[${item.code}] ${execRes.outcome}`)
          return {
            verdict: 'blocked',
            actualResult: execRes.outcome,
            history,
          }
        }

        if (!execRes.ok) {
          addRunLog(run, 'warn', `[${item.code}] Dừng batch do bước không khớp: ${execRes.outcome}`)
          break
        }

        // If page navigated to a new URL mid-batch, stop batch so next turn sees fresh DOM
        if (page.url() !== urlBeforeBatch && bi < batch.length - 1) {
          await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {})
          break
        }
      } catch (actErr) {
        const msg = `Lỗi thực thi ${act.action}: ${actErr.message.slice(0, 180)}`
        history.push({
          step,
          action: act.action,
          ref: act.ref,
          value: act.value,
          reason: act.reason,
          outcome: msg,
        })
        addRunLog(run, 'warn', `[${item.code}] ${msg}`)
        break
      }
    }

    // Let SPA settle briefly after batch before taking next SoM snapshot
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
  }

  return {
    verdict: 'blocked',
    actualResult: `Đạt giới hạn ${maxSteps} lượt nhưng chưa xác nhận được kết luận cuối cùng. Xem lại ảnh chụp & log.`,
    history,
  }
}

export async function startAcceptanceAutoRun(sessionId, options = {}) {
  const existing = activeRuns.get(sessionId)
  if (existing && existing.status === 'running') {
    throw new Error('Phiên nghiệm thu này đang có tiến trình tự động test đang chạy.')
  }

  const session = getAcceptanceSessionById(sessionId)
  if (!session) {
    throw new Error('Không tìm thấy phiên nghiệm thu.')
  }

  const envId = options.environment || session.environment || 'UAT'
  const envProfile = getEnvironmentProfile(envId, { includeSecrets: true })
  const rawStartUrl = String(options.startUrl || envProfile.baseUrl || '').trim()
  if (!rawStartUrl) {
    throw new Error(
      `Chưa cấu hình Base URL cho môi trường ${envId}. Hãy mở "Cấu hình Môi trường" để nhập URL và đăng nhập session trước.`
    )
  }
  const startUrl = /^https?:\/\//i.test(rawStartUrl) ? rawStartUrl : `https://${rawStartUrl}`

  const checklist = Array.isArray(session.checklist) ? session.checklist : []
  const targetItems = checklist.filter((item) => {
    if (Array.isArray(options.itemIds) && options.itemIds.length > 0) {
      return options.itemIds.includes(item.id)
    }
    if (item.selected === false) return false
    if (options.onlyPendingOrFailed) {
      return !item.status || item.status === 'pending' || item.status === 'fail' || item.status === 'blocked'
    }
    return item.testType !== 'manual'
  })

  if (targetItems.length === 0) {
    throw new Error('Không có hạng mục nào phù hợp để chạy tự động (hãy chọn ít nhất 1 mục Auto UI/API).')
  }

  const runId = `run_${Date.now()}_${randomUUID().slice(0, 6)}`
  const runDir = join(ARTIFACTS_DIR, sessionId, runId)
  mkdirSync(runDir, { recursive: true })

  const safeMode = options.safeMode !== undefined
    ? Boolean(options.safeMode)
    : envId === 'Production' || Boolean(envProfile.safeReadOnly)
  const headless = options.headless !== undefined ? Boolean(options.headless) : false
  const retryOnFail = options.retryOnFail !== false
  const recordVideo = options.recordVideo !== false
  const aiMode = options.aiMode === 'smart' ? 'smart' : 'fast'
  const keepPageBetweenItems = Boolean(options.keepPageBetweenItems)
  const testDataHint = String(options.testDataHint || '').trim()
  const maxSteps = Math.min(Math.max(Number(options.maxStepsPerItem) || 8, 3), 15)

  const run = {
    runId,
    sessionId,
    status: 'running',
    environment: envId,
    browserName: '',
    headless,
    safeMode,
    aiMode,
    keepPageBetweenItems,
    testDataHint,
    retryOnFail,
    recordVideo,
    startUrl,
    totalItems: targetItems.length,
    completedItems: 0,
    currentItemId: null,
    currentItemCode: '',
    currentItemTitle: '',
    currentStep: 0,
    maxSteps,
    liveScreenshot: null,
    videoUrl: null,
    abortRequested: false,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    logs: [],
    error: '',
  }

  activeRuns.set(sessionId, run)
  saveAcceptanceSession({ ...session, environment: envId, status: 'testing' })
  emitSse(sessionId, 'state', serializeRunState(run))

  // Run asynchronously so HTTP POST returns immediately and frontend tracks via SSE
  executeAutoRunBackground({ run, session, targetItems, envProfile, runDir }).catch((err) => {
    run.status = 'error'
    run.error = err.message
    run.finishedAt = new Date().toISOString()
    addRunLog(run, 'error', `Tiến trình gặp lỗi nghiêm trọng: ${err.message}`)
    emitSse(sessionId, 'run_finished', serializeRunState(run))
  })

  return serializeRunState(run)
}

async function executeAutoRunBackground({ run, session, targetItems, envProfile, runDir }) {
  let browser = null
  let context = null
  const hasAi = getAiConfig().hasApiKey

  try {
    addRunLog(
      run,
      'info',
      `Khởi chạy trình duyệt (${run.headless ? 'Headless' : 'Hiển thị trực tiếp'}) cho môi trường ${run.environment} | Safe Mode: ${run.safeMode ? 'BẬT' : 'TẮT'}...`
    )

    const launched = await launchEnvBrowserContext(run.environment, {
      headless: run.headless,
      recordVideoDir: run.recordVideo ? runDir : null,
    })
    browser = launched.browser
    context = launched.context
    run.browserName = launched.browserName
    addRunLog(run, 'info', `Đã mở ${run.browserName}. Mục tiêu: ${run.startUrl}`)

    const sessionInfo = getSessionStateInfo(run.environment)
    if (sessionInfo.hasSession || sessionInfo.hasPersistentProfile) {
      addRunLog(
        run,
        'success',
        `Đã nạp Profile & Session của ${run.environment} (${sessionInfo.cookieCount} cookies, ${sessionInfo.localStorageCount} localStorage, ${sessionInfo.sessionStorageCount} sessionStorage${envProfile.hasTotpSecret ? ', có TOTP 2FA' : ''}).`
      )
    } else if (envProfile.username && envProfile.password) {
      addRunLog(
        run,
        'info',
        `Sẵn sàng đăng nhập tự động bằng "${envProfile.username}"${envProfile.hasTotpSecret ? ' + Google Authenticator TOTP' : ''}.`
      )
    } else {
      addRunLog(
        run,
        'warn',
        `Chưa có Session hợp lệ và chưa lưu tài khoản/mật khẩu cho ${run.environment}. Hãy vào "Môi trường & Login" để cấu hình.`
      )
    }

    const existingPages = context.pages()
    const page = existingPages[0] || (await context.newPage())

    // Per-item diagnostics collector (captures failed 4xx/5xx AND full 2xx API traces + duplicate call warnings)
    let currentDiag = { consoleErrors: [], failedRequests: [], apiTraces: [], duplicateApiWarnings: [] }

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        currentDiag.consoleErrors.push(msg.text().slice(0, 300))
      }
    })
    page.on('pageerror', (err) => {
      currentDiag.consoleErrors.push(`PageError: ${err.message.slice(0, 300)}`)
    })
    page.on('response', async (res) => {
      try {
        const status = res.status()
        const req = res.request()
        const url = res.url()
        const resourceType = req.resourceType()
        // Ignore noisy static assets & analytics
        if (
          /favicon|google-analytics|hotjar|sentry|\.(png|jpe?g|gif|svg|webp|woff2?|ttf|css|js|ico)(\?|$)/i.test(url)
        ) {
          return
        }

        const ct = (res.headers()['content-type'] || '').toLowerCase()
        const isApiCall = resourceType === 'xhr' || resourceType === 'fetch' || ct.includes('application/json')

        let snippet = ''
        if (isApiCall || status >= 400) {
          try {
            if (ct.includes('json') || ct.includes('text')) {
              snippet = (await res.text()).slice(0, 320)
            }
          } catch {}
        }

        if (isApiCall) {
          const nowMs = Date.now()
          const method = req.method()
          const reqBody = (req.postData() || '').slice(0, 220)
          // Detect rapid duplicate API calls within 2 seconds (e.g. double click / React double fetch bug)
          const recentSame = currentDiag.apiTraces.filter(
            (t) => t.method === method && t.url === url.slice(0, 240) && nowMs - t.tsMs <= 2000
          )
          if (recentSame.length >= 1) {
            const warnText = `Phát hiện gọi trùng ${recentSame.length + 1} lần liên tiếp (<2s): ${method} ${url.replace(/^https?:\/\/[^/]+/, '').slice(0, 120)}`
            if (!currentDiag.duplicateApiWarnings.includes(warnText)) {
              currentDiag.duplicateApiWarnings.push(warnText)
            }
          }
          currentDiag.apiTraces.push({
            tsMs: nowMs,
            method,
            status,
            url: url.slice(0, 240),
            reqSnippet: reqBody,
            resSnippet: snippet,
          })
          if (currentDiag.apiTraces.length > 35) currentDiag.apiTraces.shift()
        }

        if (status >= 400) {
          currentDiag.failedRequests.push({
            method: req.method(),
            status,
            url: url.slice(0, 240),
            snippet,
          })
        }
      } catch {}
    })

    // Working copy of checklist
    let latestSession = getAcceptanceSessionById(session.id) || session
    let checklist = Array.isArray(latestSession.checklist) ? [...latestSession.checklist] : []

    for (let itemIdx = 0; itemIdx < targetItems.length; itemIdx++) {
      const target = targetItems[itemIdx]
      if (run.abortRequested) break

      run.currentItemId = target.id
      run.currentItemCode = target.code
      run.currentItemTitle = target.title
      run.currentStep = 0
      emitSse(run.sessionId, 'state', serializeRunState(run))

      addRunLog(run, 'info', `▶ Bắt đầu kiểm thử [${target.code}] ${target.title}`)

      let finalResult = null
      const maxAttempts = run.retryOnFail ? 2 : 1

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        currentDiag = { consoleErrors: [], failedRequests: [], apiTraces: [], duplicateApiWarnings: [] }
        if (attempt > 1) {
          addRunLog(run, 'warn', `↻ [${target.code}] Retry lần ${attempt} để loại trừ lỗi flaky/mạng...`)
        }

        finalResult = await runSingleChecklistItem({
          page,
          context,
          run,
          session: latestSession,
          item: target,
          envProfile,
          itemDiag: currentDiag,
          hasAi,
          attempt,
          isFirstItem: itemIdx === 0 && attempt === 1,
        })

        if (finalResult.aborted || finalResult.verdict !== 'fail') {
          break
        }
      }

      // Capture final PNG evidence screenshot & attach directly onto checklist item
      const finalDiagSummary = summarizeDiagnostics(currentDiag)
      let evidenceImg = null
      try {
        const pngBuf = await page.screenshot({ type: 'png', fullPage: false })
        const shotFilename = `${target.code || 'item'}-${Date.now()}.png`
        writeFileSync(join(runDir, shotFilename), pngBuf)
        evidenceImg = {
          id: `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          filename: shotFilename,
          mimeType: 'image/png',
          dataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
          caption: `[Auto ${run.environment}] ${target.code}: ${target.title} (${(finalResult?.verdict || 'pending').toUpperCase()})`,
          artifactUrl: `/api/acceptance/artifacts/${encodeURIComponent(run.sessionId)}/${encodeURIComponent(run.runId)}/${encodeURIComponent(shotFilename)}`,
        }
      } catch {}

      const diagObj = {
        url: page.url(),
        consoleErrorCount: currentDiag.consoleErrors.length,
        failedRequestCount: currentDiag.failedRequests.length,
        consoleErrors: currentDiag.consoleErrors.slice(0, 10),
        failedRequests: currentDiag.failedRequests.slice(0, 10),
        apiTraces: (currentDiag.apiTraces || []).slice(-20),
        duplicateApiWarnings: (currentDiag.duplicateApiWarnings || []).slice(0, 8),
        summary: finalDiagSummary,
        executedSteps: finalResult?.history || [],
        executedAt: new Date().toISOString(),
        runId: run.runId,
      }

      checklist = checklist.map((it) => {
        if (it.id !== target.id) return it
        const existingImgs = Array.isArray(it.evidenceImages) ? it.evidenceImages : []
        const nextImgs = evidenceImg ? [...existingImgs, evidenceImg] : existingImgs
        return {
          ...it,
          status: finalResult?.aborted ? it.status : finalResult?.verdict || 'blocked',
          actualResult: finalResult?.actualResult || it.actualResult || '',
          evidenceImages: nextImgs,
          diagnostics: diagObj,
        }
      })

      latestSession = saveAcceptanceSession({
        ...latestSession,
        environment: run.environment,
        checklist,
      })

      run.completedItems += 1
      emitSse(run.sessionId, 'item_finished', {
        itemId: target.id,
        itemCode: target.code,
        verdict: finalResult?.verdict,
        actualResult: finalResult?.actualResult,
        diagnostics: diagObj,
        session: latestSession,
      })
    }

    // Close context first so Playwright finalizes the video file on disk
    await context.close()
    context = null
    if (browser) {
      await browser.close()
      browser = null
    }

    // Find recorded webm video if enabled
    if (run.recordVideo && existsSync(runDir)) {
      const webm = readdirSync(runDir).find((f) => f.endsWith('.webm'))
      if (webm) {
        const cleanVideoName = `recording-${run.environment}.webm`
        try {
          renameSync(join(runDir, webm), join(runDir, cleanVideoName))
          run.videoUrl = `/api/acceptance/artifacts/${encodeURIComponent(run.sessionId)}/${encodeURIComponent(run.runId)}/${encodeURIComponent(cleanVideoName)}`
        } catch {
          run.videoUrl = `/api/acceptance/artifacts/${encodeURIComponent(run.sessionId)}/${encodeURIComponent(run.runId)}/${encodeURIComponent(webm)}`
        }
      }
    }

    const finalSession = saveAcceptanceSession({
      ...latestSession,
      status: run.abortRequested ? 'checklist_ready' : 'tested',
      jiraSnapshot: {
        ...(latestSession.jiraSnapshot || {}),
        lastAutoRun: {
          runId: run.runId,
          environment: run.environment,
          videoUrl: run.videoUrl,
          startedAt: run.startedAt,
          finishedAt: new Date().toISOString(),
          completedItems: run.completedItems,
          totalItems: run.totalItems,
          safeMode: run.safeMode,
        },
      },
    })

    run.status = run.abortRequested ? 'stopped' : 'completed'
    run.finishedAt = new Date().toISOString()
    run.currentItemId = null
    addRunLog(
      run,
      run.abortRequested ? 'warn' : 'success',
      run.abortRequested
        ? `Đã dừng sau khi hoàn thành ${run.completedItems}/${run.totalItems} mục.`
        : `Hoàn tất tự động test nghiệm thu ${run.completedItems}/${run.totalItems} mục trên ${run.environment}!`
    )
    emitSse(run.sessionId, 'run_finished', {
      ...serializeRunState(run),
      session: finalSession,
    })
  } finally {
    if (context) {
      try { await context.close() } catch {}
    }
    if (browser) {
      try { await browser.close() } catch {}
    }
  }
}

export function resolveArtifactFilePath(sessionId, runId, filename) {
  const safeSession = basename(String(sessionId || ''))
  const safeRun = basename(String(runId || ''))
  const safeFile = basename(String(filename || ''))
  if (!safeSession || !safeRun || !safeFile) return null
  const full = join(ARTIFACTS_DIR, safeSession, safeRun, safeFile)
  return existsSync(full) ? full : null
}
