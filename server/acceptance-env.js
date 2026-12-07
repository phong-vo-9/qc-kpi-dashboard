// Environment Profiles, Account Credentials, TOTP 2FA & Chrome Persistent Profile Vault (UAT / Canary / Production)
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, unlinkSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'
import { getMeta, setMeta } from './db.js'
import { ACCEPTANCE_ENVIRONMENTS } from './acceptance-jira.js'
import { parseTotpInput, generateTotpCode } from './acceptance-totp.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const SESSIONS_DIR = join(__dirname, '.acceptance-sessions')
export const ARTIFACTS_DIR = join(__dirname, 'acceptance-artifacts')

if (!existsSync(SESSIONS_DIR)) mkdirSync(SESSIONS_DIR, { recursive: true })
if (!existsSync(ARTIFACTS_DIR)) mkdirSync(ARTIFACTS_DIR, { recursive: true })

const DEFAULT_ENV_PROFILES = {
  UAT: {
    id: 'UAT',
    label: 'UAT',
    baseUrl: '',
    apiBaseUrl: '',
    secondaryUrl: '',
    loginUrl: '',
    username: '',
    password: '',
    totpSecret: '',
    apiAuthHeader: '',
    apiExtraHeaders: '',
    notes: 'Môi trường UAT kiểm thử nghiệm thu chuẩn.',
    safeReadOnly: false,
  },
  Canary: {
    id: 'Canary',
    label: 'Canary',
    baseUrl: '',
    apiBaseUrl: '',
    secondaryUrl: '',
    loginUrl: '',
    username: '',
    password: '',
    totpSecret: '',
    apiAuthHeader: '',
    apiExtraHeaders: '',
    notes: 'Môi trường Canary trước khi mở rộng Production.',
    safeReadOnly: false,
  },
  Production: {
    id: 'Production',
    label: 'Production',
    baseUrl: '',
    apiBaseUrl: '',
    secondaryUrl: '',
    loginUrl: '',
    username: '',
    password: '',
    totpSecret: '',
    apiAuthHeader: '',
    apiExtraHeaders: '',
    notes: 'Môi trường Production thực tế — mặc định bật Safe Mode chống thao tác phá dữ liệu.',
    safeReadOnly: true,
  },
}

// Active interactive login sessions (headed browser waiting for user login)
const activeLoginSessions = new Map()

export function getSessionFilePath(envId) {
  const safe = String(envId || 'UAT').replace(/[^a-zA-Z0-9_-]/g, '')
  return join(SESSIONS_DIR, `${safe}.storage-state.json`)
}

export function getSessionStorageFilePath(envId) {
  const safe = String(envId || 'UAT').replace(/[^a-zA-Z0-9_-]/g, '')
  return join(SESSIONS_DIR, `${safe}.session-storage.json`)
}

export function getEnvProfileDir(envId) {
  const safe = String(envId || 'UAT').replace(/[^a-zA-Z0-9_-]/g, '')
  return join(SESSIONS_DIR, `profile-${safe}`)
}

export function getSessionStateInfo(envId) {
  const filePath = getSessionFilePath(envId)
  const ssPath = getSessionStorageFilePath(envId)
  const profileDir = getEnvProfileDir(envId)
  let cookieCount = 0
  let localStorageCount = 0
  let sessionStorageCount = 0
  let sessionUpdatedAt = null

  if (existsSync(filePath)) {
    try {
      const stat = statSync(filePath)
      sessionUpdatedAt = stat.mtime.toISOString()
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
      cookieCount = Array.isArray(parsed?.cookies) ? parsed.cookies.length : 0
      localStorageCount = Array.isArray(parsed?.origins)
        ? parsed.origins.reduce((acc, o) => acc + (Array.isArray(o.localStorage) ? o.localStorage.length : 0), 0)
        : 0
    } catch {}
  }

  if (existsSync(ssPath)) {
    try {
      const parsedSs = JSON.parse(readFileSync(ssPath, 'utf8'))
      sessionStorageCount = Object.values(parsedSs || {}).reduce(
        (acc, entries) => acc + (entries && typeof entries === 'object' ? Object.keys(entries).length : 0),
        0
      )
    } catch {}
  }

  const hasPersistentProfile = existsSync(join(profileDir, 'Default'))
  const hasSession = cookieCount + localStorageCount + sessionStorageCount > 0

  return {
    hasSession,
    hasPersistentProfile,
    sessionUpdatedAt: hasSession ? sessionUpdatedAt : null,
    cookieCount,
    localStorageCount,
    sessionStorageCount,
    loginInProgress: activeLoginSessions.has(envId),
  }
}

function loadRawEnvMap() {
  try {
    const raw = getMeta('acceptance_env_profiles')
    if (raw) return JSON.parse(raw)
  } catch {}
  return {}
}

