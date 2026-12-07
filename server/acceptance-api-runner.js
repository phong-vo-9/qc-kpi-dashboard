// Zero-AI-at-execution-time BE / API Direct Acceptance Runner + cURL Parser + JSON Assertion Engine
import { getAcceptanceSessionById, saveAcceptanceSession } from './db.js'
import { extractSessionAuthForApi, getEnvironmentProfile } from './acceptance-env.js'

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Parse a Chrome DevTools / Postman / bash / PowerShell cURL command into { method, url, headers, body }.
 */
export function parseCurlCommand(rawCurl = '') {
  const cleaned = String(rawCurl || '')
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^\r?\n/g, ' ')
    .trim()

  if (!cleaned) {
    throw new Error('Nội dung cURL đang trống.')
  }

  // Tokenize respecting single and double quotes
  const tokens = []
  let current = ''
  let quote = null
  let escape = false

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (escape) {
      current += ch
      escape = false
      continue
    }
    if (ch === '\\' && quote !== "'") {
      escape = true
      continue
    }
    if (quote) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }
  if (current.length > 0) tokens.push(current)

  let method = ''
  let url = ''
  const headers = {}
  let rawBody = null

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (i === 0 && /^curl(\.exe)?$/i.test(t)) continue

    if (t === '-X' || t === '--request') {
      method = String(tokens[++i] || '').toUpperCase()
      continue
    }
    if (t === '-H' || t === '--header') {
      const hLine = String(tokens[++i] || '')
      const colon = hLine.indexOf(':')
      if (colon > 0) {
        const k = hLine.slice(0, colon).trim()
        const v = hLine.slice(colon + 1).trim()
        // Ignore noisy browser-only headers
        if (k && !/^(:|sec-|accept-encoding|connection|content-length|host|origin|referer|user-agent)/i.test(k)) {
          headers[k] = v
        }
      }
      continue
    }
    if (t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary' || t === '--data-ascii') {
      rawBody = String(tokens[++i] || '')
      continue
    }
    if (t === '--url') {
      url = String(tokens[++i] || '').trim()
      continue
    }
    if (!t.startsWith('-') && /^https?:\/\//i.test(t) && !url) {
      url = t.trim()
      continue
    }
  }

  if (!url) {
    const urlMatch = cleaned.match(/https?:\/\/[^\s'"]+/)
    if (urlMatch) url = urlMatch[0]
  }
  if (!url) {
    throw new Error('Không tìm thấy URL hợp lệ trong lệnh cURL.')
  }

  if (!method) {
    method = rawBody !== null ? 'POST' : 'GET'
  }

  let body = rawBody
  if (typeof rawBody === 'string' && rawBody.trim()) {
    try {
      body = JSON.parse(rawBody)
    } catch {
      body = rawBody
    }
  }

  return {
    method,
    url,
    headers,
    body,
  }
}

/**
 * Resolve nested dot/bracket JSON path e.g. `data.items[0].status` or `error.code`.
 */
export function getValueByPath(obj, path = '') {
  if (!path || obj == null) return { exists: false, value: undefined }
  const segments = String(path)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean)

  let cur = obj
  for (const seg of segments) {
    if (cur == null || typeof cur !== 'object' || !(seg in cur)) {
      return { exists: false, value: undefined }
    }
    cur = cur[seg]
  }
  return { exists: true, value: cur }
}

/**
 * Evaluate status code, latency, and JSON assertions against an actual HTTP response.
 */
