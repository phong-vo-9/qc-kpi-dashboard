import { useEffect, useRef, useState } from 'react'
import {
  Play,
  Square,
  Globe,
  ShieldCheck,
  ShieldAlert,
  Video,
  Eye,
  EyeOff,
  RotateCw,
  Terminal,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  KeyRound,
  X,
  Brain,
  Zap,
  Layers,
} from 'lucide-react'

export function AcceptanceLiveRunnerPanel({
  session,
  envProfile,
  runState,
  onOpenEnvConfig,
  onStartRun,
  onStopRun,
  runnerPrefs,
  onRunnerPrefsChange,
  isStarting = false,
}) {
  const [startUrlOverride, setStartUrlOverride] = useState('')
  const [headless, setHeadless] = useState(false)
  const [retryOnFail, setRetryOnFail] = useState(true)
  const [recordVideo, setRecordVideo] = useState(true)
  const [safeMode, setSafeMode] = useState(Boolean(envProfile?.safeReadOnly || session?.environment === 'Production'))
  const [videoModalUrl, setVideoModalUrl] = useState(null)

  const aiMode = runnerPrefs?.aiMode || 'fast'
  const keepPageBetweenItems = Boolean(runnerPrefs?.keepPageBetweenItems)
  const testDataHint = runnerPrefs?.testDataHint || ''

  const logsEndRef = useRef(null)

  useEffect(() => {
    setStartUrlOverride(envProfile?.baseUrl || '')
    setSafeMode(Boolean(envProfile?.safeReadOnly || session?.environment === 'Production'))
  }, [envProfile?.id, envProfile?.baseUrl, envProfile?.safeReadOnly, session?.environment])

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [runState?.logs?.length])

  const isRunning = runState?.status === 'running'
  const autoItems = (session?.checklist || []).filter((i) => i.selected !== false && i.testType !== 'manual')
  const pendingOrFailAuto = autoItems.filter((i) => !i.status || i.status === 'pending' || i.status === 'fail' || i.status === 'blocked')

  const lastVideoUrl = runState?.videoUrl || session?.jiraSnapshot?.lastAutoRun?.videoUrl || null

  const triggerRun = (onlyPendingOrFailed = false) => {
    onStartRun({
      environment: session.environment,
      startUrl: startUrlOverride.trim() || envProfile?.baseUrl || '',
      headless,
      retryOnFail,
      recordVideo,
      safeMode,
      aiMode,
      keepPageBetweenItems,
      testDataHint: testDataHint.trim(),
      onlyPendingOrFailed,
    })
  }

  return (
    <div className="bg-white dark:bg-neutral-900 border border-indigo-200/80 dark:border-indigo-900/70 rounded-2xl p-4 shadow-xs space-y-3.5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            {isRunning ? <Loader2 size={16} className="animate-spin" /> : <Play size={15} />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold text-gray-900 dark:text-gray-100">
                Playwright Local AI Runner — Môi trường {session.environment}
              </h3>
              {envProfile?.hasSession ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <KeyRound size={10} />
                  Session hợp lệ ({(envProfile.cookieCount || 0) + (envProfile.localStorageCount || 0) + (envProfile.sessionStorageCount || 0)} mục)
                </span>
              ) : envProfile?.username && envProfile?.hasPassword ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <KeyRound size={10} />
                  Auto-Login ({envProfile.username}{envProfile.hasTotpSecret ? ' + 2FA' : ''})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle size={10} />
                  Chưa có Acc/Pass hoặc Session
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Set-of-Mark Vision (`[e1]..[eN]` vẽ trực tiếp lên ảnh) + Gộp chuỗi thao tác (Batch) + Bắt lỗi API 4xx/5xx & Console.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenEnvConfig}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700"
        >
          <Globe size={13} className="text-indigo-500" />
          Cấu hình URL & Login ({session.environment})
        </button>
      </div>

      {/* Start URL & Test Data Hint row */}
      <div className="grid md:grid-cols-2 gap-2">
        <input
          type="text"
          value={startUrlOverride}
          onChange={(e) => {
            setStartUrlOverride(e.target.value)
            onRunnerPrefsChange?.({ startUrl: e.target.value })
          }}
          disabled={isRunning}
          placeholder={`URL bắt đầu test trên ${session.environment} (VD: https://canary-guihang.vexere.com/...)`}
          className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 disabled:opacity-60"
        />
        <input
          type="text"
          value={testDataHint}
          onChange={(e) => onRunnerPrefsChange?.({ testDataHint: e.target.value })}
          disabled={isRunning}
          placeholder="Gợi ý dữ liệu mẫu cho AI (VD: Mã đơn 1249, 4 số SĐT 5678, vào menu Kho Online...)"
          className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 disabled:opacity-60"
        />
      </div>

      {/* Controls & Run CTA row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => onRunnerPrefsChange?.({ aiMode: aiMode === 'smart' ? 'fast' : 'smart' })}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold ${
              aiMode === 'smart'
                ? 'bg-violet-50 dark:bg-violet-950/50 border-violet-300 dark:border-violet-800 text-violet-700 dark:text-violet-300'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            }`}
            title="Chế độ Nhanh (flash-lite ~1-3s) vs Thông minh (flash suy luận sâu hơn)"
          >
            {aiMode === 'smart' ? <Brain size={12} /> : <Zap size={12} />}
            {aiMode === 'smart' ? 'AI: Thông minh' : 'AI: Nhanh'}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setHeadless((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              !headless
                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-600 dark:text-gray-400'
            }`}
            title="Bật xem trực tiếp cửa sổ Chrome đang chạy hoặc chạy ngầm Headless"
          >
            {headless ? <EyeOff size={12} /> : <Eye size={12} />}
            {headless ? 'Headless' : 'Xem Chrome'}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => onRunnerPrefsChange?.({ keepPageBetweenItems: !keepPageBetweenItems })}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              keepPageBetweenItems
                ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-500'
            }`}
            title="Không tải lại trang từ đầu giữa các mục AC-01 -> AC-02 -> AC-03 liên tiếp"
          >
            <Layers size={12} />
            {keepPageBetweenItems ? 'Giữ trang: BẬT' : 'Giữ trang: TẮT'}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setRetryOnFail((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              retryOnFail
                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-500'
            }`}
          >
            <RotateCw size={12} />
            Retry x2
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setRecordVideo((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              recordVideo
                ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-500'
            }`}
          >
            <Video size={12} />
            Video
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setSafeMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${
              safeMode
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 text-gray-500'
            }`}
            title="Safe Mode chặn các nút nhạy cảm như Xóa, Hủy đơn, Thanh toán"
          >
            {safeMode ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
            {safeMode ? 'Safe Mode: BẬT' : 'Safe Mode: TẮT'}
          </button>
        </div>

        {/* Primary Run / Stop CTAs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {isRunning ? (
            <button
              type="button"
              onClick={onStopRun}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs"
            >
              <Square size={13} />
              Dừng chạy (Abort)
            </button>
          ) : (
            <>
              {pendingOrFailAuto.length > 0 && pendingOrFailAuto.length < autoItems.length && (
                <button
                  type="button"
                  disabled={isStarting || !startUrlOverride.trim()}
                  onClick={() => triggerRun(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Play size={13} />
                  Chạy mục Chờ/Fail ({pendingOrFailAuto.length})
                </button>
              )}
              <button
                type="button"
                disabled={isStarting || autoItems.length === 0 || !startUrlOverride.trim()}
                onClick={() => triggerRun(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-xs"
              >
                {isStarting ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                Tự động Test ({autoItems.length} mục)
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Monitor (visible during or right after a run) */}
      {(isRunning || (runState && runState.status !== 'idle' && (runState.logs?.length > 0 || runState.liveScreenshot || lastVideoUrl))) && (
        <div className="pt-3 border-t border-gray-200 dark:border-neutral-800 space-y-3">
          {/* Status bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {isRunning ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400">
                  <Loader2 size={14} className="animate-spin" />
                  Đang chạy [{runState.currentItemCode}] ({runState.completedItems}/{runState.totalItems}) · Bước {runState.currentStep}/{runState.maxSteps}
                </span>
              ) : runState.status === 'completed' ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 size={14} />
                  Hoàn tất chạy tự động ({runState.completedItems}/{runState.totalItems} mục)
                </span>
              ) : runState.status === 'stopped' ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600">
                  <AlertTriangle size={14} />
                  Đã dừng ({runState.completedItems}/{runState.totalItems} mục)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                  <XCircle size={14} />
                  Lỗi tiến trình: {runState.error}
                </span>
              )}
            </div>

            {lastVideoUrl && !isRunning && (
              <button
                type="button"
                onClick={() => setVideoModalUrl(lastVideoUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100"
              >
                <Video size={13} />
                Xem Video quay phiên test
              </button>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {/* Live Screenshot Preview */}
            <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-neutral-950 overflow-hidden flex flex-col">
              <div className="px-3 py-1.5 bg-neutral-900 text-[11px] text-gray-300 flex items-center justify-between">
                <span className="font-medium truncate">
                  {runState.currentItemTitle || 'Ảnh màn hình trình duyệt trực tiếp'}
                </span>
                <span className="text-[10px] text-gray-400 shrink-0 ml-2">{runState.browserName || 'Playwright'}</span>
              </div>
              <div className="h-56 flex items-center justify-center bg-black/90">
                {runState.liveScreenshot ? (
                  <img
                    src={runState.liveScreenshot}
                    alt="Live Playwright preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-xs text-gray-500 flex items-center gap-2">
                    <Loader2 size={14} className={isRunning ? 'animate-spin' : 'hidden'} />
                    Đang chờ khung hình từ trình duyệt...
                  </div>
                )}
              </div>
            </div>

            {/* Live Logs Terminal */}
            <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-neutral-950 text-gray-200 overflow-hidden flex flex-col">
              <div className="px-3 py-1.5 bg-neutral-900 text-[11px] text-gray-300 flex items-center gap-1.5">
                <Terminal size={12} className="text-emerald-400" />
                Live Execution Log ({runState.logs?.length || 0})
              </div>
              <div className="h-56 overflow-y-auto p-2.5 font-mono text-[11px] space-y-1">
                {(runState.logs || []).map((log, i) => {
                  const color =
                    log.level === 'error'
                      ? 'text-rose-400'
                      : log.level === 'success'
                        ? 'text-emerald-400'
                        : log.level === 'warn'
                          ? 'text-amber-300'
                          : 'text-gray-300'
                  const time = log.ts ? new Date(log.ts).toLocaleTimeString('vi-VN', { hour12: false }) : ''
                  return (
                    <div key={i} className={`leading-relaxed break-words ${color}`}>
                      <span className="text-gray-500 mr-1.5">[{time}]</span>
                      {log.message}
                    </div>
                  )
                })}
                <div ref={logsEndRef} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {videoModalUrl && (
        <div
          onClick={() => setVideoModalUrl(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-neutral-900 border border-neutral-700 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-2.5 border-b border-neutral-800 flex items-center justify-between text-white">
              <span className="text-xs font-bold inline-flex items-center gap-1.5">
                <Video size={14} className="text-purple-400" />
                Video ghi hình phiên tự động test ({session.issueKey} · {session.environment})
              </span>
              <button
                type="button"
                onClick={() => setVideoModalUrl(null)}
                className="p-1 rounded-lg hover:bg-neutral-800"
              >
                <X size={16} />
              </button>
            </div>
            <video src={videoModalUrl} controls autoPlay className="w-full max-h-[75vh] bg-black" />
          </div>
        </div>
      )}
    </div>
  )
}