export function getEnvironmentProfiles({ includeSecrets = false } = {}) {
  const saved = loadRawEnvMap()
  return ACCEPTANCE_ENVIRONMENTS.map((envId) => {
    const def = DEFAULT_ENV_PROFILES[envId] || { id: envId, label: envId }
    const cur = saved[envId] || {}
    const rawPass = cur.password || ''
    const rawTotp = cur.totpSecret || ''
    const rawApiAuth = cur.apiAuthHeader || ''
    return {
      ...def,
      ...cur,
      id: envId,
      label: envId,
      apiBaseUrl: cur.apiBaseUrl || '',
      username: cur.username || '',
      hasPassword: Boolean(rawPass),
      password: includeSecrets ? rawPass : rawPass ? '••••••••' : '',
      hasTotpSecret: Boolean(rawTotp),
      totpSecret: includeSecrets ? rawTotp : rawTotp ? '••••••••' : '',
      hasApiAuthHeader: Boolean(rawApiAuth),
      apiAuthHeader: includeSecrets ? rawApiAuth : rawApiAuth ? '••••••••' : '',
      apiExtraHeaders: cur.apiExtraHeaders || '',
      safeReadOnly: cur.safeReadOnly !== undefined ? Boolean(cur.safeReadOnly) : Boolean(def.safeReadOnly),
      ...getSessionStateInfo(envId),
    }
  })
}

export function getEnvironmentProfile(envId, { includeSecrets = false } = {}) {
  const list = getEnvironmentProfiles({ includeSecrets })
  return list.find((e) => e.id === envId) || list[0]
}

export function saveEnvironmentProfile(envId, input = {}) {
  if (!ACCEPTANCE_ENVIRONMENTS.includes(envId)) {
    throw new Error(`Môi trường không hợp lệ: ${envId} (chỉ hỗ trợ UAT, Canary, Production).`)
  }

  const saved = loadRawEnvMap()
  const prev = { ...(DEFAULT_ENV_PROFILES[envId] || {}), ...(saved[envId] || {}) }

  // Keep existing password if UI sends masked placeholder '••••••••'
  let nextPassword = prev.password || ''
  if (input.password !== undefined) {
    const incoming = String(input.password)
    if (incoming === '') {
      nextPassword = ''
    } else if (!/^•+$/.test(incoming.trim())) {
      nextPassword = incoming
    }
  }

  // Parse & validate TOTP Secret (accepts Base32, otpauth://totp/..., or otpauth-migration://...)
  let nextTotpSecret = prev.totpSecret || ''
  let totpMeta = null
  if (input.totpSecret !== undefined) {
    const incoming = String(input.totpSecret).trim()
    if (incoming === '') {
      nextTotpSecret = ''
    } else if (!/^•+$/.test(incoming)) {
      totpMeta = parseTotpInput(incoming)
      nextTotpSecret = totpMeta.secret
    }
  }

  // Keep existing apiAuthHeader if UI sends masked placeholder
  let nextApiAuth = prev.apiAuthHeader || ''
  if (input.apiAuthHeader !== undefined) {
    const incoming = String(input.apiAuthHeader).trim()
    if (incoming === '') nextApiAuth = ''
    else if (!/^•+$/.test(incoming)) nextApiAuth = incoming
  }

  saved[envId] = {
    id: envId,
    label: envId,
    baseUrl: input.baseUrl !== undefined ? String(input.baseUrl || '').trim() : prev.baseUrl || '',
    apiBaseUrl: input.apiBaseUrl !== undefined ? String(input.apiBaseUrl || '').trim() : prev.apiBaseUrl || '',
    secondaryUrl: input.secondaryUrl !== undefined ? String(input.secondaryUrl || '').trim() : prev.secondaryUrl || '',
    loginUrl: input.loginUrl !== undefined ? String(input.loginUrl || '').trim() : prev.loginUrl || '',
    username: input.username !== undefined ? String(input.username || '').trim() : prev.username || '',
    password: nextPassword,
    totpSecret: nextTotpSecret,
    apiAuthHeader: nextApiAuth,
    apiExtraHeaders: input.apiExtraHeaders !== undefined ? String(input.apiExtraHeaders || '').trim() : prev.apiExtraHeaders || '',
    notes: input.notes !== undefined ? String(input.notes || '').trim() : prev.notes || '',
    safeReadOnly: input.safeReadOnly !== undefined ? Boolean(input.safeReadOnly) : Boolean(prev.safeReadOnly),
  }

  setMeta('acceptance_env_profiles', JSON.stringify(saved))
  return {
    ...getEnvironmentProfile(envId),
    totpMeta,
  }
}

export function previewEnvTotp(envId, rawOverride = '') {
  const overrideTrimmed = String(rawOverride || '').trim()
  let secretToUse = ''
  if (overrideTrimmed && !/^•+$/.test(overrideTrimmed)) {
    secretToUse = overrideTrimmed
  } else {
    const prof = getEnvironmentProfile(envId, { includeSecrets: true })
    secretToUse = prof?.totpSecret || ''
  }
  if (!secretToUse) {
    throw new Error(`Chưa có mã TOTP Secret cho môi trường ${envId}.`)
  }
  return generateTotpCode(secretToUse)
}

