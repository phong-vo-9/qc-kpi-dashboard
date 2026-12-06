import { useState } from 'react'
import {
  ShieldCheck,
  ListChecks,
  Camera,
  Download,
  RotateCw,
  Copy,
  Check,
  Image as ImageIcon,
  X,
  Loader2,
  Lock,
  Calendar,
  SlidersHorizontal,
} from 'lucide-react'
import {
  PERIOD_OPTIONS,
  MODE_OPTIONS,
  SESSION_WINDOW_OPTIONS,
} from './report-utils.js'

export default function ReportFilterBar({
  category,
  onSwitchCategory,
  days,
  onSelectDays,
  fromDate,
  toDate,
  onChangeDateRange,
  mode,
  onChangeMode,
  sessionWindow,
  onChangeSessionWindow,
  includeManual,
  onToggleIncludeManual,
  moduleId,
  onChangeModuleId,
  sprint,
  onChangeSprint,
  cycleKey,
  onChangeCycleKey,
  moduleOptions = [],
  sprintOptions = [],
  cycleOptions = [],
  excludedLockedSuites = [],
  loading = false,
  onReload,
  onSaveSnapshot,
  savingSnapshot = false,
  onCopySummary,
  onExportPng,
  onExportCsv,
}) {
  const isTask = category === 'task'
  const [isSnapshotOpen, setIsSnapshotOpen] = useState(false)
  const [snapshotNote, setSnapshotNote] = useState('')
  const [copied, setCopied] = useState(false)

  const hasCustomDates = Boolean(fromDate || toDate)
  const activeModeMeta = MODE_OPTIONS.find((m) => m.value === mode) || MODE_OPTIONS[0]

  const filteredCycleOptions = cycleOptions.filter((opt) => {
    if (moduleId && moduleId !== 'all' && opt.moduleId !== moduleId) return false
    if (isTask && sprint && sprint !== 'all' && opt.sprint !== sprint) return false
    return true
  })

  const handleSubmitSnapshot = async (e) => {
    e.preventDefault()
    const ok = await onSaveSnapshot?.(snapshotNote.trim())
    if (ok) {
      setSnapshotNote('')
      setIsSnapshotOpen(false)
    }
  }

  const handleCopy = async () => {
    const ok = await onCopySummary?.()
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200/90 dark:border-neutral-800 shadow-xs p-4 sm:p-5 space-y-3.5">
      {/* Row 1: Category Switcher + Export & Snapshot Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700/70 self-start">
          <button
            type="button"
            onClick={() => onSwitchCategory('regression')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
              !isTask
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck size={14} />
            <span>Báo cáo Regression</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchCategory('task')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
              isTask
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <ListChecks size={14} />
            <span>Báo cáo Task Automation</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy tóm tắt báo cáo (Slack / Jira / Markdown)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
          >
            {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            <span>{copied ? 'Đã copy' : 'Copy tóm tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            title="Tải ảnh PNG báo cáo tổng quan (1200px)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
          >
            <ImageIcon size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>Xuất PNG</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all cursor-pointer"
          >
            <Download size={14} />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSnapshotOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
          >
            <Camera size={14} />
            <span>{isTask ? 'Chụp mốc Task' : 'Chụp mốc Regression'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onReload}
            title="Tải lại báo cáo"
            className="p-2 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-neutral-700 transition-all disabled:opacity-50 cursor-pointer"
          >
            <RotateCw size={14} className={loading ? 'animate-spin text-emerald-600' : ''} />
          </button>
        </div>
      </div>

      {/* Inline Manual Snapshot Save Drawer */}
      {isSnapshotOpen && (
        <form
          onSubmit={handleSubmitSnapshot}
          className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <div className="flex-1 space-y-1">
            <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              Chụp &amp; lưu mốc báo cáo trạng thái hiện tại của{' '}
              {cycleKey !== 'all'
                ? cycleKey
                : isTask
                ? `toàn bộ ${cycleOptions.length} Task Automation`
                : `toàn bộ ${cycleOptions.length} Regression Suites`}
            </div>
            <input
              type="text"
              value={snapshotNote}
              onChange={(e) => setSnapshotNote(e.target.value)}
              placeholder="Ghi chú tùy chọn (VD: Trước deploy PROD, chốt Sprint...)"
              className="w-full px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-neutral-900 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={savingSnapshot}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {savingSnapshot ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
              <span>Xác nhận lưu</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSnapshotOpen(false)}
              className="p-2 rounded-lg text-gray-500 hover:bg-white/80 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </form>
      )}

      {/* Row 2: Rerun Calculation Mode + Session Window + Include Manual Toggle */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-gray-100 dark:border-neutral-800/80">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
          <SlidersHorizontal size={12} />
          <span>Cách tính Rerun:</span>
        </div>

        <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-neutral-800 border border-gray-200/70 dark:border-neutral-700/70 text-xs">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              title={opt.desc}
              onClick={() => onChangeMode(opt.value)}
              className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                mode === opt.value
                  ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mode !== 'raw' && (
          <select
            value={sessionWindow}
            onChange={(e) => onChangeSessionWindow(e.target.value)}
            title="Cửa sổ thời gian gom các lần chạy lại cùng 1 cycle vào 1 phiên"
            className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
          >
            {SESSION_WINDOW_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer ml-auto select-none">
          <input
            type="checkbox"
            checked={includeManual}
            onChange={(e) => onToggleIncludeManual(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
          />
          <span>Gồm bản chụp thủ công</span>
        </label>
      </div>

      {/* Mode explanation subtle helper */}
      <div className="text-[11px] text-gray-500 dark:text-gray-400 bg-gray-50/80 dark:bg-neutral-800/40 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-gray-700 dark:text-gray-200">{activeModeMeta.label}:</strong>{' '}
          {activeModeMeta.desc}
        </span>
        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          Công thức: TC Pass / TC đã chạy · Mục tiêu ≥95%
        </span>
      </div>

      {/* Row 3: Period + Custom Date Range + Module / Sprint / Cycle Filters */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <div className="inline-flex p-0.5 rounded-lg bg-gray-100 dark:bg-neutral-800 border border-gray-200/60 dark:border-neutral-700/60 text-xs">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectDays(opt.value)}
              className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                !hasCustomDates && days === opt.value
                  ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 shadow-2xs font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Custom Date Range */}
        <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs">
          <Calendar size={12} className="text-gray-400 shrink-0" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => onChangeDateRange(e.target.value, toDate)}
            aria-label="Từ ngày"
            className="bg-transparent text-xs text-gray-700 dark:text-gray-200 focus:outline-none w-[112px]"
          />
          <span className="text-gray-400">→</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => onChangeDateRange(fromDate, e.target.value)}
            aria-label="Đến ngày"
            className="bg-transparent text-xs text-gray-700 dark:text-gray-200 focus:outline-none w-[112px]"
          />
          {hasCustomDates && (
            <button
              type="button"
              onClick={() => onChangeDateRange('', '')}
              title="Xóa lọc khoảng ngày"
              className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Module Filter */}
        <select
          value={moduleId}
          onChange={(e) => onChangeModuleId(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 max-w-[200px] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
        >
          <option value="all">Tất cả Module GMS ({moduleOptions.length})</option>
          {moduleOptions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} ({m.count})
            </option>
          ))}
        </select>

        {/* Sprint Filter (Task Automation only) */}
        {isTask && sprintOptions.length > 0 && (
          <select
            value={sprint}
            onChange={(e) => onChangeSprint(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 max-w-[200px] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
          >
            <option value="all">Tất cả Sprint</option>
            {sprintOptions.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>
        )}

        {/* Specific Cycle / Task Filter */}
        <select
          value={cycleKey}
          onChange={(e) => onChangeCycleKey(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium text-gray-700 dark:text-gray-200 max-w-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
        >
          <option value="all">
            {isTask ? 'Tất cả Task Automation' : 'Tất cả Regression Suites'}
          </option>
          {filteredCycleOptions.map((opt) => (
            <option key={opt.cycleKey} value={opt.cycleKey}>
              [{opt.moduleLabel}] {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Notice when locked Regression suites are excluded */}
      {!isTask && excludedLockedSuites.length > 0 && (
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
          <Lock size={13} className="shrink-0" />
          <span className="font-semibold">
            Đang loại trừ {excludedLockedSuites.length} suite tạm khóa khỏi báo cáo:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {excludedLockedSuites.map((s) => (
              <span
                key={s.cycleKey}
                title={s.reason}
                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/80 dark:bg-neutral-900/70 border border-amber-200/70 dark:border-amber-800/60"
              >
                {s.displayName} ({s.cycleKey})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
