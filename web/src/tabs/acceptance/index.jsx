import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ClipboardCheck,
  History,
  ListChecks,
  Bug,
  MessageSquareText,
  AlertCircle,
  CheckCircle2,
  Settings,
  Globe,
  Monitor,
  Server,
  RotateCcw,
  RefreshCw,
  Send,
  Check,
  Loader2,
} from 'lucide-react'
import { api } from '../../lib/api.js'
import { AcceptanceCardInput } from './AcceptanceCardInput.jsx'
import { AcceptanceChecklistPanel } from './AcceptanceChecklistPanel.jsx'
import { AcceptanceBugApprovalPanel } from './AcceptanceBugApprovalPanel.jsx'
import { AcceptanceCommentApprovalPanel } from './AcceptanceCommentApprovalPanel.jsx'
import { AcceptanceHistoryModal } from './AcceptanceHistoryModal.jsx'
import { AcceptanceEnvConfigModal } from './AcceptanceEnvConfigModal.jsx'
import { AcceptanceLiveRunnerPanel } from './AcceptanceLiveRunnerPanel.jsx'
import { AcceptanceApiRunnerPanel } from './AcceptanceApiRunnerPanel.jsx'
import { ReleaseAiSettingsModal } from '../release/ReleaseAiSettingsModal.jsx'
import { computeChecklistStats } from './acceptance-utils.js'

const STEPS = [
  { id: 'checklist', label: '1. Checklist & Kiểm thử', icon: ListChecks },
  { id: 'bugs', label: '2. Cổng duyệt #1: Log Bug', icon: Bug },
  { id: 'comment', label: '3. Cổng duyệt #2: Comment Task', icon: MessageSquareText },
]