function findCachedPlaywrightChromium() {
  try {
    const localAppData = process.env.LOCALAPPDATA || ''
    if (!localAppData) return null
    const base = join(localAppData, 'ms-playwright')
    if (!existsSync(base)) return null
    const dirs = readdirSync(base)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort()
      .reverse()
    for (const d of dirs) {
      const winExe = join(base, d, 'chrome-win', 'chrome.exe')
      if (existsSync(winExe)) return winExe
      const win64Exe = join(base, d, 'chrome-win64', 'chrome.exe')
      if (existsSync(win64Exe)) return win64Exe
    }
  } catch {}
  return null
}

function getBrowserLaunchCandidates(headless) {
  const candidates = [
    { label: 'Google Chrome', opts: { channel: 'chrome', headless } },
    { label: 'Microsoft Edge', opts: { channel: 'msedge', headless } },
  ]
  const cachedExe = findCachedPlaywrightChromium()
  if (cachedExe) {
    candidates.push({
      label: 'Cached Playwright Chromium',
      opts: { executablePath: cachedExe, headless },
    })
  }
  return candidates
}

/**
 * Launch Chromium using installed Chrome -> Edge -> cached Playwright Chromium.
 */
export async function launchLocalBrowser({ headless = true } = {}) {
  const errors = []
  for (const attempt of getBrowserLaunchCandidates(headless)) {
    try {
      const browser = await chromium.launch({
        ...attempt.opts,
        args: ['--disable-blink-features=AutomationControlled'],
      })
      return { browser, browserName: attempt.label }
    } catch (e) {
      errors.push(`${attempt.label}: ${e.message}`)
    }
  }

  throw new Error(
    `Không thể khởi chạy trình duyệt local (Chrome/Edge/Chromium). Chi tiết: ${errors.join(' | ')}`
  )
}

/**
 * Launch a Persistent Chrome Profile Context for an environment (keeps cookies, localStorage,
 * IndexedDB, Service Workers, and "Trust this device" 2FA cookies just like real Chrome).
 * Falls back cleanly to ephemeral context + storageState if profile directory is locked.
 */
export async function launchEnvBrowserContext(envId, { headless = true, recordVideoDir = null } = {}) {
  // Close any lingering manual login browser for this env first to avoid profile lock
  if (activeLoginSessions.has(envId)) {
    await cancelInteractiveEnvLogin(envId)
  }

  const profileDir = getEnvProfileDir(envId)
  mkdirSync(profileDir, { recursive: true })

  const sharedContextOpts = {
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
    args: ['--disable-blink-features=AutomationControlled'],
    ...(recordVideoDir ? { recordVideo: { dir: recordVideoDir, size: { width: 1280, height: 720 } } } : {}),
  }

  // Try Persistent Context first (best for Google Authenticator / Trust this device / SSO)
  for (const attempt of getBrowserLaunchCandidates(headless)) {
    try {
      const context = await chromium.launchPersistentContext(profileDir, {
        ...attempt.opts,
        ...sharedContextOpts,
      })
      await injectSavedSessionStorage(context, envId)
      return {
        browser: null,
        context,
        browserName: `${attempt.label} (Persistent Profile)`,
        isPersistent: true,
      }
    } catch (e) {
      console.warn(`[Acceptance Env] Persistent launch failed (${attempt.label}):`, e.message.slice(0, 140))
    }
  }

  // Fallback: standard browser + storageState
  const { browser, browserName } = await launchLocalBrowser({ headless })
  const sessionFile = getSessionFilePath(envId)
  const info = getSessionStateInfo(envId)
  const ctxOpts = {
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
    ...(info.hasSession && existsSync(sessionFile) ? { storageState: sessionFile } : {}),
    ...(recordVideoDir ? { recordVideo: { dir: recordVideoDir, size: { width: 1280, height: 720 } } } : {}),
  }
  const context = await browser.newContext(ctxOpts)
  await injectSavedSessionStorage(context, envId)
  return { browser, context, browserName, isPersistent: false }
}

/**
 * Inspect whether a page is currently showing a Login screen or 2FA / Google Authenticator OTP screen.
 */