export function evaluateApiAssertions({ status, resJson, resText, durationMs, apiSpec = {} }) {
  const results = []

  // 1. Expected HTTP Status
  const rawExpStatus = apiSpec.expectedStatus
  let expectedStatuses = [200]
  if (Array.isArray(rawExpStatus) && rawExpStatus.length > 0) {
    expectedStatuses = rawExpStatus.map(Number).filter(Number.isFinite)
  } else if (rawExpStatus !== undefined && rawExpStatus !== null && rawExpStatus !== '') {
    const parsed = String(rawExpStatus)
      .split(/[,\s/]+/)
      .map(Number)
      .filter(Number.isFinite)
    if (parsed.length > 0) expectedStatuses = parsed
  }

  const statusPassed = expectedStatuses.includes(status)
  results.push({
    name: `HTTP Status ∈ [${expectedStatuses.join(', ')}]`,
    passed: statusPassed,
    expected: expectedStatuses.join(' hoặc '),
    actual: String(status),
  })

  // 2. Max latency check (optional)
  if (Number(apiSpec.maxResponseMs) > 0) {
    const maxMs = Number(apiSpec.maxResponseMs)
    results.push({
      name: `Thời gian phản hồi ≤ ${maxMs}ms`,
      passed: durationMs <= maxMs,
      expected: `<= ${maxMs}ms`,
      actual: `${durationMs}ms`,
    })
  }

  // 3. Field / Body assertions
  const assertions = Array.isArray(apiSpec.assertions) ? apiSpec.assertions : []
  for (const a of assertions) {
    const path = String(a.path || '').trim()
    const op = String(a.op || 'exists').toLowerCase()
    const expected = a.value

    if (path === '$body' || path === '') {
      const text = String(resText || '')
      if (op === 'contains') {
        const ok = text.toLowerCase().includes(String(expected || '').toLowerCase())
        results.push({ name: `Body chứa "${expected}"`, passed: ok, expected: String(expected), actual: ok ? 'Có' : 'Không tìm thấy' })
      } else if (op === 'not_contains') {
        const ok = !text.toLowerCase().includes(String(expected || '').toLowerCase())
        results.push({ name: `Body không chứa "${expected}"`, passed: ok, expected: `Không chứa "${expected}"`, actual: ok ? 'OK' : 'Vẫn xuất hiện' })
      }
      continue
    }

    const { exists, value } = getValueByPath(resJson, path)
    let passed = false
    let actualStr = exists ? (typeof value === 'object' ? JSON.stringify(value).slice(0, 120) : String(value)) : '(không tồn tại)'

    switch (op) {
      case 'exists':
        passed = exists && value !== undefined && value !== null
        break
      case 'not_exists':
        passed = !exists || value === null || value === undefined
        break
      case 'equals':
        passed = exists && String(value) === String(expected)
        break
      case 'not_equals':
        passed = exists && String(value) !== String(expected)
        break
      case 'contains':
        passed = exists && String(typeof value === 'object' ? JSON.stringify(value) : value).toLowerCase().includes(String(expected || '').toLowerCase())
        break
      case 'not_contains':
        passed = !exists || !String(typeof value === 'object' ? JSON.stringify(value) : value).toLowerCase().includes(String(expected || '').toLowerCase())
        break
      case 'type_is': {
        const actualType = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value
        passed = exists && actualType === String(expected || '').toLowerCase()
        actualStr = actualType
        break
      }
      case 'gt':
        passed = exists && Number(value) > Number(expected)
        break
      case 'gte':
        passed = exists && Number(value) >= Number(expected)
        break
      case 'lt':
        passed = exists && Number(value) < Number(expected)
        break
      case 'lte':
        passed = exists && Number(value) <= Number(expected)
        break
      case 'length_gt':
        passed = exists && (Array.isArray(value) || typeof value === 'string') && value.length > Number(expected)
        actualStr = exists && (Array.isArray(value) || typeof value === 'string') ? `length=${value.length}` : actualStr
        break
      case 'length_eq':
        passed = exists && (Array.isArray(value) || typeof value === 'string') && value.length === Number(expected)
        actualStr = exists && (Array.isArray(value) || typeof value === 'string') ? `length=${value.length}` : actualStr
        break
      default:
        passed = exists
    }

    results.push({
      name: `${path} ${op}${expected !== undefined && expected !== '' ? ` "${expected}"` : ''}`,
      passed,
      expected: expected !== undefined && expected !== '' ? `${op} ${expected}` : op,
      actual: actualStr,
    })
  }

  const allPassed = results.every((r) => r.passed)
  const failedList = results.filter((r) => !r.passed)

  return {
    allPassed,
    results,
    failedList,
  }
}

