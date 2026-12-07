import { useState } from 'react'
import {
  Bug,
  ShieldCheck,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  Loader2,
  Upload,
  X,
  ArrowRight,
  MessageSquarePlus,
} from 'lucide-react'
import {
  ACCEPTANCE_ENVIRONMENTS,
  formatDateTimeVN,
  readFileAsDataUrl,
  extractImagesFromClipboardEvent,
} from './acceptance-utils.js'

const DEFAULT_PRIORITIES = ['Critical', 'High', 'Medium', 'Low']
const DEFAULT_SEVERITIES = ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None']

export function AcceptanceBugApprovalPanel({
  session,
  onGenerateBugDrafts,
  onAddManualBug,
  onUpdateBugDraft,
  onDeleteBugDraft,
  onApproveLogBugs,
  onGoToCommentGate,
  isGenerating = false,
  isApproving = false,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [lightboxImg, setLightboxImg] = useState(null)

  const bugDrafts = session?.bugDrafts || []
  const draftBugs = bugDrafts.filter((b) => b.status !== 'logged')
  const loggedBugs = bugDrafts.filter((b) => b.status === 'logged')
  const selectedDrafts = draftBugs.filter((b) => b.selected)

  const createMeta = session?.jiraSnapshot?.createMeta || {}
  const priorities = createMeta.priorities?.length ? createMeta.priorities : DEFAULT_PRIORITIES
  const severities = createMeta.severities?.length ? createMeta.severities : DEFAULT_SEVERITIES
  const failCount = (session?.checklist || []).filter((i) => i.selected !== false && i.status === 'fail').length

  const handleUploadAttachments = async (bug, fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'))
    if (files.length === 0) return
    const loaded = await Promise.all(files.map(readFileAsDataUrl))
    onUpdateBugDraft(bug.id, {
      attachments: [...(bug.attachments || []), ...loaded],
    })
  }

  const handlePasteAttachments = async (bug, e) => {
    const imgs = await extractImagesFromClipboardEvent(e)
    if (imgs.length === 0) return
    e.preventDefault()
    onUpdateBugDraft(bug.id, {
      attachments: [...(bug.attachments || []), ...imgs],
    })
  }

  const removeAttachment = (bug, idxToRemove) => {
    onUpdateBugDraft(bug.id, {
      attachments: (bug.attachments || []).filter((_, i) => i !== idxToRemove),
    })
  }

  const handleConfirmApprove = async () => {
    setConfirmOpen(false)
    await onApproveLogBugs(selectedDrafts.map((b) => b.id))
  }

  return (
    <div className="space-y-4">
      {/* Gate #1 Safety Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Cổng duyệt #1 — Review & Log Bug Sub-task lên Jira ({session.issueKey})
            </h3>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Tất cả các Bug dưới đây chỉ đang là <strong>bản nháp cục bộ</strong>. Bạn cần kiểm tra, chỉnh sửa nội dung, tick chọn và bấm <strong>Duyệt & Log Bug Sub-task</strong> thì hệ thống mới tạo Sub-task thật lên Jira.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {failCount > 0 && (
            <button
              type="button"
              onClick={onGenerateBugDrafts}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-950 disabled:opacity-50"
            >
              {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              AI soạn lại từ {failCount} mục Fail
            </button>
          )}
          <button
            type="button"
            onClick={onAddManualBug}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800"
          >
            <Plus size={14} />
            Thêm Bug thủ công
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={selectedDrafts.length === 0 || isApproving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-xs"
          >
            {isApproving ? <Loader2 size={14} className="animate-spin" /> : <Bug size={14} />}
            {isApproving
              ? 'Đang tạo Sub-task trên Jira...'
              : `Duyệt & Log ${selectedDrafts.length} Bug Sub-task`}
          </button>
        </div>
      </div>

      {/* Logged Bugs (already created on Jira) */}
      {loggedBugs.length > 0 && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={16} />
              Đã log thành công lên Jira ({loggedBugs.length} Bug Sub-task)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onGoToCommentGate('bug_notification')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/50"
              >
                <MessageSquarePlus size={13} />
                Duyệt Comment báo Bug vào Task
              </button>
              <button
                type="button"
                onClick={() => onGoToCommentGate('acceptance_result')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700"
              >
                Sang Cổng duyệt #2 (Comment kết quả)
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {loggedBugs.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-200/80 dark:border-emerald-900 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <a
                    href={b.jiraBugUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    {b.jiraBugKey}
                    <ExternalLink size={12} />
                  </a>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-neutral-800 font-medium">{b.priority}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-medium">{b.environment}</span>
                  <span className="text-gray-800 dark:text-gray-200 font-medium truncate">{b.summary}</span>
                </div>
                <span className="text-[11px] text-gray-400 shrink-0">
                  Đã tạo lúc {formatDateTimeVN(b.loggedAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Draft Bugs */}
      {draftBugs.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-8 text-center space-y-2">
          <Bug size={28} className="mx-auto text-gray-300 dark:text-neutral-700" />
          <div className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            {loggedBugs.length > 0
              ? 'Tất cả Bug Draft đã được log lên Jira!'
              : 'Chưa có Bug Draft nào'}
          </div>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            {failCount > 0
              ? `Bạn có ${failCount} hạng mục FAIL ở Checklist. Bấm "AI soạn lại từ ${failCount} mục Fail" để tự động tạo bản nháp Bug Sub-task.`
              : 'Đánh dấu các mục FAIL ở bước Checklist hoặc bấm "Thêm Bug thủ công" để soạn Bug Sub-task.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {draftBugs.map((bug, idx) => (
            <div
              key={bug.id}
              onPaste={(e) => handlePasteAttachments(bug, e)}
              className={`bg-white dark:bg-neutral-900 border rounded-2xl p-4 shadow-xs space-y-3 transition-all ${
                bug.selected
                  ? 'border-rose-200 dark:border-rose-900/70'
                  : 'border-gray-200 dark:border-neutral-800 opacity-65'
              }`}
            >
              {/* Bug header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-neutral-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(bug.selected)}
                    onChange={(e) => onUpdateBugDraft(bug.id, { selected: e.target.checked })}
                    className="rounded border-gray-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    Bug Sub-task Draft #{idx + 1}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300">
                    Parent: {session.issueKey}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => onDeleteBugDraft(bug.id)}
                  className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-rose-600"
                >
                  <Trash2 size={13} />
                  Bỏ draft này
                </button>
              </div>

              {bug.errorMsg && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>Lỗi lần tạo trước: {bug.errorMsg}</span>
                </div>
              )}

              {/* Summary */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-500">Tiêu đề Bug Sub-task (Summary)</label>
                <input
                  type="text"
                  value={bug.summary || ''}
                  onChange={(e) => onUpdateBugDraft(bug.id, { summary: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                />
              </div>

              {/* Fields row */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-500">Môi trường</label>
                  <select
                    value={bug.environment || session.environment || 'UAT'}
                    onChange={(e) => onUpdateBugDraft(bug.id, { environment: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                  >
                    {ACCEPTANCE_ENVIRONMENTS.map((e) => (
                      <option key={e.id} value={e.id}>{e.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-500">Priority</label>
                  <select
                    value={bug.priority || 'Medium'}
                    onChange={(e) => onUpdateBugDraft(bug.id, { priority: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                  >
                    {priorities.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-500">Severity</label>
                  <select
                    value={bug.severity || 'Minor'}
                    onChange={(e) => onUpdateBugDraft(bug.id, { severity: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                  >
                    {severities.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-500">Assignee (Jira username)</label>
                  <input
                    type="text"
                    value={bug.assigneeName || ''}
                    onChange={(e) => onUpdateBugDraft(bug.id, { assigneeName: e.target.value })}
                    placeholder={bug.assigneeDisplay || 'email@vexere.com'}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-500">Labels (cách dấu phẩy)</label>
                  <input
                    type="text"
                    value={(bug.labels || []).join(', ')}
                    onChange={(e) =>
                      onUpdateBugDraft(bug.id, {
                        labels: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950"
                  />
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-500">
                  Mô tả Bug (Jira Wiki Markup) — hỗ trợ Ctrl+V dán thêm ảnh đính kèm
                </label>
                <textarea
                  rows={8}
                  value={bug.description || ''}
                  onChange={(e) => onUpdateBugDraft(bug.id, { description: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 leading-relaxed"
                />
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-gray-500">
                    Ảnh đính kèm lên Bug Sub-task ({bug.attachments?.length || 0})
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-100 dark:bg-neutral-800 hover:bg-gray-200 dark:hover:bg-neutral-700 cursor-pointer">
                    <Upload size={12} />
                    Thêm ảnh (hoặc Ctrl+V)
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleUploadAttachments(bug, e.target.files)
                        e.target.value = ''
                      }}
                    />
                  </label>
                </div>

                {bug.attachments?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {bug.attachments.map((att, attIdx) => (
                      <div
                        key={att.id || attIdx}
                        className="relative group w-28 h-18 rounded-lg overflow-hidden border border-gray-200 dark:border-neutral-700 bg-black/5"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.filename}
                          onClick={() => setLightboxImg(att)}
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => removeAttachment(bug, attIdx)}
                          className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirmation Modal before hitting Jira POST /issue */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-2.5">
              <Bug size={20} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  Xác nhận duyệt tạo {selectedDrafts.length} Bug Sub-task lên Jira?
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  Các Sub-task sau sẽ được tạo thật dưới card gốc <strong>{session.issueKey}</strong> kèm toàn bộ ảnh đính kèm:
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 max-h-56 overflow-y-auto text-xs bg-gray-50 dark:bg-neutral-950 p-3 rounded-xl border border-gray-200 dark:border-neutral-800">
              {selectedDrafts.map((b, i) => (
                <li key={b.id} className="flex items-start gap-2">
                  <span className="font-bold text-rose-600">{i + 1}.</span>
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-800 dark:text-gray-200">{b.summary}</div>
                    <div className="text-[11px] text-gray-500">
                      Env: {b.environment} · {b.priority}/{b.severity} · {b.attachments?.length || 0} ảnh
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800"
              >
                Quay lại sửa
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700"
              >
                Xác nhận tạo lên Jira
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
        >
          <div className="relative max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-gray-900 flex items-center justify-center shadow-lg"
            >
              <X size={16} />
            </button>
            <img src={lightboxImg.dataUrl} alt={lightboxImg.filename} className="max-w-full max-h-[85vh] rounded-xl" />
          </div>
        </div>
      )}
    </div>
  )
}