export async function detectLoginScreen(page) {
  try {
    return await page.evaluate(() => {
      const isVis = (el) => {
        const r = el.getBoundingClientRect()
        const st = window.getComputedStyle(el)
        return r.width > 10 && r.height > 10 && st.display !== 'none' && st.visibility !== 'hidden'
      }

      const url = window.location.href.toLowerCase()
      const passInputs = Array.from(document.querySelectorAll('input[type="password"]')).filter(isVis)
      const hasPasswordField = passInputs.length > 0
      const urlLooksLikeLogin = /\/(login|signin|sign-in|auth|sso|2fa|mfa|otp|challenge)(\b|\/|\?|#)/i.test(url)
      const bodyText = (document.body?.innerText || '').toLowerCase()

      const otpTextHit =
        bodyText.includes('authenticator') ||
        bodyText.includes('mã xác thực') ||
        bodyText.includes('mã xác minh') ||
        bodyText.includes('xác thực 2 bước') ||
        bodyText.includes('2-step verification') ||
        bodyText.includes('verification code') ||
        bodyText.includes('6-digit') ||
        bodyText.includes('6 chữ số') ||
        bodyText.includes('mã otp') ||
        bodyText.includes('totp')

      const otpInputs = Array.from(
        document.querySelectorAll(
          'input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="totp" i], input[name*="2fa" i], input[name*="pin" i], input[id*="totp" i], input[id*="otp" i], input[type="tel"], input[inputmode="numeric"]'
        )
      ).filter(isVis)

      const singleCharInputs = Array.from(document.querySelectorAll('input[maxlength="1"]')).filter(isVis)

      const isOtpPage =
        !hasPasswordField &&
        (otpTextHit && (otpInputs.length > 0 || singleCharInputs.length >= 4 || Array.from(document.querySelectorAll('input[type="text"], input[type="number"]')).filter(isVis).length > 0))

      const isLoginPage =
        hasPasswordField ||
        isOtpPage ||
        (urlLooksLikeLogin &&
          (bodyText.includes('đăng nhập') ||
            bodyText.includes('login') ||
            bodyText.includes('sign in') ||
            bodyText.includes('mật khẩu') ||
            otpTextHit))

      return {
        isLoginPage,
        isOtpPage,
        hasPasswordField,
        urlLooksLikeLogin,
        url: window.location.href,
      }
    })
  } catch {
    return { isLoginPage: false, isOtpPage: false, hasPasswordField: false, urlLooksLikeLogin: false, url: page.url() }
  }
}

/**
 * Capture BOTH Playwright storageState (cookies + localStorage) AND sessionStorage across all pages.
 */
export async function captureContextAuthState(context, envId, { requireNonEmpty = true } = {}) {
  const storageState = await context.storageState()
  const sessionStorageByOrigin = {}

  for (const p of context.pages()) {
    try {
      const originData = await p.evaluate(() => {
        if (!window.location.origin || window.location.origin === 'null') return null
        const entries = {}
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i)
          if (k) entries[k] = window.sessionStorage.getItem(k)
        }
        return { origin: window.location.origin, entries }
      })
      if (originData && originData.origin && Object.keys(originData.entries).length > 0) {
        sessionStorageByOrigin[originData.origin] = originData.entries
      }
    } catch {}
  }

  const cookieCount = Array.isArray(storageState?.cookies) ? storageState.cookies.length : 0
  const localStorageCount = Array.isArray(storageState?.origins)
    ? storageState.origins.reduce((acc, o) => acc + (Array.isArray(o.localStorage) ? o.localStorage.length : 0), 0)
    : 0
  const sessionStorageCount = Object.values(sessionStorageByOrigin).reduce(
    (acc, obj) => acc + Object.keys(obj).length,
    0
  )

  if (requireNonEmpty && cookieCount + localStorageCount + sessionStorageCount === 0) {
    throw new Error(
      'Không phát hiện dữ liệu phiên đăng nhập nào (0 cookies, 0 localStorage, 0 sessionStorage). Hãy đăng nhập hoàn tất vào hệ thống trên trình duyệt rồi mới bấm Lưu Session!'
    )
  }

  writeFileSync(getSessionFilePath(envId), JSON.stringify(storageState, null, 2), 'utf8')
  writeFileSync(getSessionStorageFilePath(envId), JSON.stringify(sessionStorageByOrigin, null, 2), 'utf8')

  return { cookieCount, localStorageCount, sessionStorageCount }
}

/**
 * Inject saved sessionStorage into a BrowserContext before any page loads.
 */
export async function injectSavedSessionStorage(context, envId) {
  const ssPath = getSessionStorageFilePath(envId)
  if (!existsSync(ssPath)) return false
  try {
    const map = JSON.parse(readFileSync(ssPath, 'utf8'))
    if (!map || Object.keys(map).length === 0) return false
    await context.addInitScript((originMap) => {
      try {
        const entries = originMap[window.location.origin]
        if (entries && typeof entries === 'object') {
          for (const [k, v] of Object.entries(entries)) {
            if (window.sessionStorage.getItem(k) === null) {
              window.sessionStorage.setItem(k, String(v))
            }
          }
        }
      } catch {}
    }, map)
    return true
  } catch {
    return false
  }
}