export default function TaskAcceptanceView({ tasks = [] }) {
  const [sessions, setSessions] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [environment, setEnvironment] = useState('UAT')
  const [envProfiles, setEnvProfiles] = useState([])
  const [runState, setRunState] = useState({ status: 'idle' })
  const [runnerPrefs, setRunnerPrefs] = useState({
    aiMode: 'fast',
    keepPageBetweenItems: false,
    testDataHint: '',
    startUrl: '',
  })
  const [isStartingRun, setIsStartingRun] = useState(false)
  const [runnerMode, setRunnerMode] = useState('ui') // 'ui' | 'api'
  const [isRunningApi, setIsRunningApi] = useState(false)
  const [lastApiRun, setLastApiRun] = useState(null)
  const [activeStep, setActiveStep] = useState('checklist')

  // Comment Gate #2 state
  const [commentType, setCommentType] = useState('acceptance_result')
  const [commentDraftBody, setCommentDraftBody] = useState('')

  // UI / Loading states
  const [isCreating, setIsCreating] = useState(false)
  const [isSendingToAntigravity, setIsSendingToAntigravity] = useState(false)
  const [isContinuingAntigravity, setIsContinuingAntigravity] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [approvalFeedback, setApprovalFeedback] = useState('')
  const [antigravityStatus, setAntigravityStatus] = useState(null)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [isGeneratingBugs, setIsGeneratingBugs] = useState(false)
  const [isApprovingBugs, setIsApprovingBugs] = useState(false)
  const [isPostingComment, setIsPostingComment] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [historyOpen, setHistoryOpen] = useState(false)
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false)
  const [envConfigOpen, setEnvConfigOpen] = useState(false)
  const [bannerError, setBannerError] = useState('')
  const [toast, setToast] = useState('')
  const [inputResetTick, setInputResetTick] = useState(0)

  const saveTimerRef = useRef(null)
  const bugSaveTimersRef = useRef(new Map())

  const showToast = useCallback((msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }, [])

  const loadSessionsList = useCallback(async (autoLoadLatest = false) => {
    try {
      const res = await api('/api/acceptance/sessions')
      const list = Array.isArray(res?.sessions) ? res.sessions : []
      setSessions(list)
      const wasCleared = (() => {
        try {
          return sessionStorage.getItem('acceptance_workspace_cleared') === '1'
        } catch {
          return false
        }
      })()
      if (autoLoadLatest && !wasCleared && list.length > 0 && !activeSession && list[0].status !== 'completed') {
        const detail = await api(`/api/acceptance/sessions/${list[0].id}`)
        if (detail?.session) {
          setActiveSession(detail.session)
          setEnvironment(detail.session.environment || 'UAT')
        }
      }
    } catch {}
  }, [activeSession])

  const handleClearWorkspace = () => {
    try {
      sessionStorage.setItem('acceptance_workspace_cleared', '1')
    } catch {}
    setActiveSession(null)
    setActiveStep('checklist')
    setCommentDraftBody('')
    setRunState({ status: 'idle' })
    setLastApiRun(null)
    setBannerError('')
    setInputResetTick((t) => t + 1)
    showToast('Đã dọn màn hình nghiệm thu (phiên cũ vẫn được lưu trong Lịch sử).')
  }

  const loadEnvProfiles = useCallback(async () => {
    try {
      const res = await api('/api/acceptance/environments')
      if (Array.isArray(res?.environments)) {
        setEnvProfiles(res.environments)
      }
    } catch {}
  }, [])

  const loadAntigravityStatus = useCallback(async () => {
    try {
      const res = await api('/api/acceptance/antigravity/status')
      if (res && typeof res === 'object') {
        setAntigravityStatus(res)
      }
    } catch {}
  }, [])

  useEffect(() => {
    loadSessionsList(true)
    loadEnvProfiles()
    loadAntigravityStatus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Subscribe to SSE live runner stream for the active session
  useEffect(() => {
    if (!activeSession?.id) {
      setRunState({ status: 'idle' })
      return
    }

    const es = new EventSource(`/api/acceptance/sessions/${encodeURIComponent(activeSession.id)}/stream`)

    es.addEventListener('state', (e) => {
      try {
        const data = JSON.parse(e.data)
        setRunState(data)
      } catch {}
    })

    es.addEventListener('log', (e) => {
      try {
        const entry = JSON.parse(e.data)
        setRunState((prev) => ({
          ...prev,
          logs: [...(prev.logs || []).slice(-100), entry],
        }))
      } catch {}
    })

    es.addEventListener('screenshot', (e) => {
      try {
        const data = JSON.parse(e.data)
        setRunState((prev) => ({
          ...prev,
          liveScreenshot: data.dataUrl,
        }))
      } catch {}
    })

    es.addEventListener('item_finished', (e) => {
      try {
        const data = JSON.parse(e.data)
        if (data.session) {
          setActiveSession(data.session)
          loadSessionsList(false)
        }
      } catch {}
    })

    es.addEventListener('run_finished', (e) => {
      try {
        const data = JSON.parse(e.data)
        setRunState(data)
        if (data.session) {
          setActiveSession(data.session)
          loadSessionsList(false)
        }
        if (data.status === 'completed') {
          showToast(`Hoàn tất tự động test (${data.completedItems}/${data.totalItems} mục)!`)
        }
      } catch {}
    })

    return () => {
      es.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.id])

  const isAntigravityBusy = ['running_antigravity', 'approved_to_run', 'revise_requested'].includes(activeSession?.status)

  // Auto-poll SQLite session while Antigravity is running so all 3 steps sync live to Dashboard UI
  useEffect(() => {
    if (!activeSession?.id || !isAntigravityBusy) return
    const timer = setInterval(async () => {
      try {
        const detail = await api(`/api/acceptance/sessions/${encodeURIComponent(activeSession.id)}`)
        if (detail?.session) {
          setActiveSession(detail.session)
          const draftComment = (detail.session.comments || []).find((c) => c.status === 'draft' && c.body)
          if (draftComment) {
            setCommentDraftBody((prev) => prev || draftComment.body)
          }
          if (!['running_antigravity', 'approved_to_run', 'revise_requested'].includes(detail.session.status)) {
            loadSessionsList(false)
            if (detail.session.status === 'awaiting_checklist_approval') {
              showToast(`Antigravity đã xuất xong Checklist cho ${detail.session.issueKey} — Hãy xem và bấm Duyệt để chạy test!`)
            } else {
              showToast(`Đã đồng bộ xong kết quả nghiệm thu ${detail.session.issueKey} từ Antigravity!`)
            }
          }
        }
      } catch {}
    }, 4000)
    return () => clearInterval(timer)
  }, [activeSession?.id, isAntigravityBusy, loadSessionsList, showToast])

  const handleRefreshActiveSession = async () => {
    setIsRefreshing(true)
    setBannerError('')
    try {
      const listRes = await api('/api/acceptance/sessions')
      const list = Array.isArray(listRes?.sessions) ? listRes.sessions : []
      setSessions(list)

      const targetId = activeSession?.id || (list[0] && list[0].status !== 'completed' ? list[0].id : null)
      if (targetId) {
        const detail = await api(`/api/acceptance/sessions/${encodeURIComponent(targetId)}`)
        if (detail?.session) {
          setActiveSession(detail.session)
          setEnvironment(detail.session.environment || environment)
          const draftComment = (detail.session.comments || []).find((c) => c.status === 'draft' && c.body)
          if (draftComment) setCommentDraftBody(draftComment.body)
        }
      }
      showToast('Đã làm mới dữ liệu đồng bộ từ Antigravity.')
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleContinueAntigravity = async (action = 'approve_and_run') => {
    if (!activeSession?.id) return
    setIsContinuingAntigravity(true)
    setBannerError('')
    try {
      await flushChecklistSave()
      const res = await api('/api/acceptance/antigravity/continue', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: activeSession.id,
          action,
          feedback: approvalFeedback.trim(),
        }),
      })
      if (res.error) throw new Error(res.error)
      if (res.session) {
        setActiveSession(res.session)
        await loadSessionsList(false)
      }
      setApprovalFeedback('')
      showToast(res.message || 'Đã gửi phản hồi sang Antigravity!')
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsContinuingAntigravity(false)
    }
  }

  const handleSendToAntigravity = async ({ cardInput, environment: env, customNotes, summary }) => {
    setIsSendingToAntigravity(true)
    setBannerError('')
    try {
      const res = await api('/api/acceptance/antigravity/send', {
        method: 'POST',
        body: JSON.stringify({
          cardInput,
          environment: env,
          customNotes,
          summary,
        }),
      })
      if (res.error) throw new Error(res.error)
      if (res.session) {
        try { sessionStorage.removeItem('acceptance_workspace_cleared') } catch {}
        setActiveSession(res.session)
        setEnvironment(res.session.environment || env)
        setActiveStep('checklist')
        setCommentDraftBody('')
        await loadSessionsList(false)
      }
      showToast(res.message || `Đã gửi ${res.issueKey} sang Antigravity thành công!`)
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsSendingToAntigravity(false)
    }
  }

  const handleStartAutoRun = async (runOptions = {}) => {
    if (!activeSession) return
    setIsStartingRun(true)
    setBannerError('')
    try {
      await flushChecklistSave()
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/run`, {
        method: 'POST',
        body: JSON.stringify(runOptions),
      })
      if (res.error) throw new Error(res.error)
      if (res.run) setRunState(res.run)
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsStartingRun(false)
    }
  }

  const handleStopAutoRun = async () => {
    if (!activeSession) return
    try {
      await api(`/api/acceptance/sessions/${activeSession.id}/stop`, { method: 'POST' })
    } catch (e) {
      setBannerError(e.message)
    }
  }

  const handleRunApiSuite = async (options = {}) => {
    if (!activeSession) return
    setIsRunningApi(true)
    setBannerError('')
    try {
      await flushChecklistSave()
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/api/run`, {
        method: 'POST',
        body: JSON.stringify(options),
      })
      if (res.error) throw new Error(res.error)
      if (res.session) setActiveSession(res.session)
      setLastApiRun(res)
      await loadSessionsList(false)
      showToast(`Chạy BE/API xong: ${res.passCount} PASS / ${res.failCount} FAIL (${res.executedCount} mục · 0 request AI)!`)
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsRunningApi(false)
    }
  }

  const handleRunSingleApiItem = (itemId) => {
    const prof = envProfiles.find((p) => p.id === environment)
    handleRunApiSuite({
      environment,
      apiBaseUrl: prof?.apiBaseUrl || prof?.baseUrl || '',
      safeMode: Boolean(prof?.safeReadOnly || environment === 'Production'),
      itemIds: [itemId],
    })
  }

  const handleRunSingleItem = (itemId) => {
    const prof = envProfiles.find((p) => p.id === environment)
    const startUrl = (runnerPrefs.startUrl || prof?.baseUrl || '').trim()
    if (!startUrl) {
      setEnvConfigOpen(true)
      setBannerError(`Hãy cấu hình Base URL cho môi trường ${environment} trước khi chạy tự động.`)
      return
    }
    handleStartAutoRun({
      environment,
      startUrl,
      itemIds: [itemId],
      headless: false,
      retryOnFail: true,
      recordVideo: true,
      aiMode: runnerPrefs.aiMode,
      keepPageBetweenItems: runnerPrefs.keepPageBetweenItems,
      testDataHint: runnerPrefs.testDataHint,
      safeMode: Boolean(prof?.safeReadOnly || environment === 'Production'),
    })
  }

  const handleSelectSession = async (sessionId) => {
    setBannerError('')
    try {
      const res = await api(`/api/acceptance/sessions/${sessionId}`)
      if (res.error) throw new Error(res.error)
      try { sessionStorage.removeItem('acceptance_workspace_cleared') } catch {}
      setActiveSession(res.session)
      setEnvironment(res.session.environment || 'UAT')
      setActiveStep('checklist')
      setCommentDraftBody('')
    } catch (e) {
      setBannerError(e.message)
    }
  }

  const handleDeleteSession = async (sessionId) => {
    try {
      await api(`/api/acceptance/sessions/${sessionId}`, { method: 'DELETE' })
      if (activeSession?.id === sessionId) {
        setActiveSession(null)
        setCommentDraftBody('')
      }
      await loadSessionsList(false)
      showToast('Đã xóa phiên nghiệm thu.')
    } catch (e) {
      setBannerError(e.message)
    }
  }

  // Step 1: Create new session & generate checklist from Jira card link/key
  const handleCreateSession = async ({ cardInput, environment: env, customNotes }) => {
    setIsCreating(true)
    setBannerError('')
    try {
      const res = await api('/api/acceptance/create-session', {
        method: 'POST',
        body: JSON.stringify({ cardInput, environment: env, customNotes }),
      })
      if (res.error) throw new Error(res.error)

      try { sessionStorage.removeItem('acceptance_workspace_cleared') } catch {}
      setActiveSession(res.session)
      setEnvironment(res.session.environment || env)
      setActiveStep('checklist')
      setCommentDraftBody('')
      await loadSessionsList(false)

      if (res.isFallback) {
        showToast(
          res.aiWarning
            ? `Đã xuất checklist dự phòng (AI cảnh báo: ${res.aiWarning.slice(0, 80)})`
            : 'Đã xuất checklist dự phòng (chưa cấu hình AI API Key).'
        )
      } else {
        showToast(`Đã phân tích ${res.session.issueKey} và xuất ${res.session.checklist?.length || 0} mục nghiệm thu!`)
      }
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsCreating(false)
    }
  }

  // Persist checklist changes with short debounce
  const handleUpdateChecklist = (nextChecklist) => {
    if (!activeSession) return
    const updatedLocal = { ...activeSession, checklist: nextChecklist }
    setActiveSession(updatedLocal)

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    setIsSaving(true)
    saveTimerRef.current = setTimeout(async () => {
      try {
        const res = await api(`/api/acceptance/sessions/${activeSession.id}`, {
          method: 'PUT',
          body: JSON.stringify({ checklist: nextChecklist, environment }),
        })
        if (res?.session) {
          setActiveSession((prev) => (prev && prev.id === res.session.id ? res.session : prev))
          loadSessionsList(false)
        }
      } catch (e) {
        setBannerError(e.message)
      } finally {
        setIsSaving(false)
      }
    }, 450)
  }

  // Persist environment switch for current session as well
  const handleEnvironmentChange = async (nextEnv) => {
    setEnvironment(nextEnv)
    if (!activeSession) return
    setActiveSession((prev) => (prev ? { ...prev, environment: nextEnv } : prev))
    try {
      await api(`/api/acceptance/sessions/${activeSession.id}`, {
        method: 'PUT',
        body: JSON.stringify({ environment: nextEnv }),
      })
      loadSessionsList(false)
    } catch {}
  }

  const handleRegenerateChecklist = async () => {
    if (!activeSession) return
    if (!confirm('AI sẽ tải lại dữ liệu mới nhất từ Jira và tạo lại toàn bộ checklist cho phiên này. Tiếp tục?')) {
      return
    }
    setIsRegenerating(true)
    setBannerError('')
    try {
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/regenerate-checklist`, {
        method: 'POST',
        body: JSON.stringify({ environment, refreshJira: true }),
      })
      if (res.error) throw new Error(res.error)
      setActiveSession(res.session)
      showToast('Đã cập nhật lại danh sách mục nghiệm thu!')
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsRegenerating(false)
    }
  }

  // Flush checklist immediately before generating drafts
  const flushChecklistSave = async () => {
    if (!activeSession) return
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    await api(`/api/acceptance/sessions/${activeSession.id}`, {
      method: 'PUT',
      body: JSON.stringify({ checklist: activeSession.checklist, environment }),
    })
  }

  // Generate Bug Drafts from FAIL items (Gate #1)
  const handleGenerateBugDrafts = async () => {
    if (!activeSession) return
    setIsGeneratingBugs(true)
    setBannerError('')
    try {
      await flushChecklistSave()
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/generate-bug-drafts`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      if (res.error) throw new Error(res.error)
      setActiveSession(res.session)
      setActiveStep('bugs')
      showToast('Đã soạn bản nháp Bug Sub-task! Vui lòng kiểm tra và duyệt trước khi log.')
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsGeneratingBugs(false)
    }
  }

  const handleAddManualBug = async () => {
    if (!activeSession) return
    setBannerError('')
    try {
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/bugs`, {
        method: 'POST',
        body: JSON.stringify({ environment }),
      })
      if (res.error) throw new Error(res.error)
      setActiveSession(res.session)
    } catch (e) {
      setBannerError(e.message)
    }
  }

  const handleUpdateBugDraft = (bugId, patch) => {
    if (!activeSession) return
    setActiveSession((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        bugDrafts: (prev.bugDrafts || []).map((b) => (b.id === bugId ? { ...b, ...patch } : b)),
      }
    })

    const timers = bugSaveTimersRef.current
    if (timers.has(bugId)) clearTimeout(timers.get(bugId))
    timers.set(
      bugId,
      setTimeout(async () => {
        try {
          await api(`/api/acceptance/bugs/${bugId}`, {
            method: 'PUT',
            body: JSON.stringify(patch),
          })
        } catch (e) {
          setBannerError(e.message)
        }
      }, 350)
    )
  }

  const handleDeleteBugDraft = async (bugId) => {
    if (!activeSession) return
    try {
      const res = await api(`/api/acceptance/bugs/${bugId}`, { method: 'DELETE' })
      if (res.error) throw new Error(res.error)
      setActiveSession(res.session)
    } catch (e) {
      setBannerError(e.message)
    }
  }

  // Gate #1 Approval execution: Create Bug Sub-tasks on Jira
  const handleApproveLogBugs = async (bugIds) => {
    if (!activeSession) return
    setIsApprovingBugs(true)
    setBannerError('')
    try {
      // Flush pending bug edits first
      for (const [id, t] of bugSaveTimersRef.current.entries()) {
        clearTimeout(t)
        const b = (activeSession.bugDrafts || []).find((x) => x.id === id)
        if (b && b.status !== 'logged') {
          await api(`/api/acceptance/bugs/${id}`, { method: 'PUT', body: JSON.stringify(b) })
        }
      }
      bugSaveTimersRef.current.clear()

      const res = await api(`/api/acceptance/sessions/${activeSession.id}/approve-bugs`, {
        method: 'POST',
        body: JSON.stringify({ bugIds }),
      })
      if (res.error) throw new Error(res.error)

      try { sessionStorage.removeItem('acceptance_workspace_cleared') } catch {}
      setActiveSession(res.session)
      if (res.suggestedAcceptanceComment) {
        setCommentDraftBody(res.suggestedAcceptanceComment)
      }
      await loadSessionsList(false)

      const okCount = (res.results || []).filter((r) => r.ok).length
      const errCount = (res.results || []).filter((r) => !r.ok).length
      if (errCount > 0) {
        setBannerError(`Đã tạo ${okCount} Bug Sub-task, nhưng có ${errCount} bug gặp lỗi (xem chi tiết từng draft).`)
      } else {
        showToast(`Đã tạo thành công ${okCount} Bug Sub-task lên Jira!`)
      }
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsApprovingBugs(false)
    }
  }

  // Generate comment draft (Gate #2)
  const handleGenerateComment = async (type = 'acceptance_result') => {
    if (!activeSession) return
    setBannerError('')
    try {
      await flushChecklistSave()
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/generate-comment`, {
        method: 'POST',
        body: JSON.stringify({ commentType: type }),
      })
      if (res.error) throw new Error(res.error)
      setCommentType(type)
      setCommentDraftBody(res.draftBody || '')
      setActiveSession(res.session)
    } catch (e) {
      setBannerError(e.message)
    }
  }

  const handleOpenCommentGate = async (type = 'acceptance_result') => {
    setActiveStep('comment')
    await handleGenerateComment(type)
  }

  // Gate #2 Approval execution: Post comment (+ attachments) to Jira parent card
  const handleApprovePostComment = async ({ body, attachments, commentType: cType }) => {
    if (!activeSession) return
    setIsPostingComment(true)
    setBannerError('')
    try {
      const res = await api(`/api/acceptance/sessions/${activeSession.id}/approve-comment`, {
        method: 'POST',
        body: JSON.stringify({ body, attachments, commentType: cType }),
      })
      if (res.error) throw new Error(res.error)
      setActiveSession(res.session)
      await loadSessionsList(false)
      showToast(`Đã đăng Comment lên Jira Task ${activeSession.issueKey} thành công!`)
    } catch (e) {
      setBannerError(e.message)
    } finally {
      setIsPostingComment(false)
    }
  }

  const stats = useMemo(
    () => computeChecklistStats(activeSession?.checklist || []),
    [activeSession?.checklist]
  )
  const bugDraftsCount = (activeSession?.bugDrafts || []).filter((b) => b.status !== 'logged').length
  const loggedBugsCount = (activeSession?.bugDrafts || []).filter((b) => b.status === 'logged').length
  const postedCommentsCount = (activeSession?.comments || []).filter((c) => c.status === 'posted').length

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <ClipboardCheck size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                Nghiệm thu Task
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                Phase 2 · Playwright AI Auto-Test
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Dán link Jira Card → AI xuất mục nghiệm thu → Tự động test Playwright (UAT / Canary / Prod) → Duyệt Log Bug Sub-task & Duyệt Comment kết quả
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEnvConfigOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
          >
            <Globe size={14} />
            Môi trường & Login
          </button>
          <button
            type="button"
            onClick={() => setAiSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 hover:bg-gray-50 dark:hover:bg-neutral-800"
          >
            <Settings size={14} className="text-gray-500" />
            Cấu hình AI
          </button>
          <button
            type="button"
            onClick={handleRefreshActiveSession}
            disabled={isRefreshing}
            title="Cập nhật ngay dữ liệu mới nhất do Antigravity đồng bộ (không cần F5)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-60"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 hover:bg-gray-50 dark:hover:bg-neutral-800"
          >
            <History size={14} className="text-blue-500" />
            Lịch sử ({sessions.length})
          </button>
          {activeSession && (
            <button
              type="button"
              onClick={handleClearWorkspace}
              title="Dọn màn hình hiện tại để nghiệm thu task mới (không xóa dữ liệu trong Lịch sử)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <RotateCcw size={14} />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Toast & Error banners */}
      {toast && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
          {toast}
        </div>
      )}
      {bannerError && (
        <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
            <span>{bannerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerError('')}
            className="text-rose-500 hover:underline shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Card Input & Loaded Jira Context */}
      <AcceptanceCardInput
        tasks={tasks}
        environment={environment}
        onEnvironmentChange={handleEnvironmentChange}
        onCreateSession={handleCreateSession}
        isCreating={isCreating}
        onSendToAntigravity={handleSendToAntigravity}
        isSendingToAntigravity={isSendingToAntigravity}
        antigravityStatus={antigravityStatus}
        activeSession={activeSession}
        resetTick={inputResetTick}
      />

      {/* Live Sync Banner while Antigravity is running */}
      {isAntigravityBusy && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse shrink-0" />
            <span>
              <strong>Antigravity đang xử lý {activeSession.issueKey} ({activeSession.environment})</strong> — dữ liệu sẽ tự động đồng bộ về Dashboard (hoặc bấm <strong>Làm mới</strong> ở góc trên).
            </span>
          </div>
          <button
            type="button"
            onClick={handleRefreshActiveSession}
            disabled={isRefreshing}
            className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors disabled:opacity-60"
          >
            {isRefreshing ? 'Đang làm mới...' : 'Làm mới ngay'}
          </button>
        </div>
      )}

      {/* Checklist Approval Gate Banner (Antigravity pauses here until QC approves or sends feedback) */}
      {activeSession?.status === 'awaiting_checklist_approval' && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                Chờ bạn duyệt Checklist nghiệm thu ({activeSession.issueKey} · {activeSession.environment})
              </div>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
                Antigravity đã dừng sau khi xuất Checklist. Bạn có thể tick bỏ/sửa trực tiếp các mục bên dưới, nhập phản hồi (nếu cần), rồi bấm <strong>Duyệt &amp; Chạy Test</strong> hoặc <strong>Gửi phản hồi sửa Checklist</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-2.5">
            <input
              type="text"
              value={approvalFeedback}
              onChange={(e) => setApprovalFeedback(e.target.value)}
              placeholder="Phản hồi / lưu ý bổ sung cho Antigravity (VD: Bỏ AC-03, thêm case thanh toán COD, dùng mã đơn TEST123)..."
              className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-neutral-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleContinueAntigravity('revise_checklist')}
                disabled={isContinuingAntigravity || !approvalFeedback.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-neutral-900 border border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={13} />
                Gửi phản hồi sửa Checklist
              </button>
              <button
                type="button"
                onClick={() => handleContinueAntigravity('approve_and_run')}
                disabled={isContinuingAntigravity}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-xs"
              >
                {isContinuingAntigravity ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Đang gửi lệnh...
                  </>
                ) : (
                  <>
                    <Check size={14} />
                    Duyệt Checklist &amp; Chạy Test
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Session Stepper & Workspace */}
      {activeSession ? (
        <div className="space-y-4">
          {/* Stepper Bar */}
          <div className="grid sm:grid-cols-3 gap-2">
            {STEPS.map((st) => {
              const Icon = st.icon
              const active = activeStep === st.id
              let badge = null
              if (st.id === 'checklist') {
                badge = `${stats.pass}P / ${stats.fail}F`
              } else if (st.id === 'bugs') {
                badge = loggedBugsCount > 0 ? `${loggedBugsCount} đã log` : bugDraftsCount > 0 ? `${bugDraftsCount} draft` : stats.fail > 0 ? `${stats.fail} Fail` : '0'
              } else if (st.id === 'comment') {
                badge = postedCommentsCount > 0 ? `${postedCommentsCount} đã đăng` : 'Chờ duyệt'
              }

              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (st.id === 'comment' && !commentDraftBody) {
                      handleOpenCommentGate(commentType)
                    } else {
                      setActiveStep(st.id)
                    }
                  }}
                  className={`flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-left transition-all ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white dark:bg-neutral-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-neutral-800 hover:border-blue-300 dark:hover:border-blue-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold">
                    <Icon size={15} />
                    {st.label}
                  </span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-gray-100 dark:bg-neutral-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {badge}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Step content */}
          {activeStep === 'checklist' && (
            <div className="space-y-4">
              {/* Runner Mode Switcher: UI Playwright vs BE/API Direct */}
              <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setRunnerMode('ui')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    runnerMode === 'ui'
                      ? 'bg-white dark:bg-neutral-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  <Monitor size={13} />
                  FE / UI Runner (Playwright AI)
                </button>
                <button
                  type="button"
                  onClick={() => setRunnerMode('api')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    runnerMode === 'api'
                      ? 'bg-white dark:bg-neutral-800 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  <Server size={13} />
                  BE / API Runner (0 request AI)
                  {(activeSession.checklist || []).filter((i) => i.testType === 'auto_api' && i.apiSpec?.url).length > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                      {(activeSession.checklist || []).filter((i) => i.testType === 'auto_api' && i.apiSpec?.url).length}
                    </span>
                  )}
                </button>
              </div>

              {runnerMode === 'ui' ? (
                <AcceptanceLiveRunnerPanel
                  session={activeSession}
                  envProfile={envProfiles.find((p) => p.id === environment)}
                  runState={runState}
                  runnerPrefs={runnerPrefs}
                  onRunnerPrefsChange={(patch) => setRunnerPrefs((prev) => ({ ...prev, ...patch }))}
                  onOpenEnvConfig={() => setEnvConfigOpen(true)}
                  onStartRun={handleStartAutoRun}
                  onStopRun={handleStopAutoRun}
                  isStarting={isStartingRun}
                />
              ) : (
                <AcceptanceApiRunnerPanel
                  session={activeSession}
                  envProfile={envProfiles.find((p) => p.id === environment)}
                  onOpenEnvConfig={() => setEnvConfigOpen(true)}
                  onSessionUpdated={(next) => {
                    setActiveSession(next)
                    loadSessionsList(false)
                  }}
                  onRunApiSuite={handleRunApiSuite}
                  isRunningApi={isRunningApi}
                  lastApiRun={lastApiRun}
                />
              )}

              <AcceptanceChecklistPanel
                session={activeSession}
                onUpdateChecklist={handleUpdateChecklist}
                onRegenerateChecklist={handleRegenerateChecklist}
                onProceedToBugApproval={handleGenerateBugDrafts}
                onProceedToCommentApproval={() => handleOpenCommentGate('acceptance_result')}
                onRunSingleItem={handleRunSingleItem}
                onRunSingleApiItem={handleRunSingleApiItem}
                runningItemId={runState?.status === 'running' ? runState.currentItemId : null}
                isRunActive={runState?.status === 'running' || isRunningApi}
                isRegenerating={isRegenerating}
                isGeneratingBugs={isGeneratingBugs}
                isSaving={isSaving}
              />
            </div>
          )}

          {activeStep === 'bugs' && (
            <AcceptanceBugApprovalPanel
              session={activeSession}
              onGenerateBugDrafts={handleGenerateBugDrafts}
              onAddManualBug={handleAddManualBug}
              onUpdateBugDraft={handleUpdateBugDraft}
              onDeleteBugDraft={handleDeleteBugDraft}
              onApproveLogBugs={handleApproveLogBugs}
              onGoToCommentGate={(type) => handleOpenCommentGate(type)}
              isGenerating={isGeneratingBugs}
              isApproving={isApprovingBugs}
            />
          )}

          {activeStep === 'comment' && (
            <AcceptanceCommentApprovalPanel
              session={activeSession}
              commentType={commentType}
              onCommentTypeChange={(nextType) => handleGenerateComment(nextType)}
              draftBody={commentDraftBody}
              onDraftBodyChange={setCommentDraftBody}
              onRegenerateComment={(type) => handleGenerateComment(type)}
              onApprovePostComment={handleApprovePostComment}
              isPosting={isPostingComment}
            />
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-dashed border-gray-300 dark:border-neutral-700 rounded-2xl p-10 text-center space-y-2">
          <ClipboardCheck size={36} className="mx-auto text-blue-500/70" />
          <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100">
            Bắt đầu phiên Nghiệm thu Task mới
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-lg mx-auto">
            Dán link card Jira ở phía trên (hoặc chọn nhanh task từ Sprint) và chọn môi trường <strong>UAT / Canary / Production</strong> để hệ thống đọc Description, Comments, Zephyr Test Cases và xuất danh sách mục cần nghiệm thu.
          </p>
        </div>
      )}

      {/* History Modal */}
      <AcceptanceHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sessions={sessions}
        activeSessionId={activeSession?.id}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
      />

      {/* Environment & Session Vault Config Modal */}
      <AcceptanceEnvConfigModal
        open={envConfigOpen}
        onClose={() => setEnvConfigOpen(false)}
        initialEnv={environment}
        environments={envProfiles}
        onUpdated={(nextEnvs) => {
          if (Array.isArray(nextEnvs)) setEnvProfiles(nextEnvs)
          else loadEnvProfiles()
        }}
      />

      {/* Reuse shared AI Settings Modal */}
      <ReleaseAiSettingsModal
        isOpen={aiSettingsOpen}
        onClose={() => setAiSettingsOpen(false)}
        onSaved={() => showToast('Đã lưu cấu hình AI!')}
      />
    </div>
  )
}
