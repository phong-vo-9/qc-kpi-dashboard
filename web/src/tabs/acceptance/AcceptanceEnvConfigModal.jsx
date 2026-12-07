import { useEffect, useState } from 'react'
import {
  X,
  Globe,
  KeyRound,
  Save,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Loader2,
  ShieldAlert,
  User,
  Lock,
  Eye,
  EyeOff,
  Zap,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react'
import { api } from '../../lib/api.js'
import { ACCEPTANCE_ENVIRONMENTS, formatDateTimeVN } from './acceptance-utils.js'

export function AcceptanceEnvConfigModal({
  open,
  onClose,
  initialEnv = 'UAT',
  environments = [],
  onUpdated,
}) {
  const [selectedEnv, setSelectedEnv] = useState(initialEnv)
  const [form, setForm] = useState({
    baseUrl: '',
    apiBaseUrl: '',
    secondaryUrl: '',
    loginUrl: '',
    username: '',
    password: '',
    totpSecret: '',
    apiAuthHeader: '',
    apiExtraHeaders: '',
    notes: '',
    safeReadOnly: false,
  })
  const [showPass, setShowPass] = useState(false)
  const [showTotp, setShowTotp] = useState(false)
  const [totpPreview, setTotpPreview] = useState(null)
  const [totpBusy, setTotpBusy] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [loginBusy, setLoginBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (open) {
      setSelectedEnv(initialEnv || 'UAT')
      setStatusMsg('')
      setErrorMsg('')
      setShowPass(false)
      setShowTotp(false)
      setTotpPreview(null)
    }
  }, [open, initialEnv])

  const currentProfile = environments.find((e) => e.id === selectedEnv) || {
    id: selectedEnv,
    baseUrl: '',
    secondaryUrl: '',
    loginUrl: '',
    username: '',
    password: '',
    hasPassword: false,
    totpSecret: '',
    hasTotpSecret: false,
    notes: '',
    safeReadOnly: selectedEnv === 'Production',
    hasSession: false,
    cookieCount: 0,
    localStorageCount: 0,
    sessionStorageCount: 0,
    loginInProgress: false,
  }

  useEffect(() => {
    if (!open) return
    setForm({
      baseUrl: currentProfile.baseUrl || '',
      apiBaseUrl: currentProfile.apiBaseUrl || '',
      secondaryUrl: currentProfile.secondaryUrl || '',
      loginUrl: currentProfile.loginUrl || '',
      username: currentProfile.username || '',
      password: currentProfile.password || '',
      totpSecret: currentProfile.totpSecret || '',
      apiAuthHeader: currentProfile.apiAuthHeader || '',
      apiExtraHeaders: currentProfile.apiExtraHeaders || '',
      notes: currentProfile.notes || '',
      safeReadOnly: Boolean(currentProfile.safeReadOnly),
    })
    setStatusMsg('')
    setErrorMsg('')
    setShowPass(false)
    setShowTotp(false)
    setTotpPreview(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedEnv, currentProfile.baseUrl, currentProfile.username, currentProfile.hasPassword, currentProfile.hasTotpSecret, currentProfile.safeReadOnly])

  // Live 1-second countdown for TOTP preview badge
  useEffect(() => {
    if (!totpPreview) return
    const timer = setInterval(() => {
      setTotpPreview((prev) => {
        if (!prev) return null
        if (prev.remainingSeconds <= 1) {
          return null
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [Boolean(totpPreview)])

  const handleTestTotp = async () => {
    setTotpBusy(true)
    setErrorMsg('')
    try {
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/totp-preview`, {
        method: 'POST',
        body: JSON.stringify({ totpSecret: form.totpSecret }),
      })
      if (res.error) throw new Error(res.error)
      setTotpPreview(res)
    } catch (err) {
      setTotpPreview(null)
      setErrorMsg(err.message)
    } finally {
      setTotpBusy(false)
    }
  }

  if (!open) return null

  const persistProfileSilently = async () => {
    const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}`, {
      method: 'PUT',
      body: JSON.stringify(form),
    })
    if (res.error) throw new Error(res.error)
    if (res.environments) onUpdated?.(res.environments)
    return res
  }

  const handleSaveProfile = async (e) => {
    e?.preventDefault()
    setIsSaving(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      await persistProfileSilently()
      setStatusMsg(`Đã lưu cấu hình & tài khoản môi trường ${selectedEnv}!`)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleAutoLogin = async () => {
    setLoginBusy(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      await persistProfileSilently()
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/login/auto`, {
        method: 'POST',
        body: JSON.stringify({ headless: false }),
      })
      if (res.environments) onUpdated?.(res.environments)
      if (res.error) throw new Error(res.error)
      const st = res.stats || {}
      setStatusMsg(
        `Đăng nhập tự động thành công trên ${selectedEnv}! Đã lưu Session (${st.cookieCount || 0} cookies, ${st.localStorageCount || 0} localStorage, ${st.sessionStorageCount || 0} sessionStorage).`
      )
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoginBusy(false)
    }
  }

  const handleStartManualLogin = async () => {
    setLoginBusy(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      await persistProfileSilently()
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/login/start`, {
        method: 'POST',
        body: JSON.stringify({ url: form.loginUrl || form.baseUrl }),
      })
      if (res.error) throw new Error(res.error)
      onUpdated?.(res.environments)
      setStatusMsg(
        `Đã mở ${res.browserName}. Hãy đăng nhập HOÀN TẤT vào bên trong hệ thống trên cửa sổ Chrome đó, sau đó quay lại đây bấm "Đã đăng nhập xong — Lưu Session".`
      )
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoginBusy(false)
    }
  }

  const handleSaveManualSession = async () => {
    setLoginBusy(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/login/save`, {
        method: 'POST',
      })
      if (res.environments) onUpdated?.(res.environments)
      if (res.error) throw new Error(res.error)
      const st = res.stats || {}
      setStatusMsg(
        `Đã xác thực và lưu Session cho ${selectedEnv} (${st.cookieCount || 0} cookies, ${st.localStorageCount || 0} localStorage, ${st.sessionStorageCount || 0} sessionStorage)!`
      )
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoginBusy(false)
    }
  }

  const handleCancelLogin = async () => {
    setLoginBusy(true)
    try {
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/login/cancel`, {
        method: 'POST',
      })
      if (res.environments) onUpdated?.(res.environments)
    } finally {
      setLoginBusy(false)
    }
  }

  const handleClearSession = async () => {
    if (!confirm(`Xóa Session đăng nhập đã lưu của môi trường ${selectedEnv}?`)) return
    setLoginBusy(true)
    setErrorMsg('')
    try {
      const res = await api(`/api/acceptance/environments/${encodeURIComponent(selectedEnv)}/session`, {
        method: 'DELETE',
      })
      if (res.error) throw new Error(res.error)
      onUpdated?.(res.environments)
      setStatusMsg(`Đã xóa Session của ${selectedEnv}.`)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setLoginBusy(false)
    }
  }

  const hasAccountFilled = Boolean(form.username.trim() && form.password.trim())

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe size={18} className="text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                Cấu hình Môi trường, Tài khoản & Session Đăng nhập
              </h3>
              <p className="text-[11px] text-gray-500">
                Nhập Acc/Pass để tự động đăng nhập khi chạy test, hoặc mở Chrome đăng nhập tay (SSO/OTP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-neutral-800"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Env tabs */}
          <div className="grid grid-cols-3 gap-2">
            {ACCEPTANCE_ENVIRONMENTS.map((env) => {
              const prof = environments.find((e) => e.id === env.id)
              const active = selectedEnv === env.id
              const ready = Boolean(prof?.hasSession || (prof?.username && prof?.hasPassword))
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setSelectedEnv(env.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? env.activeClass
                      : 'bg-gray-50 dark:bg-neutral-950 border-gray-200 dark:border-neutral-800 hover:bg-gray-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{env.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        active
                          ? 'bg-white/20 text-white'
                          : prof?.hasSession
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : ready
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                              : 'bg-gray-200 text-gray-600 dark:bg-neutral-800 dark:text-gray-400'
                      }`}
                    >
                      {prof?.hasSession ? 'Có Session' : ready ? 'Có Acc/Pass' : 'Chưa login'}
                    </span>
                  </div>
                  <div className={`text-[10px] truncate mt-1 ${active ? 'text-white/85' : 'text-gray-500'}`}>
                    {prof?.baseUrl || 'Chưa đặt URL'}
                  </div>
                </button>
              )
            })}
          </div>

          {statusMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Profile URL + Account Credentials Form */}
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Base URL chính (VD: https://canary-guihang.vexere.com) *
              </label>
              <input
                type="text"
                value={form.baseUrl}
                onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
                placeholder={`https://${selectedEnv.toLowerCase()}-guihang.vexere.com`}
                className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
              />
            </div>

            {/* Account & Password box */}
            <div className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/60 space-y-2.5">
              <div className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <Lock size={13} />
                Tài khoản đăng nhập tự động ({selectedEnv}) — lưu cục bộ trên máy bạn
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                    <User size={11} />
                    Tài khoản (Email / Username / SĐT)
                  </label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder="VD: qc.test@vexere.com"
                    autoComplete="off"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                    <Lock size={11} />
                    Mật khẩu {currentProfile.hasPassword && <span className="text-emerald-600">(đã lưu)</span>}
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder={currentProfile.hasPassword ? 'Giữ nguyên hoặc nhập mới...' : 'Nhập mật khẩu...'}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 pr-9 text-xs rounded-xl border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Google Authenticator TOTP Secret Key */}
              <div className="pt-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 inline-flex items-center gap-1">
                    <ShieldCheck size={12} className="text-emerald-600" />
                    Google Authenticator (TOTP Secret Key) {currentProfile.hasTotpSecret && <span className="text-emerald-600">(đã lưu)</span>}
                  </label>
                  <button
                    type="button"
                    onClick={handleTestTotp}
                    disabled={totpBusy || (!form.totpSecret.trim() && !currentProfile.hasTotpSecret)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-40"
                  >
                    <RefreshCw size={11} className={totpBusy ? 'animate-spin' : ''} />
                    Kiểm tra mã 6 số ngay
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showTotp ? 'text' : 'password'}
                    value={form.totpSecret}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, totpSecret: e.target.value }))
                      setTotpPreview(null)
                    }}
                    placeholder="Dán Base32 Setup Key (VD: JBSWY3DPEHPK3PXP) hoặc link otpauth:// / otpauth-migration://..."
                    autoComplete="off"
                    className="w-full px-3 py-2 pr-9 text-xs font-mono rounded-xl border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTotp((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showTotp ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>

                {totpPreview && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-700 dark:text-emerald-300 font-medium">Mã OTP hiện tại:</span>
                      <span className="font-mono text-base font-extrabold tracking-widest text-emerald-700 dark:text-emerald-200">
                        {totpPreview.code.slice(0, 3)} {totpPreview.code.slice(3)}
                      </span>
                      {totpPreview.label && (
                        <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400">({totpPreview.label})</span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Còn {totpPreview.remainingSeconds}s · Đối chiếu với app trên điện thoại
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80">
                Hỗ trợ tự động điền Acc/Pass + mã <strong>Google Authenticator 6 số</strong> (xử lý offline 100% trên máy bạn) và lưu <strong>Chrome Persistent Profile</strong> riêng cho từng môi trường.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  API Base URL cho BE Runner (tùy chọn)
                </label>
                <input
                  type="text"
                  value={form.apiBaseUrl}
                  onChange={(e) => setForm((f) => ({ ...f, apiBaseUrl: e.target.value }))}
                  placeholder={`https://${selectedEnv.toLowerCase()}-api.vexere.com`}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Custom Authorization Header / Token {currentProfile.hasApiAuthHeader && <span className="text-emerald-600">(đã lưu)</span>}
                </label>
                <input
                  type="password"
                  value={form.apiAuthHeader}
                  onChange={(e) => setForm((f) => ({ ...f, apiAuthHeader: e.target.value }))}
                  placeholder="Để trống sẽ tự lấy Token/Cookie từ Session"
                  autoComplete="off"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  URL phụ (VD: Web BMS — tùy chọn)
                </label>
                <input
                  type="text"
                  value={form.secondaryUrl}
                  onChange={(e) => setForm((f) => ({ ...f, secondaryUrl: e.target.value }))}
                  placeholder="https://bms-..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Login URL (nếu khác Base URL)
                </label>
                <input
                  type="text"
                  value={form.loginUrl}
                  onChange={(e) => setForm((f) => ({ ...f, loginUrl: e.target.value }))}
                  placeholder="Để trống sẽ dùng Base URL"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={form.safeReadOnly}
                onChange={(e) => setForm((f) => ({ ...f, safeReadOnly: e.target.checked }))}
                className="mt-0.5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1">
                  <ShieldAlert size={13} />
                  Bật Safe Mode mặc định (Chặn click nút Xóa / Hủy đơn / Thanh toán)
                </div>
                <div className="text-[11px] text-amber-800/90 dark:text-amber-300/80 mt-0.5">
                  Khuyến nghị luôn bật cho <strong>Production</strong>. Với <strong>UAT / Canary</strong> có thể tắt nếu cần test tạo/sửa/hủy đơn.
                </div>
              </div>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
              >
                {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Lưu cấu hình {selectedEnv}
              </button>
            </div>
          </form>

          {/* Session Vault */}
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound size={16} className="text-indigo-500" />
                <div>
                  <div className="text-xs font-bold text-gray-800 dark:text-gray-200">
                    Trạng thái Session ({selectedEnv})
                  </div>
                  <div className="text-[11px] text-gray-500">
                    {currentProfile.hasSession
                      ? `Hợp lệ: ${currentProfile.cookieCount || 0} cookies · ${currentProfile.localStorageCount || 0} localStorage · ${currentProfile.sessionStorageCount || 0} sessionStorage (${formatDateTimeVN(currentProfile.sessionUpdatedAt)})`
                      : 'Chưa có dữ liệu phiên đăng nhập hợp lệ (0 cookies / 0 storage).'}
                  </div>
                </div>
              </div>

              {currentProfile.hasSession && !currentProfile.loginInProgress && (
                <button
                  type="button"
                  onClick={handleClearSession}
                  disabled={loginBusy}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                >
                  <Trash2 size={12} />
                  Xóa session
                </button>
              )}
            </div>

            {currentProfile.loginInProgress ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveManualSession}
                  disabled={loginBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                >
                  {loginBusy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  Đã đăng nhập xong — Lưu Session
                </button>
                <button
                  type="button"
                  onClick={handleCancelLogin}
                  disabled={loginBusy}
                  className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-300 dark:border-neutral-700 hover:bg-gray-100 dark:hover:bg-neutral-800"
                >
                  Hủy & đóng trình duyệt
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoLogin}
                  disabled={loginBusy || !hasAccountFilled || !(form.loginUrl || form.baseUrl).trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45"
                  title={!hasAccountFilled ? 'Nhập Tài khoản & Mật khẩu ở trên để dùng đăng nhập tự động' : ''}
                >
                  {loginBusy ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                  Đăng nhập tự động & Lưu Session
                </button>
                <button
                  type="button"
                  onClick={handleStartManualLogin}
                  disabled={loginBusy || !(form.loginUrl || form.baseUrl).trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-neutral-900 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-45"
                >
                  <ExternalLink size={13} />
                  Hoặc mở Chrome đăng nhập tay (SSO/OTP)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