async function fillAndSubmitOtpOnPage(page, totpSecret, onLog = () => {}) {
  // Guard against code expiring mid-submit (wait if <= 4 seconds remaining)
  let totp = generateTotpCode(totpSecret)
  if (totp.remainingSeconds <= 4) {
    onLog('info', `Mã TOTP chỉ còn ${totp.remainingSeconds}s — đợi sang chu kỳ 30s mới để tránh hết hạn...`)
    await page.waitForTimeout((totp.remainingSeconds + 1) * 1000)
    totp = generateTotpCode(totpSecret)
  }

  onLog('info', `Đang tự động nhập mã Google Authenticator 6 số (còn ${totp.remainingSeconds}s)...`)

  // Case 1: 6 segmented 1-char OTP input boxes
  const segmented = page.locator('input[maxlength="1"]:visible')
  const segCount = await segmented.count()
  if (segCount >= totp.code.length) {
    for (let i = 0; i < totp.code.length; i++) {
      await segmented.nth(i).fill(totp.code[i], { timeout: 5000 })
    }
  } else {
    // Case 2: Single OTP input box
    const otpSelectors = [
      'input[autocomplete="one-time-code"]:visible',
      'input[id*="totp" i]:visible',
      'input[name*="totp" i]:visible',
      'input[name*="otp" i]:visible',
      'input[id*="otp" i]:visible',
      'input[name*="code" i]:visible',
      'input[name*="pin" i]:visible',
      'input[type="tel"]:visible',
      'input[inputmode="numeric"]:visible',
      'input[type="number"]:visible',
      'input[type="text"]:visible',
    ]
    let filled = false
    for (const sel of otpSelectors) {
      const loc = page.locator(sel).first()
      if ((await loc.count()) > 0) {
        await loc.click({ timeout: 5000 }).catch(() => {})
        await loc.fill(totp.code, { timeout: 8000 })
        filled = true
        break
      }
    }
    if (!filled) {
      return { ok: false, reason: 'Không tìm thấy ô nhập mã Google Authenticator (OTP).' }
    }
  }

  // Tick "Trust this device" / "Don't ask again" checkbox if present
  const trustCheckbox = page.locator('input[type="checkbox"]:visible').first()
  if ((await trustCheckbox.count()) > 0) {
    const isChecked = await trustCheckbox.isChecked().catch(() => true)
    if (!isChecked) {
      await trustCheckbox.check().catch(() => {})
    }
  }

  // Click Verify / Next / Confirm button or press Enter
  const submitSelectors = [
    'button[type="submit"]:visible',
    'button:has-text("Xác nhận"):visible',
    'button:has-text("Xác thực"):visible',
    'button:has-text("Tiếp theo"):visible',
    'button:has-text("Verify"):visible',
    'button:has-text("Next"):visible',
    'button:has-text("Submit"):visible',
    'button:has-text("Đăng nhập"):visible',
  ]
  let clicked = false
  for (const sel of submitSelectors) {
    const btn = page.locator(sel).first()
    if ((await btn.count()) > 0) {
      await btn.click({ timeout: 8000 }).catch(() => {})
      clicked = true
      break
    }
  }
  if (!clicked) {
    await page.keyboard.press('Enter').catch(() => {})
  }

  return { ok: true }
}

/**
 * Attempt automatic login (supports single-step, 2-step SSO, TOTP Google Authenticator auto-fill,
 * and interactive pause-for-OTP if browser is visible and no TOTP secret is configured).
 */
