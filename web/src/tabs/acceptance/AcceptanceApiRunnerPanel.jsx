import { useEffect, useState } from 'react'
import {
  Server,
  Play,
  Sparkles,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  AlertTriangle,
  Globe,
  Code2,
  Plus,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { api } from '../../lib/api.js'

export function AcceptanceApiRunnerPanel({
  session,
  envProfile,
  onOpenEnvConfig,
  onSessionUpdated,
  onRunApiSuite,
  isRunningApi = false,
  lastApiRun = null,
}) {
  const [apiBaseUrl, setApiBaseUrl] = useState('')
  const [safeMode, setSafeMode] = useState(Boolean(envProfile?.safeReadOnly || session?.environment === 'Production'))
  const [authInfo, setAuthInfo] = useState(null)
  const [showGenerator, setShowGenerator] = useState(false)
  const [rawCurl, setRawCurl] = useState('')
  const [contractNotes, setContractNotes] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [genSuccess, setGenSuccess] = useState('')

  useEffect(() => {
    setApiBaseUrl(envProfile?.apiBaseUrl || envProfile?.baseUrl || '')
    setSafeMode(Boolean(envProfile?.safeReadOnly || session?.environment === 'Production'))
  }, [envProfile?.id, envProfile?.apiBaseUrl, envProfile?.baseUrl, envProfile?.safeReadOnly, session?.environment])

  useEffect(() => {
    if (!session?.environment) return
    api(`/api/acceptance/environments/${encodeURIComponent(session.environment)}/auth-inspect`)
      .then((res) => {
        if (!res.error) setAuthInfo(res)
      })
      .catch(() => {})
  }, [session?.environment, envProfile?.hasSession, envProfile?.hasApiAuthHeader])

  const apiItems = (session?.checklist || []).filter((i) => i.selected !== false && i.testType === 'auto_api')
  const runnableApiItems = apiItems.filter((i) => i.apiSpec?.url)

  const handleGenerateApiCases = async () => {
    setIsGenerating(true)
    setGenError('')
    setGenSuccess('')
    try {
      const res = await api(`/api/acceptance/sessions/${session.id}/api/generate`, {
        method: 'POST',
        body: JSON.stringify({
          rawCurl: rawCurl.trim(),
          contractNotes: contractNotes.trim(),
          apiBaseUrl: apiBaseUrl.trim(),
        }),
      })
      if (res.error) throw new Error(res.error)
      onSessionUpdated?.(res.session)
      setGenSuccess(`Đã thêm ${res.addedCases?.length || 0} API Test Cases sẵn sàng chạy (0 request AI khi execute)!`)
      setRawCurl('')
      setContractNotes('')
    } catch (err) {
      setGenError(err.message)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleQuickAddFromCurl = async () => {
    if (!rawCurl.trim()) {
      setGenError('Hãy dán lệnh cURL vào ô bên trên để tạo nhanh 1 API case (0 request AI).')
      return
    }
    setGenError('')
    setGenSuccess('')
    try {
      const parsedRes = await api('/api/acceptance/parse-curl', {
        method: 'POST',
        body: JSON.stringify({ rawCurl: rawCurl.trim() }),
      })
      if (parsedRes.error) throw new Error(parsedRes.error)
      const p = parsedRes.parsed
      const cleanHeaders = {}
      for (const [k, v] of Object.entries(p.headers || {})) {
        if (!/^(authorization|cookie)$/i.test(k)) cleanHeaders[k] = v
      }
      const nextNum = (session.checklist || []).length + 1
      const newCase = {
        id: `api_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: `API-${String(nextNum).padStart(2, '0')}`,
        group: 'BE / API — Từ cURL',
        title: `[API] ${p.method} ${p.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 90)}`,
        precondition: `Session môi trường ${session.environment}`,
        steps: [`Gọi ${p.method} ${p.url}`, 'Kiểm tra HTTP 200 và JSON phản hồi'],
        expectedResult: 'API trả về HTTP 200/201 với dữ liệu đúng nghiệp vụ.',
        priority: 'P0',
        testType: 'auto_api',
        sourceRef: 'cURL trực tiếp',
        selected: true,
        status: 'pending',
        actualResult: '',
        notes: '',
        evidenceImages: [],
        apiSpec: {
          method: p.method,
          url: p.url,
          headers: cleanHeaders,
          body: p.body ?? null,
          noAuth: false,
          repeatCount: 1,
          expectedStatus: [200, 201],
          maxResponseMs: 5000,
          assertions: [],
        },
      }
      const saveRes = await api(`/api/acceptance/sessions/${session.id}`, {
        method: 'PUT',
        body: JSON.stringify({ checklist: [...(session.checklist || []), newCase] }),
      })
      if (saveRes.error) throw new Error(saveRes.error)
      onSessionUpdated?.(saveRes.session)
      setGenSuccess(`Đã thêm nhanh case ${newCase.code} từ cURL (0 request AI)!`)
      setRawCurl('')
    } catch (err) {
      setGenError(err.message)
    }
  }

  return (
    <div className="bg-white dark:bg-neutral-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-2xl p-4 shadow-xs space-y-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
            {isRunningApi ? <Loader2 size={16} className="animate-spin" /> : <Server size={15} />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">
                BE / API Direct Runner — Môi trường {session.environment}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                0 request AI khi chạy · &lt;1s/case
              </span>
              {authInfo?.hasBearerToken ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <KeyRound size={10} />
                  Bearer Token ({authInfo.authSource})
                </span>
              ) : authInfo?.cookieCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <KeyRound size={10} />
                  Session Cookies ({authInfo.cookieCount})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle size={10} />
                  Chưa phát hiện Token/Cookie
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Gọi trực tiếp Endpoint BE bằng Token từ Session, kiểm tra HTTP Status & JSON Assertions, tự xuất cURL + Response lỗi vào Draft Bug.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenEnvConfig}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700"
        >
          <Globe size={13} className="text-emerald-500" />
          Cấu hình API URL & Token
        </button>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1 min-w-[240px]">
          <input
            type="text"
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            disabled={isRunningApi}
            placeholder={`API Base URL cho ${session.environment} (VD: https://canary-api.vexere.com — bỏ trống nếu case dùng URL đầy đủ)`}
            className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRunningApi}
            onClick={() => setSafeMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-[11px] font-semibold ${
              safeMode
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-600 dark:text-gray-400'
            }`}
            title="Khi bật Safe Mode, chỉ cho phép chạy GET và chặn POST/PUT/PATCH/DELETE"
          >
            {safeMode ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
            {safeMode ? 'Safe Mode: Chỉ GET' : 'Safe Mode: Cho phép Ghi'}
          </button>

          <button
            type="button"
            onClick={() => setShowGenerator((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
          >
            <Code2 size={13} />
            Dán cURL / Sinh API Cases
            {showGenerator ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          <button
            type="button"
            disabled={isRunningApi || runnableApiItems.length === 0}
            onClick={() =>
              onRunApiSuite({
                environment: session.environment,
                apiBaseUrl: apiBaseUrl.trim(),
                safeMode,
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 shadow-xs"
          >
            {isRunningApi ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Chạy API ({runnableApiItems.length} mục)
          </button>
        </div>
      </div>

      {/* cURL & AI API Test Case Generator */}
      {(showGenerator || runnableApiItems.length === 0) && (
        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
              Nhập cURL mẫu (copy từ DevTools / Postman / Slack) hoặc Contract BE
            </span>
            <span className="text-[11px] text-gray-500">
              AI đọc cURL + Jira Card sinh đủ Happy Path + Validate 400 + Auth 401/403
            </span>
          </div>

          <textarea
            rows={4}
            value={rawCurl}
            onChange={(e) => setRawCurl(e.target.value)}
            placeholder={`curl 'https://canary-api.vexere.com/online-order/1249' -X PUT -H 'content-type: application/json' --data-raw '{"note":"2222"}'`}
            className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
          />

          <input
            type="text"
            value={contractNotes}
            onChange={(e) => setContractNotes(e.target.value)}
            placeholder="Ghi chú thêm cho BE (VD: cần test thiếu trường phone trả 400, kiểm tra gọi trùng 3 lần...)"
            className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
          />

          {genError && (
            <div className="text-xs text-rose-600 dark:text-rose-400 font-medium">{genError}</div>
          )}
          {genSuccess && (
            <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">{genSuccess}</div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateApiCases}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {isGenerating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {isGenerating ? 'AI đang sinh bộ API Cases...' : 'AI sinh bộ API Cases (Happy + Negative + Auth)'}
            </button>
            <button
              type="button"
              onClick={handleQuickAddFromCurl}
              disabled={!rawCurl.trim()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-gray-100 dark:hover:bg-neutral-800 disabled:opacity-45"
            >
              <Plus size={13} />
              Thêm nhanh 1 case từ cURL (0 AI)
            </button>
          </div>
        </div>
      )}

      {/* Last API Run Summary */}
      {lastApiRun && (
        <div className="pt-2 border-t border-gray-200 dark:border-neutral-800 space-y-2">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-gray-800 dark:text-gray-200">
              Kết quả chạy BE/API gần nhất ({lastApiRun.executedCount} mục):
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
              <CheckCircle2 size={13} /> {lastApiRun.passCount} PASS
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
              <XCircle size={13} /> {lastApiRun.failCount} FAIL
            </span>
            {lastApiRun.blockedCount > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                <AlertTriangle size={13} /> {lastApiRun.blockedCount} BLOCKED
              </span>
            )}
          </div>
          <div className="space-y-1 max-h-44 overflow-y-auto">
            {(lastApiRun.results || []).map((r) => (
              <div
                key={r.itemId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-neutral-950 border border-gray-200/70 dark:border-neutral-800 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-gray-500">{r.code}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                      r.verdict === 'pass'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : r.verdict === 'fail'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {(r.verdict || '').toUpperCase()}
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300">
                    {r.apiResult?.method} {r.apiResult?.status || '—'} · {r.apiResult?.durationMs || 0}ms
                  </span>
                  <span className="truncate text-gray-700 dark:text-gray-300">{r.title}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
