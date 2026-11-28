import { useEffect, useState } from 'react'
import { X, Settings, CheckCircle2, AlertCircle, Loader2, ExternalLink, KeyRound } from 'lucide-react'
import { api } from '../../lib/api.js'

export default function GmsConfigModal({ isOpen, onClose, onSaved }) {
  const [gitlabUrl, setGitlabUrl] = useState('https://gitlab.vexere.net')
  const [projectId, setProjectId] = useState('476')
  const [repoPath, setRepoPath] = useState('anhduy.nguyen/vxr-playwright')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [maskedToken, setMaskedToken] = useState('')
  const [hasToken, setHasToken] = useState(false)

  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [statusMsg, setStatusMsg] = useState(null) // { ok: boolean, text: string }

  useEffect(() => {
    if (!isOpen) return
    setStatusMsg(null)
    setToken('')
    api('/api/gms-automation/config')
      .then((cfg) => {
        if (cfg) {
          setGitlabUrl(cfg.gitlabUrl || 'https://gitlab.vexere.net')
          setProjectId(cfg.projectId || '476')
          setRepoPath(cfg.repoPath || 'anhduy.nguyen/vxr-playwright')
          setBranch(cfg.branch || 'main')
          setHasToken(Boolean(cfg.hasToken))
          setMaskedToken(cfg.maskedToken || '')
        }
      })
      .catch(() => {})
  }, [isOpen])

  if (!isOpen) return null

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setStatusMsg(null)
    try {
      const payload = {
        gitlabUrl,
        projectId,
        repoPath,
        branch,
      }
      if (token.trim()) {
        payload.token = token.trim()
      }
      const res = await api('/api/gms-automation/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res?.config) {
        setHasToken(Boolean(res.config.hasToken))
        setMaskedToken(res.config.maskedToken || '')
        setToken('')
      }

      if (res?.connection) {
        if (res.connection.ok) {
          setStatusMsg({
            ok: true,
            text: `Đã lưu & kết nối thành công tới repo ${res.connection.projectName} (nhánh ${res.connection.defaultBranch})!`,
          })
        } else {
          setStatusMsg({
            ok: false,
            text: `Đã lưu cấu hình nhưng kiểm tra kết nối báo lỗi: ${res.connection.error}`,
          })
        }
      } else {
        setStatusMsg({ ok: true, text: 'Đã lưu cấu hình GitLab CI!' })
      }
      onSaved?.()
    } catch (err) {
      setStatusMsg({ ok: false, text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setStatusMsg(null)
    try {
      if (token.trim()) {
        await api('/api/gms-automation/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gitlabUrl, projectId, repoPath, branch, token: token.trim() }),
        })
        setToken('')
      }
      const res = await api('/api/gms-automation/test-connection', { method: 'POST' })
      if (res?.ok) {
        setStatusMsg({
          ok: true,
          text: `Kết nối GitLab OK: ${res.projectName} (Branch: ${res.defaultBranch})`,
        })
        setHasToken(true)
      } else {
        setStatusMsg({ ok: false, text: res?.error || 'Không kết nối được tới GitLab' })
      }
    } catch (err) {
      setStatusMsg({ ok: false, text: err.message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-800">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Settings size={17} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                Cấu hình GitLab CI/CD (vxr-playwright)
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Kết nối API để thêm Cycle / Test Case vào hàng chờ chạy tự động
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                GitLab Server URL
              </label>
              <input
                type="text"
                value={gitlabUrl}
                onChange={(e) => setGitlabUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 text-xs text-gray-800 dark:text-gray-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Project ID
              </label>
              <input
                type="text"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 text-xs text-gray-800 dark:text-gray-100 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Đường dẫn Repository
              </label>
              <input
                type="text"
                value={repoPath}
                onChange={(e) => setRepoPath(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 text-xs text-gray-800 dark:text-gray-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nhánh CI (Ref)
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 text-xs text-gray-800 dark:text-gray-100 font-mono"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <KeyRound size={13} className="text-emerald-600" />
                <span>GitLab Personal Access Token (quyền api)</span>
              </label>
              {hasToken && (
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Đang lưu: {maskedToken}
                </span>
              )}
            </div>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={
                hasToken
                  ? 'Nhập token mới nếu muốn thay đổi (để trống nếu giữ nguyên)'
                  : 'Dán GitLab Personal Access Token (glpat-...)'
              }
              className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-gray-800 dark:text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
              <span>Token dùng để gọi POST /projects/476/pipeline và kích hoạt job.</span>
              <a
                href={`${gitlabUrl}/-/user_settings/personal_access_tokens`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
              >
                <span>Lấy Token trên GitLab</span>
                <ExternalLink size={11} />
              </a>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                statusMsg.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300'
              }`}
            >
              {statusMsg.ok ? (
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-neutral-800">
            <button
              type="button"
              disabled={testing || saving}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-all disabled:opacity-50 cursor-pointer"
            >
              {testing && <Loader2 size={13} className="animate-spin" />}
              <span>Kiểm tra kết nối</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-all cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                <span>Lưu cấu hình</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