export async function performAutoLoginOnPage(page, context, envProfile, onLog = () => {}, { headless = false } = {}) {
  const username = String(envProfile?.username || '').trim()
  const password = String(envProfile?.password || '')
  const totpSecret = String(envProfile?.totpSecret || '').trim()

  await page.waitForTimeout(1200)
  let check = await detectLoginScreen(page)
  if (!check.isLoginPage) {
    return { attempted: false, loggedIn: true, reason: 'Trang không yêu cầu đăng nhập.' }
  }

  if (!username && !password && !totpSecret) {
    return {
      attempted: false,
      loggedIn: false,
      reason: 'Trang yêu cầu đăng nhập nhưng chưa cấu hình Tài khoản / Mật khẩu hoặc Session cho môi trường này.',
    }
  }

  onLog('info', `Phát hiện màn hình đăng nhập tại ${check.url}. Đang xử lý đăng nhập tự động...`)

  // Step A: Fill username & password (supports both combined form and 2-step email -> Next -> password)
  if (!check.isOtpPage && username) {
    const userSelectors = [
      'input[name*="user" i]:visible',
      'input[name*="email" i]:visible',
      'input[name*="identifier" i]:visible',
      'input[name*="phone" i]:visible',
      'input[name*="account" i]:visible',
      'input[id*="user" i]:visible',
      'input[id*="email" i]:visible',
      'input[type="email"]:visible',
      'input[placeholder*="đăng nhập" i]:visible',
      'input[placeholder*="email" i]:visible',
      'input[placeholder*="tài khoản" i]:visible',
      'input[placeholder*="số điện thoại" i]:visible',
      'input[type="text"]:visible',
    ]

    let userLocator = null
    for (const sel of userSelectors) {
      const loc = page.locator(sel).first()
      if ((await loc.count()) > 0) {
        userLocator = loc
        break
      }
    }

    if (userLocator) {
      await userLocator.click({ timeout: 5000 }).catch(() => {})
      await userLocator.fill(username, { timeout: 8000 })

      // If password field is NOT visible yet (2-step login like Google), click Next/Tiếp theo first
      if (!check.hasPasswordField) {
        const nextBtn = page
          .locator('button:has-text("Tiếp theo"):visible, button:has-text("Next"):visible, button:has-text("Tiếp tục"):visible, button[type="submit"]:visible')
          .first()
        if ((await nextBtn.count()) > 0) {
          await nextBtn.click({ timeout: 8000 }).catch(() => {})
        } else {
          await userLocator.press('Enter').catch(() => {})
        }
        await page.waitForTimeout(2500)
        check = await detectLoginScreen(page)
      }
    }
  }

  // Fill password if visible
  const passLocator = page.locator('input[type="password"]:visible').first()
  if ((await passLocator.count()) > 0 && password) {
    await passLocator.click({ timeout: 5000 }).catch(() => {})
    await passLocator.fill(password, { timeout: 8000 })

    const submitSelectors = [
      'button[type="submit"]:visible',
      'button:has-text("Đăng nhập"):visible',
      'button:has-text("Tiếp theo"):visible',
      'button:has-text("Next"):visible',
      'button:has-text("Login"):visible',
      'button:has-text("Sign in"):visible',
      'input[type="submit"]:visible',
    ]
    let clicked = false
    for (const sel of submitSelectors) {
      const btn = page.locator(sel).first()
      if ((await btn.count()) > 0) {
        await btn.click({ timeout: 8000 }).catch(() => {})
        clicked = true
        break
      }
    }
    if (!clicked) {
      await passLocator.press('Enter').catch(() => {})
    }
  }

  // Wait up to 12s for either login success OR 2FA/OTP screen to appear
  let otpSubmitted = false
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(1000)
    const after = await detectLoginScreen(page)

    if (!after.isLoginPage) {
      await page.waitForTimeout(1200)
      try {
        const stats = await captureContextAuthState(context, envProfile.id, { requireNonEmpty: false })
        onLog(
          'success',
          `Đăng nhập tự động thành công (${stats.cookieCount} cookies, ${stats.localStorageCount} localStorage, ${stats.sessionStorageCount} sessionStorage)!`
        )
      } catch {}
      return { attempted: true, loggedIn: true, url: page.url() }
    }

    // Handle Google Authenticator / OTP screen
    if (after.isOtpPage && !otpSubmitted) {
      if (totpSecret) {
        otpSubmitted = true
        const otpRes = await fillAndSubmitOtpOnPage(page, totpSecret, onLog)
        if (!otpRes.ok) {
          return { attempted: true, loggedIn: false, reason: otpRes.reason }
        }
        continue
      } else if (!headless) {
        // Human-in-the-loop pause: wait up to 90s for user to type OTP manually in Chrome
        onLog(
          'warn',
          'Phát hiện màn hình Google Authenticator (OTP) nhưng chưa nhập TOTP Secret. Đang tạm dừng tối đa 90 giây để bạn nhập mã OTP trực tiếp trên cửa sổ Chrome...'
        )
        for (let w = 0; w < 90; w++) {
          await page.waitForTimeout(1000)
          const checkManual = await detectLoginScreen(page)
          if (!checkManual.isLoginPage) {
            await page.waitForTimeout(1200)
            try {
              await captureContextAuthState(context, envProfile.id, { requireNonEmpty: false })
            } catch {}
            onLog('success', 'Đã nhận xác thực OTP từ bạn và lưu Session thành công!')
            return { attempted: true, loggedIn: true, url: page.url() }
          }
        }
        return {
          attempted: true,
          loggedIn: false,
          reason: 'Quá 90 giây chờ nhập mã Google Authenticator (OTP). Bạn có thể nhập TOTP Secret Key trong "Môi trường & Login" để tự động hóa bước này.',
        }
      } else {
        return {
          attempted: true,
          loggedIn: false,
          reason: 'Trang yêu cầu mã Google Authenticator (2FA) nhưng đang chạy Headless và chưa có TOTP Secret Key. Hãy thêm TOTP Secret Key trong "Môi trường & Login" hoặc chuyển sang chế độ "Xem Chrome".',
        }
      }
    }
  }

  const errHint = await page
    .evaluate(() => {
      const errEl = document.querySelector('.ant-message-error, .ant-alert-error, .error, [role="alert"], .text-danger, .text-red-500')
      return errEl ? (errEl.innerText || '').trim().slice(0, 180) : ''
    })
    .catch(() => '')

  return {
    attempted: true,
    loggedIn: false,
    reason: errHint
      ? `Đăng nhập tự động không thành công: ${errHint}`
      : 'Không vượt qua được màn hình Login/2FA. Kiểm tra lại Tài khoản, Mật khẩu, mã TOTP Secret hoặc dùng "Mở Chrome đăng nhập tay".',
  }
}

/**
 * Test & save session automatically using saved username/password + optional TOTP Secret.
 */