function buildRedactedCurl({ method, url, headers = {}, body = null }) {
  const parts = [`curl -X ${method} '${url}'`]
  for (const [k, v] of Object.entries(headers)) {
    if (!k) continue
    let displayVal = String(v || '')
    if (/^(authorization|cookie|x-api-key|x-auth-token)$/i.test(k)) {
      displayVal = /^Bearer\s+/i.test(displayVal) ? 'Bearer <REDACTED_TOKEN>' : '<REDACTED>'
    }
    parts.push(`  -H '${k}: ${displayVal}'`)
  }
  if (body !== null && body !== undefined && method !== 'GET' && method !== 'HEAD') {
    const serialized = typeof body === 'string' ? body : JSON.stringify(body)
    parts.push(`  --data-raw '${serialized.replace(/'/g, "'\\''")}'`)
  }
  return parts.join(' \\\n')
}

function resolveApiUrl(rawUrl = '', apiBaseUrl = '') {
  const u = String(rawUrl || '').trim()
  if (!u) return ''
  if (/^https?:\/\//i.test(u)) return u
  const base = String(apiBaseUrl || '').trim().replace(/\/$/, '')
  if (!base) return ''
  const normalizedBase = /^https?:\/\//i.test(base) ? base : `https://${base}`
  return `${normalizedBase}${u.startsWith('/') ? '' : '/'}${u}`
}

async function executeSingleApiSpec({ apiSpec, apiBaseUrl, envId, safeMode, skipAuth = false }) {
  const method = String(apiSpec?.method || 'GET').toUpperCase()
  const resolvedUrl = resolveApiUrl(apiSpec?.url, apiBaseUrl)

  if (!resolvedUrl) {
    return {
      verdict: 'blocked',
      actualResult: 'Thiếu URL endpoint (hoặc chưa cấu hình API Base URL cho môi trường này).',
      apiResult: {
        method,
        resolvedUrl: apiSpec?.url || '',
        status: 0,
        durationMs: 0,
        error: 'Thiếu URL endpoint',
        executedAt: new Date().toISOString(),
      },
    }
  }

  // Safe Mode guardrail: block mutating methods (POST/PUT/PATCH/DELETE) when Safe Mode is ON
  if (safeMode && !READ_ONLY_METHODS.has(method)) {
    return {
      verdict: 'blocked',
      actualResult: `Safe Mode đang BẬT — đã chặn request ghi [${method} ${resolvedUrl}] để bảo vệ dữ liệu trên môi trường ${envId}. Tắt Safe Mode nếu bạn chắc chắn muốn gọi API ghi.`,
      apiResult: {
        method,
        resolvedUrl,
        status: 0,
        durationMs: 0,
        blockedBySafeMode: true,
        executedAt: new Date().toISOString(),
      },
    }
  }

  const sessionAuth = skipAuth ? { authorizationHeader: '', cookieHeader: '', extraHeaders: {}, authSource: 'none' } : extractSessionAuthForApi(envId, resolvedUrl)

  const headers = {
    Accept: 'application/json, text/plain, */*',
    ...(sessionAuth.extraHeaders || {}),
    ...(apiSpec?.headers || {}),
  }

  const hasCustomAuth = Object.keys(headers).some((k) => k.toLowerCase() === 'authorization')
  if (!hasCustomAuth && sessionAuth.authorizationHeader && !apiSpec?.noAuth) {
    headers.Authorization = sessionAuth.authorizationHeader
  }
  const hasCustomCookie = Object.keys(headers).some((k) => k.toLowerCase() === 'cookie')
  if (!hasCustomCookie && sessionAuth.cookieHeader && !apiSpec?.noAuth) {
    headers.Cookie = sessionAuth.cookieHeader
  }

  let fetchBody = undefined
  if (apiSpec?.body !== undefined && apiSpec?.body !== null && !READ_ONLY_METHODS.has(method)) {
    if (typeof apiSpec.body === 'string') {
      fetchBody = apiSpec.body
    } else {
      fetchBody = JSON.stringify(apiSpec.body)
    }
    const hasCt = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
    if (!hasCt) headers['Content-Type'] = 'application/json'
  }

  const redactedCurl = buildRedactedCurl({ method, url: resolvedUrl, headers, body: apiSpec?.body })
  const repeatCount = Math.min(Math.max(Number(apiSpec?.repeatCount) || 1, 1), 5)

  const t0 = Date.now()
  let lastRes = null
  let lastText = ''
  let lastJson = null
  const repeatStatuses = []

  try {
    if (repeatCount > 1) {
      // Concurrency / idempotency burst test
      const burst = await Promise.all(
        Array.from({ length: repeatCount }).map(async () => {
          const r = await fetch(resolvedUrl, {
            method,
            headers,
            body: fetchBody,
            signal: AbortSignal.timeout(20000),
          })
          const text = await r.text()
          return { res: r, text }
        })
      )
      burst.forEach((b) => repeatStatuses.push(b.res.status))
      lastRes = burst[burst.length - 1].res
      lastText = burst[burst.length - 1].text
    } else {
      lastRes = await fetch(resolvedUrl, {
        method,
        headers,
        body: fetchBody,
        signal: AbortSignal.timeout(20000),
      })
      lastText = await lastRes.text()
      repeatStatuses.push(lastRes.status)
    }
  } catch (netErr) {
    const durationMs = Date.now() - t0
    return {
      verdict: 'fail',
      actualResult: `Lỗi kết nối khi gọi ${method} ${resolvedUrl}: ${netErr.message}`,
      apiResult: {
        method,
        resolvedUrl,
        requestBody: apiSpec?.body ?? null,
        status: 0,
        statusText: 'NETWORK_ERROR',
        durationMs,
        responseBody: '',
        assertionResults: [{ name: 'Kết nối API', passed: false, expected: 'HTTP Response', actual: netErr.message }],
        curlCommand: redactedCurl,
        authSource: apiSpec?.noAuth ? 'no_auth_case' : sessionAuth.authSource || (sessionAuth.cookieCount ? 'session_cookie' : 'none'),
        executedAt: new Date().toISOString(),
      },
    }
  }

  const durationMs = Date.now() - t0
  try {
    lastJson = lastText ? JSON.parse(lastText) : null
  } catch {
    lastJson = null
  }

  const evalRes = evaluateApiAssertions({
    status: lastRes.status,
    resJson: lastJson,
    resText: lastText,
    durationMs,
    apiSpec,
  })

  const prettyRes = lastJson
    ? JSON.stringify(lastJson, null, 2).slice(0, 4000)
    : String(lastText || '').slice(0, 4000)

  let actualResult = ''
  if (evalRes.allPassed) {
    actualResult = `PASS: ${method} ${resolvedUrl} → HTTP ${lastRes.status} (${durationMs}ms)${
      repeatCount > 1 ? ` [Burst x${repeatCount}: ${repeatStatuses.join(', ')}]` : ''
    }. Đạt ${evalRes.results.length}/${evalRes.results.length} assertions.`
  } else {
    const failSummary = evalRes.failedList
      .map((f) => `${f.name} (thực tế: ${f.actual})`)
      .join('; ')
    const snippet = lastJson?.message || lastJson?.error?.message || lastJson?.error || lastText.slice(0, 180)
    actualResult = `FAIL: ${method} ${resolvedUrl} → HTTP ${lastRes.status} (${durationMs}ms). Lỗi kiểm tra: ${failSummary}${
      snippet ? ` | Response: ${typeof snippet === 'object' ? JSON.stringify(snippet).slice(0, 180) : snippet}` : ''
    }`
  }

  return {
    verdict: evalRes.allPassed ? 'pass' : 'fail',
    actualResult,
    apiResult: {
      method,
      resolvedUrl,
      requestBody: apiSpec?.body ?? null,
      status: lastRes.status,
      statusText: lastRes.statusText || '',
      durationMs,
      repeatStatuses: repeatCount > 1 ? repeatStatuses : undefined,
      responseBody: prettyRes,
      assertionResults: evalRes.results,
      curlCommand: redactedCurl,
      authSource: apiSpec?.noAuth ? 'no_auth_case' : sessionAuth.authSource || (sessionAuth.cookieCount ? 'session_cookie' : 'none'),
      executedAt: new Date().toISOString(),
    },
  }
}

/**
 * Run selected (or all) `auto_api` checklist items directly against BE endpoints (0 AI calls!).
 */
export async function runAcceptanceApiSuite(sessionId, options = {}) {
  const session = getAcceptanceSessionById(sessionId)
  if (!session) {
    throw new Error('Không tìm thấy phiên nghiệm thu.')
  }

  const envId = options.environment || session.environment || 'UAT'
  const envProfile = getEnvironmentProfile(envId)
  const apiBaseUrl = String(options.apiBaseUrl || envProfile.apiBaseUrl || envProfile.baseUrl || '').trim()
  const safeMode = options.safeMode !== undefined
    ? Boolean(options.safeMode)
    : envId === 'Production' || Boolean(envProfile.safeReadOnly)

  const checklist = Array.isArray(session.checklist) ? [...session.checklist] : []
  const targetItems = checklist.filter((item) => {
    if (Array.isArray(options.itemIds) && options.itemIds.length > 0) {
      return options.itemIds.includes(item.id)
    }
    return item.selected !== false && item.testType === 'auto_api' && item.apiSpec?.url
  })

  if (targetItems.length === 0) {
    throw new Error(
      'Chưa có hạng mục Auto API nào có cấu hình Endpoint (apiSpec). Hãy bấm "AI sinh API Cases" hoặc dán cURL để tạo kịch bản API trước.'
    )
  }

  const runResults = []
  const resultMap = new Map()

  for (const item of targetItems) {
    const exec = await executeSingleApiSpec({
      apiSpec: item.apiSpec || {},
      apiBaseUrl,
      envId,
      safeMode,
      skipAuth: Boolean(item.apiSpec?.noAuth),
    })
    resultMap.set(item.id, exec)
    runResults.push({
      itemId: item.id,
      code: item.code,
      title: item.title,
      verdict: exec.verdict,
      actualResult: exec.actualResult,
      apiResult: exec.apiResult,
    })
  }

  const updatedChecklist = checklist.map((item) => {
    const exec = resultMap.get(item.id)
    if (!exec) return item
    const apiRes = exec.apiResult
    const failedReqs =
      exec.verdict === 'fail' && apiRes
        ? [
            {
              method: apiRes.method,
              status: apiRes.status,
              url: apiRes.resolvedUrl,
              snippet: String(apiRes.responseBody || '').slice(0, 260),
            },
          ]
        : []
    return {
      ...item,
      status: exec.verdict,
      actualResult: exec.actualResult,
      apiResult: apiRes,
      diagnostics: {
        ...(item.diagnostics || {}),
        url: apiRes?.resolvedUrl || '',
        failedRequestCount: failedReqs.length,
        failedRequests: failedReqs,
        summary: exec.verdict === 'fail' ? exec.actualResult.slice(0, 240) : '',
        executedAt: apiRes?.executedAt || new Date().toISOString(),
      },
    }
  })

  const savedSession = saveAcceptanceSession({
    ...session,
    environment: envId,
    status: 'tested',
    checklist: updatedChecklist,
  })

  return {
    ok: true,
    executedCount: runResults.length,
    passCount: runResults.filter((r) => r.verdict === 'pass').length,
    failCount: runResults.filter((r) => r.verdict === 'fail').length,
    blockedCount: runResults.filter((r) => r.verdict === 'blocked').length,
    results: runResults,
    session: savedSession,
  }
}
