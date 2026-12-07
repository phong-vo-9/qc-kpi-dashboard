import { useEffect, useMemo, useState } from 'react'
import {
  Send,
  ShieldCheck,
  RotateCw,
  Copy,
  Check,
  Image as ImageIcon,
  Upload,
  X,
  Eye,
  CheckCircle2,
  Loader2,
  History,
  ExternalLink,
} from 'lucide-react'
import {
  formatDateTimeVN,
  renderAcceptanceReportPng,
  readFileAsDataUrl,
  extractImagesFromClipboardEvent,
} from './acceptance-utils.js'

export function AcceptanceCommentApprovalPanel({
  session,
  commentType = 'acceptance_result',
  onCommentTypeChange,
  draftBody,
  onDraftBodyChange,
  onRegenerateComment,
  onApprovePostComment,
  isPosting = false,
}) {
  const [includeReportPng, setIncludeReportPng] = useState(true)
  const [selectedEvidenceIds, setSelectedEvidenceIds] = useState(() => new Set())
  const [extraImages, setExtraImages] = useState([])
  const [copied, setCopied] = useState(false)
  const [previewImg, setPreviewImg] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Collect all evidence screenshots from checklist items so QC can pick which to attach
  const checklistImages = useMemo(() => {
    const out = []
    for (const item of session?.checklist || []) {
      for (const img of item.evidenceImages || []) {
        out.push({
          ...img,
          caption: img.caption || `${item.code}: ${item.title}`,
          itemCode: item.code,
          itemStatus: item.status,
        })
      }
    }
    return out
  }, [session?.checklist])

  useEffect(() => {
    setExtraImages([])
    setSelectedEvidenceIds(new Set())
  }, [session?.id])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftBody || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handlePreviewReportPng = () => {
    const png = renderAcceptanceReportPng(session)
    if (png) setPreviewImg(png)
  }

  const handleUploadExtra = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'))
    if (files.length === 0) return
    const loaded = await Promise.all(files.map(readFileAsDataUrl))
    setExtraImages((prev) => [...prev, ...loaded])
  }

  const handlePaste = async (e) => {
    const imgs = await extractImagesFromClipboardEvent(e)
    if (imgs.length === 0) return
    e.preventDefault()
    setExtraImages((prev) => [...prev, ...imgs])
  }

  const toggleEvidenceId = (id) => {
    setSelectedEvidenceIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const buildAttachmentsPayload = () => {
    const atts = []
    if (includeReportPng && commentType === 'acceptance_result') {
      const png = renderAcceptanceReportPng(session)
      if (png) atts.push(png)
    }
    checklistImages.forEach((img) => {
      if (selectedEvidenceIds.has(img.id)) {
        atts.push({
          filename: img.filename,
          mimeType: img.mimeType,
          dataUrl: img.dataUrl,
          caption: img.caption,
        })
      }
    })
    extraImages.forEach((img) => {
      atts.push({
        filename: img.filename,
        mimeType: img.mimeType,
        dataUrl: img.dataUrl,
        caption: img.caption || '',
      })
    })
    return atts
  }

  const handleConfirmPost = async () => {
    setConfirmOpen(false)
    const attachments = buildAttachmentsPayload()
    await onApprovePostComment({
      body: draftBody,
      attachments,
      commentType,
    })
    setExtraImages([])
  }

  const postedComments = (session?.comments || []).filter((c) => c.status === 'posted')
  const totalAttachmentsCount =
    (includeReportPng && commentType === 'acceptance_result' ? 1 : 0) +
    selectedEvidenceIds.size +
    extraImages.length

  return (
    <div className="space-y-4">
      {/* Gate #2 Approval Banner */}
      <div className="bg-blue-50 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={20} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-blue-900 dark:text-blue-200">
              Cổng duyệt #2 — Review & Đăng Comment lên Card {session.issueKey}
            </h3>
            <p className="text-xs text-blue-800 dark:text-blue-300">
              Kiểm tra và chỉnh sửa nội dung Jira Wiki Markup bên dưới. Comment chỉ được đăng lên Jira khi bạn bấm <strong>Duyệt & Đăng Comment</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRegenerateComment(commentType)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-blue-100/50"
          >
            <RotateCw size={13} />
            Làm mới mẫu Comment
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={!String(draftBody || '').trim() || isPosting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 shadow-xs"
          >
            {isPosting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {isPosting ? 'Đang đăng lên Jira...' : `Duyệt & Đăng Comment lên ${session.issueKey}`}
          </button>
        </div>
      </div>

      {/* Main Editor Card */}
      <div
        onPaste={handlePaste}
        className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 shadow-xs space-y-4"
      >
        {/* Comment mode switcher & Copy */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => onCommentTypeChange('acceptance_result')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                commentType === 'acceptance_result'
                  ? 'bg-white dark:bg-neutral-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              Comment Kết quả Nghiệm thu
            </button>
            <button
              type="button"
              onClick={() => onCommentTypeChange('bug_notification')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                commentType === 'bug_notification'
                  ? 'bg-white dark:bg-neutral-800 text-rose-600 dark:text-rose-400 shadow-2xs'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              Comment Thông báo Bug đã log
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
            {copied ? 'Đã copy Wiki Markup' : 'Copy nội dung'}
          </button>
        </div>

        {/* Editable Jira Wiki Markup textarea */}
        <textarea
          rows={14}
          value={draftBody || ''}
          onChange={(e) => onDraftBodyChange(e.target.value)}
          placeholder="Nội dung comment Jira Wiki Markup..."
          className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-gray-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        />

        {/* Attachments selection */}
        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200">
              <ImageIcon size={14} className="text-blue-500" />
              Ảnh đính kèm vào Comment ({totalAttachmentsCount} ảnh sẽ upload lên Jira)
            </div>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-700 cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-800">
              <Upload size={12} />
              Tải thêm ảnh (hoặc Ctrl+V)
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleUploadExtra(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
          </div>

          {commentType === 'acceptance_result' && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeReportPng}
                  onChange={(e) => setIncludeReportPng(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-gray-800 dark:text-gray-200">
                  Tự động vẽ & đính kèm Ảnh Báo cáo tổng hợp (PNG 1200px)
                </span>
              </label>
              <button
                type="button"
                onClick={handlePreviewReportPng}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Eye size={13} />
                Xem trước ảnh PNG
              </button>
            </div>
          )}

          {checklistImages.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-gray-500">Chọn ảnh evidence từ Checklist để đính kèm thêm:</div>
              <div className="flex flex-wrap gap-2">
                {checklistImages.map((img) => {
                  const picked = selectedEvidenceIds.has(img.id)
                  return (
                    <div
                      key={img.id}
                      onClick={() => toggleEvidenceId(img.id)}
                      className={`relative w-28 h-18 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                        picked ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-gray-200 dark:border-neutral-700 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={img.dataUrl} alt={img.filename} className="w-full h-full object-cover" />
                      <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] px-1 truncate">
                        {img.itemCode}
                      </div>
                      {picked && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center">
                          <Check size={10} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {extraImages.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-gray-500">Ảnh tải/dán thêm:</div>
              <div className="flex flex-wrap gap-2">
                {extraImages.map((img, i) => (
                  <div key={img.id || i} className="relative group w-24 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-neutral-700">
                    <img
                      src={img.dataUrl}
                      alt={img.filename}
                      onClick={() => setPreviewImg(img)}
                      className="w-full h-full object-cover cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setExtraImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Posted Comments History for this session */}
      {postedComments.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-200">
              <History size={14} className="text-emerald-500" />
              Lịch sử Comment đã đăng lên {session.issueKey} ({postedComments.length})
            </div>
            {session.jiraSnapshot?.jiraUrl && (
              <a
                href={session.jiraSnapshot.jiraUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Mở trên Jira
                <ExternalLink size={12} />
              </a>
            )}
          </div>

          <div className="space-y-2.5">
            {postedComments.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 size={13} />
                    {c.commentType === 'bug_notification' ? 'Comment báo Bug' : 'Comment Kết quả Nghiệm thu'}
                    {c.jiraCommentId && <span className="text-[11px] font-mono opacity-75">#{c.jiraCommentId}</span>}
                  </span>
                  <span className="text-[11px] text-gray-500">
                    {c.postedBy ? `${c.postedBy} · ` : ''}
                    {formatDateTimeVN(c.postedAt)}
                  </span>
                </div>
                <pre className="text-[11px] font-mono text-gray-700 dark:text-gray-300 whitespace-pre-wrap max-h-40 overflow-y-auto bg-white/80 dark:bg-neutral-900/80 p-2.5 rounded-lg border border-gray-200/70 dark:border-neutral-800">
                  {c.body}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirm Post Comment Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-2.5">
              <Send size={18} className="text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  Xác nhận đăng Comment lên Jira Task {session.issueKey}?
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  Hệ thống sẽ đăng nội dung comment bạn đã duyệt kèm <strong>{totalAttachmentsCount} ảnh đính kèm</strong> trực tiếp vào card <strong>{session.issueKey}</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800"
              >
                Quay lại sửa
              </button>
              <button
                type="button"
                onClick={handleConfirmPost}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700"
              >
                Xác nhận đăng Comment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Image Lightbox */}
      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
        >
          <div className="relative max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-gray-900 flex items-center justify-center shadow-lg"
            >
              <X size={16} />
            </button>
            <img src={previewImg.dataUrl} alt={previewImg.filename} className="max-w-full max-h-[85vh] rounded-xl shadow-2xl" />
          </div>
        </div>
      )}
    </div>
  )
}