export async function autoLoginAndSaveEnvSession(envId, { headless = false } = {}) {
  if (!ACCEPTANCE_ENVIRONMENTS.includes(envId)) {
    throw new Error(`Môi trường không hợp lệ: ${envId}`)
  }

  const profile = getEnvironmentProfile(envId, { includeSecrets: true })
  const targetUrl = String(profile.loginUrl || profile.baseUrl || '').trim()
  if (!targetUrl) {
    throw new Error(`Vui lòng nhập Base URL cho môi trường ${envId} trước.`)
  }
  if (!profile.username || !profile.password) {
    throw new Error(`Vui lòng nhập Tài khoản và Mật khẩu cho môi trường ${envId} trước khi dùng Đăng nhập tự động.`)
  }

  const normalizedUrl = /^https?:\/\//i.test(targetUrl) ? targetUrl : `https://${targetUrl}`
  const { browser, context, browserName } = await launchEnvBrowserContext(envId, { headless })

  try {
    const pages = context.pages()
    const page = pages[0] || (await context.newPage())
    await page.goto(normalizedUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})

    const res = await performAutoLoginOnPage(page, context, profile, () => {}, { headless })
    if (!res.loggedIn) {
      throw new Error(res.reason || 'Đăng nhập tự động thất bại.')
    }

    const stats = await captureContextAuthState(context, envId, { requireNonEmpty: true })
    return {
      ok: true,
      envId,
      browserName,
      finalUrl: page.url(),
      stats,
      profile: getEnvironmentProfile(envId),
    }
  } finally {
    try { await context.close() } catch {}
    if (browser) {
      try { await browser.close() } catch {}
    }
  }
}

/**
 * Open a visible Persistent Chrome browser so user can log in once manually (supports SSO/OTP/Google Auth).
 */
export async function startInteractiveEnvLogin(envId, overrideUrl = '') {
  if (!ACCEPTANCE_ENVIRONMENTS.includes(envId)) {
    throw new Error(`Môi trường không hợp lệ: ${envId}`)
  }

  if (activeLoginSessions.has(envId)) {
    await cancelInteractiveEnvLogin(envId)
  }

  const profile = getEnvironmentProfile(envId, { includeSecrets: true })
  const targetUrl = String(overrideUrl || profile.loginUrl || profile.baseUrl || '').trim()
  if (!targetUrl) {
    throw new Error(`Vui lòng nhập Base URL hoặc Login URL cho môi trường ${envId} trước khi mở trình duyệt đăng nhập.`)
  }

  const normalizedUrl = /^https?:\/\//i.test(targetUrl) ? targetUrl : `https://${targetUrl}`
  const { browser, context, browserName } = await launchEnvBrowserContext(envId, { headless: false })
  const pages = context.pages()
  const page = pages[0] || (await context.newPage())

  activeLoginSessions.set(envId, {
    browser,
    context,
    page,
    startedAt: new Date().toISOString(),
  })

  const cleanup = () => activeLoginSessions.delete(envId)
  if (browser) browser.on('disconnected', cleanup)
  else context.on('close', cleanup)

  try {
    await page.goto(normalizedUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
  } catch (err) {
    console.warn(`[Acceptance Login] Goto warning (${normalizedUrl}):`, err.message)
  }

  return {
    ok: true,
    envId,
    browserName,
    targetUrl: normalizedUrl,
    profile: getEnvironmentProfile(envId),
  }
}

export async function saveInteractiveEnvLogin(envId) {
  const active = activeLoginSessions.get(envId)
  if (!active) {
    throw new Error(`Không có cửa sổ trình duyệt đăng nhập nào đang mở cho môi trường ${envId}. Hãy bấm "Mở Chrome đăng nhập tay" trước.`)
  }

  const pages = active.context.pages()
  const activePage = pages[pages.length - 1] || active.page
  const loginCheck = activePage ? await detectLoginScreen(activePage) : { isLoginPage: false }

  if (loginCheck.isLoginPage) {
    throw new Error(
      `Trình duyệt vẫn đang ở màn hình đăng nhập/OTP (${loginCheck.url}). Hãy hoàn tất đăng nhập (kể cả nhập Google Authenticator) vào hẳn giao diện bên trong rồi mới bấm "Đã đăng nhập xong — Lưu Session"!`
    )
  }

  const stats = await captureContextAuthState(active.context, envId, { requireNonEmpty: true })

  activeLoginSessions.delete(envId)
  try { await active.context.close() } catch {}
  if (active.browser) {
    try { await active.browser.close() } catch {}
  }

  return {
    ok: true,
    envId,
    stats,
    profile: getEnvironmentProfile(envId),
  }
}

export async function cancelInteractiveEnvLogin(envId) {
  const active = activeLoginSessions.get(envId)
  if (active) {
    activeLoginSessions.delete(envId)
    try { await active.context.close() } catch {}
    if (active.browser) {
      try { await active.browser.close() } catch {}
    }
  }
  return { ok: true, profile: getEnvironmentProfile(envId) }
}

export function clearEnvSession(envId) {
  const sessionPath = getSessionFilePath(envId)
  const ssPath = getSessionStorageFilePath(envId)
  const profileDir = getEnvProfileDir(envId)
  if (existsSync(sessionPath)) unlinkSync(sessionPath)
  if (existsSync(ssPath)) unlinkSync(ssPath)
  if (existsSync(profileDir)) {
    try {
      rmSync(profileDir, { recursive: true, force: true })
    } catch {}
  }
  return { ok: true, profile: getEnvironmentProfile(envId) }
}

function findTokenInKvEntries(entries = []) {
  const TOKEN_KEY_RE = /(access[_-]?token|auth[_-]?token|id[_-]?token|jwt|^token$|bearer)/i
  const JWT_RE = /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/

  const scanObj = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 3) return null
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') {
        const trimmed = v.replace(/^Bearer\s+/i, '').trim()
        if (JWT_RE.test(trimmed)) return { token: trimmed, key: k }
        if (TOKEN_KEY_RE.test(k) && trimmed.length >= 20 && !/\s/.test(trimmed)) {
          return { token: trimmed, key: k }
        }
      } else if (v && typeof v === 'object') {
        const nested = scanObj(v, depth + 1)
        if (nested) return nested
      }
    }
    return null
  }

  for (const { name, value } of entries) {
    if (!value || typeof value !== 'string') continue
    const raw = value.trim()
    const clean = raw.replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').trim()
    if (JWT_RE.test(clean)) return { token: clean, key: name }
    if (TOKEN_KEY_RE.test(name) && clean.length >= 20 && !/\s/.test(clean) && !clean.startsWith('{')) {
      return { token: clean, key: name }
    }
    if (raw.startsWith('{') || raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        const found = scanObj(parsed)
        if (found) return { token: found.token, key: `${name}.${found.key}` }
      } catch {}
    }
  }
  return null
}

