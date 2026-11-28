import { useEffect, useState } from 'react'
import { X, Film, Download, ExternalLink, Loader2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { formatFileSize } from './gms-utils.js'

export default function GmsVideoModal({ isOpen, onClose, cycle, testCase }) {
  const [attachments, setAttachments] = useState([])
  const [selectedAtt, setSelectedAtt] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen || !testCase?.executionId) return
    setLoading(true)
    setError('')
    api(`/api/gms-automation/attachments/${encodeURIComponent(testCase.executionId)}`)
      .then((res) => {
        const list = Array.isArray(res?.attachments) ? res.attachments : []
        setAttachments(list)
        if (list.length > 0) {
          // Prefer matching videoFilename from latest comment if available
          const match = testCase.videoFilename
            ? list.find((a) => a.filename === testCase.videoFilename)
            : null
          setSelectedAtt(match || list[0])
        } else {
          setSelectedAtt(null)
        }
      })
      .catch((err) => {
        setError(err.message || 'Không tải được danh sách video từ Jira')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [isOpen, testCase])

  if (!isOpen || !testCase) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 dark:border-neutral-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Film size={16} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                {testCase.key} — {cycle?.name}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                {testCase.title}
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

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-gray-500">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
              <span className="text-xs">Đang tải danh sách video bằng chứng từ Jira...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          ) : !selectedAtt ? (
            <div className="py-14 text-center text-sm text-gray-500 dark:text-gray-400">
              Chưa tìm thấy file video đính kèm cho lượt thực thi này trên Jira.
            </div>
          ) : (
            <>
              <div className="rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center border border-gray-200 dark:border-neutral-800">
                <video
                  key={selectedAtt.streamUrl}
                  src={selectedAtt.streamUrl}
                  controls
                  autoPlay
                  className="w-full h-full max-h-[60vh]"
                />
              </div>

              {/* Attachment selector + download link */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Bản ghi trên Jira ({attachments.length}):
                  </span>
                  {attachments.map((att, i) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setSelectedAtt(att)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                        selectedAtt?.id === att.id
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-700'
                      }`}
                    >
                      #{i + 1} · {att.filename.replace(/^SSD-T\d+-/, '').slice(0, 22)}
                      {att.filesize ? ` (${formatFileSize(att.filesize)})` : ''}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={selectedAtt.streamUrl}
                    download={selectedAtt.filename}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <Download size={13} />
                    <span>Tải về (.webm)</span>
                  </a>
                  {selectedAtt.jiraUrl && (
                    <a
                      href={selectedAtt.jiraUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors"
                    >
                      <ExternalLink size={13} />
                      <span>Mở link gốc Jira</span>
                    </a>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