/**
 * Extract Auth (Custom Authorization header, Bearer token from localStorage/sessionStorage/cookies,
 * and Cookie header) from the saved environment session for direct BE/API testing.
 */
export function extractSessionAuthForApi(envId, targetUrl = '') {
  const profile = getEnvironmentProfile(envId, { includeSecrets: true })
  const sessionPath = getSessionFilePath(envId)
  const ssPath = getSessionStorageFilePath(envId)

  let targetHost = ''
  try {
    if (targetUrl) targetHost = new URL(targetUrl).hostname.toLowerCase()
  } catch {}

  let cookiePairs = []
  let bearerToken = ''
  let tokenSource = ''

  if (existsSync(sessionPath)) {
    try {
      const parsed = JSON.parse(readFileSync(sessionPath, 'utf8'))
      const cookies = Array.isArray(parsed?.cookies) ? parsed.cookies : []
      for (const c of cookies) {
        if (!c?.name) continue
        const dom = String(c.domain || '').replace(/^\./, '').toLowerCase()
        const domainMatches = !targetHost || !dom || targetHost === dom || targetHost.endsWith('.' + dom)
        if (domainMatches) {
          cookiePairs.push(`${c.name}=${c.value}`)
        }
      }
      // Also check cookies for JWT token
      const fromCookie = findTokenInKvEntries(cookies.map((c) => ({ name: c.name, value: c.value })))
      if (fromCookie) {
        bearerToken = fromCookie.token
        tokenSource = `cookie:${fromCookie.key}`
      }

      // Scan localStorage across origins (prefer matching host)
      const origins = Array.isArray(parsed?.origins) ? parsed.origins : []
      for (const o of origins) {
        const ls = Array.isArray(o.localStorage) ? o.localStorage : []
        const found = findTokenInKvEntries(ls)
        if (found) {
          bearerToken = found.token
          tokenSource = `localStorage:${found.key}`
          break
        }
      }
    } catch {}
  }

  if (!bearerToken && existsSync(ssPath)) {
    try {
      const ssMap = JSON.parse(readFileSync(ssPath, 'utf8'))
      for (const entries of Object.values(ssMap || {})) {
        const list = Object.entries(entries || {}).map(([name, value]) => ({ name, value }))
        const found = findTokenInKvEntries(list)
        if (found) {
          bearerToken = found.token
          tokenSource = `sessionStorage:${found.key}`
          break
        }
      }
    } catch {}
  }

  // Parse optional extra headers (JSON or "Key: Value" lines)
  const extraHeaders = {}
  if (profile.apiExtraHeaders) {
    const rawExtra = String(profile.apiExtraHeaders).trim()
    if (rawExtra.startsWith('{')) {
      try {
        Object.assign(extraHeaders, JSON.parse(rawExtra))
      } catch {}
    } else {
      for (const line of rawExtra.split('\n')) {
        const idx = line.indexOf(':')
        if (idx > 0) {
          const k = line.slice(0, idx).trim()
          const v = line.slice(idx + 1).trim()
          if (k) extraHeaders[k] = v
        }
      }
    }
  }

  // Custom Authorization header in env profile takes highest priority
  let authorizationHeader = ''
  let authSource = ''
  if (profile.apiAuthHeader) {
    const custom = String(profile.apiAuthHeader).trim()
    authorizationHeader = /^(Bearer|Basic|Token)\s+/i.test(custom) ? custom : `Bearer ${custom}`
    authSource = 'custom_env_header'
  } else if (bearerToken) {
    authorizationHeader = `Bearer ${bearerToken}`
    authSource = tokenSource
  }

  return {
    authorizationHeader,
    authSource,
    cookieHeader: cookiePairs.join('; '),
    cookieCount: cookiePairs.length,
    extraHeaders,
    hasAuth: Boolean(authorizationHeader || cookiePairs.length > 0),
    apiBaseUrl: profile.apiBaseUrl || profile.baseUrl || '',
  }
}
