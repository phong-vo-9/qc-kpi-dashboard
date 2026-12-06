export const TARGET_STABILITY_RATE = 95

export function round1(val) {
  return Math.round((Number(val) || 0) * 10) / 10
}

export function calcRate(pass, executed) {
  const p = Number(pass) || 0
  const e = Number(executed) || 0
  if (e <= 0) return 0
  return round1((p / e) * 100)
}

export function toVietnamDateKey(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const map = {}
  for (const p of parts) map[p.type] = p.value
  return `${map.year}-${map.month}-${map.day}`
}

export function parseVietnamDateBounds(fromDate = '', toDate = '') {
  let fromMs = null
  let toMs = null
  const f = String(fromDate || '').trim()
  const t = String(toDate || '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(f)) {
    const parsed = Date.parse(`${f}T00:00:00.000+07:00`)
    if (Number.isFinite(parsed)) fromMs = parsed
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const parsed = Date.parse(`${t}T23:59:59.999+07:00`)
    if (Number.isFinite(parsed)) toMs = parsed
  }
  return { fromMs, toMs }
}

/**
 * Resolve actual TC counts executed in a single run row without double-counting
 * untouched TCs when the run was a single-case or partial rerun.
 */
export function getRunActualCounts(run) {
  const passCount = Number(run.passCount) || 0
  const failCount = Number(run.failCount) || 0
  const blockedCount = Number(run.blockedCount) || 0
  const snapExecuted = passCount + failCount + blockedCount

  const isPartialScope = run.runScope === 'rerun_case' || run.runScope === 'partial'
  const executedInRun = Number(run.executedInRun) || 0

  if (isPartialScope && executedInRun > 0) {
    const rp = Number(run.runPassCount) || 0
    const rf = Number(run.runFailCount) || 0
    const rb = Number(run.runBlockedCount) || 0
    const sumRun = rp + rf + rb
    if (sumRun > 0) {
      return { pass: rp, fail: rf, blocked: rb, executed: sumRun, isPartial: true }
    }
    return {
      pass: Math.min(executedInRun, passCount),
      fail: Math.min(executedInRun, failCount),
      blocked: Math.min(executedInRun, blockedCount),
      executed: executedInRun,
      isPartial: true,
    }
  }

  return {
    pass: passCount,
    fail: failCount,
    blocked: blockedCount,
    executed: snapExecuted,
    isPartial: false,
  }
}

/**
 * Group chronological runs of the same cycleKey into logical Run Sessions.
 * sessionWindow:
 *  - 'same_day' (default): group runs within the same Vietnam calendar day
 *  - '2h': group consecutive runs separated by <= 2 hours
 *  - 'none': every run is its own session
 */
export function groupRunsIntoSessions(runs = [], sessionWindow = 'same_day') {
  const windowMode =
    sessionWindow === '2h' || sessionWindow === 'none' ? sessionWindow : 'same_day'

  const byCycle = new Map()
  for (const r of runs) {
    if (!byCycle.has(r.cycleKey)) byCycle.set(r.cycleKey, [])
    byCycle.get(r.cycleKey).push(r)
  }

  const allSessions = []

  for (const [cycleKey, cycleRuns] of byCycle.entries()) {
    const sortedAsc = [...cycleRuns].sort((a, b) => {
      const ta = a.runAtMs ?? (Date.parse(a.runAt || '') || 0)
      const tb = b.runAtMs ?? (Date.parse(b.runAt || '') || 0)
      if (ta !== tb) return ta - tb
      if ((a.pipelineId || 0) !== (b.pipelineId || 0)) {
        return (a.pipelineId || 0) - (b.pipelineId || 0)
      }
      return String(a.recordedAt || '').localeCompare(String(b.recordedAt || ''))
    })

    const groups = []
    for (const run of sortedAsc) {
      if (groups.length === 0 || windowMode === 'none') {
        groups.push([run])
        continue
      }
      const currentGroup = groups[groups.length - 1]
      const prevRun = currentGroup[currentGroup.length - 1]

      let shouldMerge = false
      if (windowMode === 'same_day') {
        const dPrev = toVietnamDateKey(prevRun.runAt)
        const dCurr = toVietnamDateKey(run.runAt)
        shouldMerge = Boolean(dPrev && dCurr && dPrev === dCurr)
      } else if (windowMode === '2h') {
        const tPrev = prevRun.runAtMs ?? (Date.parse(prevRun.runAt || '') || 0)
        const tCurr = run.runAtMs ?? (Date.parse(run.runAt || '') || 0)
        shouldMerge = tCurr >= tPrev && tCurr - tPrev <= 2 * 60 * 60 * 1000
      }

      if (shouldMerge) {
        currentGroup.push(run)
      } else {
        groups.push([run])
      }
    }

    for (const sessionRuns of groups) {
      const firstRun = sessionRuns[0]
      const lastRun = sessionRuns[sessionRuns.length - 1]

      const firstPass = Number(firstRun.passCount) || 0
      const firstFail = Number(firstRun.failCount) || 0
      const firstBlocked = Number(firstRun.blockedCount) || 0
      const firstExecuted = firstPass + firstFail + firstBlocked

      const finalPass = Number(lastRun.passCount) || 0
      const finalFail = Number(lastRun.failCount) || 0
      const finalBlocked = Number(lastRun.blockedCount) || 0
      const finalNotExecuted = Number(lastRun.notExecutedCount) || 0
      const finalExecuted = finalPass + finalFail + finalBlocked
      const totalCases = Math.max(
        Number(firstRun.totalCases) || 0,
        Number(lastRun.totalCases) || 0,
        finalExecuted + finalNotExecuted
      )

      const firstStabilityRate = calcRate(firstPass, firstExecuted)
      const finalPassRate = calcRate(finalPass, finalExecuted)
      const retryCount = Math.max(0, sessionRuns.length - 1)

      // Collect cases that failed/blocked in any earlier run of this session
      const earlierFailedMap = new Map()
      for (let i = 0; i < sessionRuns.length - 1; i++) {
        for (const fc of sessionRuns[i].failedCases || []) {
          if (!fc?.key) continue
          earlierFailedMap.set(fc.key, fc)
        }
      }
      const finalFailedMap = new Map()
      for (const fc of lastRun.failedCases || []) {
        if (!fc?.key) continue
        finalFailedMap.set(fc.key, fc)
      }

      // Cases that failed earlier in the session and are no longer failing in the final run
      const recoveredCases = []
      for (const [tcKey, fc] of earlierFailedMap.entries()) {
        if (!finalFailedMap.has(tcKey)) {
          recoveredCases.push({
            key: tcKey,
            title: fc.title || tcKey,
            previousStatus: fc.status || 'Fail',
            reason: fc.reason || '',
          })
        }
      }

      const passDelta = retryCount > 0 ? Math.max(0, finalPass - firstPass) : 0
      const recoveredCount = Math.max(recoveredCases.length, passDelta)
      const flakyGain = Math.max(0, round1(finalPassRate - firstStabilityRate))

      let status = 'partial'
      if (finalFail > 0) {
        status = 'fail'
      } else if (finalBlocked > 0) {
        status = 'blocked'
      } else if (
        finalExecuted > 0 &&
        (firstFail > 0 || firstBlocked > 0 || recoveredCount > 0)
      ) {
        status = 'flaky_pass'
      } else if (finalExecuted > 0 && finalPass >= finalExecuted) {
        status = 'pass'
      }

      const fullRunWithDuration =
        sessionRuns.find((r) => r.runScope === 'full' && (Number(r.durationMs) || 0) > 0) ||
        sessionRuns.find((r) => (Number(r.durationMs) || 0) > 0)
      const primaryDurationMs = Number(fullRunWithDuration?.durationMs) || 0
      const totalDurationMs = sessionRuns.reduce((s, r) => s + (Number(r.durationMs) || 0), 0)

      const startedAt = firstRun.runAt
      const endedAt = lastRun.runAt
      const endedAtMs = lastRun.runAtMs ?? (Date.parse(endedAt || '') || 0)
      const startedAtMs = firstRun.runAtMs ?? (Date.parse(startedAt || '') || 0)

      allSessions.push({
        id: `sess_${lastRun.id}`,
        cycleKey,
        suiteName: lastRun.suiteName || firstRun.suiteName || cycleKey,
        moduleId: lastRun.moduleId || firstRun.moduleId || 'other',
        moduleLabel: lastRun.moduleLabel || firstRun.moduleLabel || 'Khác',
        moduleOrder: lastRun.moduleOrder ?? firstRun.moduleOrder ?? 999,
        taskKey: lastRun.taskKey || firstRun.taskKey || '',
        sprint: lastRun.sprint || firstRun.sprint || '',
        dateKey: toVietnamDateKey(endedAt) || 'N/A',
        startedAt,
        endedAt,
        startedAtMs,
        endedAtMs,
        runAt: endedAt,
        runAtMs: endedAtMs,
        pipelineId: lastRun.pipelineId || firstRun.pipelineId || null,
        firstPipelineId: firstRun.pipelineId || null,
        triggerSource: lastRun.triggerSource || 'sync_detected',
        note: lastRun.note || firstRun.note || '',
        runCount: sessionRuns.length,
        retryCount,
        firstPass,
        firstFail,
        firstBlocked,
        firstExecuted,
        firstStabilityRate,
        finalPass,
        finalFail,
        finalBlocked,
        finalNotExecuted,
        finalExecuted,
        finalPassRate,
        totalCases,
        executionCoverage: calcRate(finalExecuted, totalCases),
        recoveredCount,
        recoveredCases,
        flakyGain,
        status,
        primaryDurationMs,
        totalDurationMs,
        finalFailedCases: lastRun.failedCases || [],
        firstFailedCases: firstRun.failedCases || [],
        runs: sessionRuns,
      })
    }
  }

  allSessions.sort((a, b) => {
    if (b.endedAtMs !== a.endedAtMs) return b.endedAtMs - a.endedAtMs
    return (b.pipelineId || 0) - (a.pipelineId || 0)
  })

  return allSessions
}

function pickModeCountsForSession(session, mode) {
  if (mode === 'final') {
    return {
      pass: session.finalPass,
      fail: session.finalFail,
      blocked: session.finalBlocked,
      executed: session.finalExecuted,
    }
  }
  return {
    pass: session.firstPass,
    fail: session.firstFail,
    blocked: session.firstBlocked,
    executed: session.firstExecuted,
  }
}

export function aggregateReportData({
  runs = [],
  sessions = [],
  mode = 'first_run',
  snapshotCasesByCycle = new Map(),
} = {}) {
  const safeMode = mode === 'final' || mode === 'raw' ? mode : 'first_run'

  // Overview aggregates across sessions (first_run & final) and runs (raw)
  let firstRunPass = 0
  let firstRunFail = 0
  let firstRunBlocked = 0
  let firstRunExecuted = 0

  let finalPass = 0
  let finalFail = 0
  let finalBlocked = 0
  let finalExecuted = 0
  let finalNotExecuted = 0
  let totalCasesAcrossSessions = 0

  let flakyRecoveredCount = 0
  let flakySessionsCount = 0
  let totalRetries = 0
  let stableFirstSessions = 0
  let stableFinalSessions = 0
  let failedFinalSessions = 0
  let blockedFinalSessions = 0

  let durationSum = 0
  let durationCount = 0

  for (const s of sessions) {
    firstRunPass += s.firstPass
    firstRunFail += s.firstFail
    firstRunBlocked += s.firstBlocked
    firstRunExecuted += s.firstExecuted

    finalPass += s.finalPass
    finalFail += s.finalFail
    finalBlocked += s.finalBlocked
    finalExecuted += s.finalExecuted
    finalNotExecuted += s.finalNotExecuted
    totalCasesAcrossSessions += s.totalCases

    flakyRecoveredCount += s.recoveredCount
    if (s.status === 'flaky_pass' || s.recoveredCount > 0) flakySessionsCount += 1
    totalRetries += s.retryCount

    if (s.status === 'pass') stableFirstSessions += 1
    if (s.status === 'pass' || s.status === 'flaky_pass') stableFinalSessions += 1
    if (s.finalFail > 0) failedFinalSessions += 1
    else if (s.finalBlocked > 0) blockedFinalSessions += 1

    if (s.primaryDurationMs > 0) {
      durationSum += s.primaryDurationMs
      durationCount += 1
    }
  }

  let rawPass = 0
  let rawFail = 0
  let rawBlocked = 0
  let rawExecuted = 0
  for (const r of runs) {
    const c = getRunActualCounts(r)
    rawPass += c.pass
    rawFail += c.fail
    rawBlocked += c.blocked
    rawExecuted += c.executed
  }

  const firstRunStabilityRate = calcRate(firstRunPass, firstRunExecuted)
  const finalPassRate = calcRate(finalPass, finalExecuted)
  const rawStabilityRate = calcRate(rawPass, rawExecuted)
  const executionCoverage = calcRate(finalExecuted, totalCasesAcrossSessions)
  const flakyRate = calcRate(flakyRecoveredCount, firstRunExecuted)
  const avgDurationMs = durationCount > 0 ? Math.round(durationSum / durationCount) : 0

  let activePass = firstRunPass
  let activeFail = firstRunFail
  let activeBlocked = firstRunBlocked
  let activeExecuted = firstRunExecuted
  let activeStabilityRate = firstRunStabilityRate

  if (safeMode === 'final') {
    activePass = finalPass
    activeFail = finalFail
    activeBlocked = finalBlocked
    activeExecuted = finalExecuted
    activeStabilityRate = finalPassRate
  } else if (safeMode === 'raw') {
    activePass = rawPass
    activeFail = rawFail
    activeBlocked = rawBlocked
    activeExecuted = rawExecuted
    activeStabilityRate = rawStabilityRate
  }

  // Daily trend
  const byDay = new Map()
  const ensureDay = (dayKey) => {
    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, {
        date: dayKey,
        label: dayKey.length === 10 ? `${dayKey.slice(8, 10)}/${dayKey.slice(5, 7)}` : dayKey,
        sessionsCount: 0,
        runsCount: 0,
        retriesCount: 0,
        flakyRecovered: 0,
        firstPass: 0,
        firstFail: 0,
        firstBlocked: 0,
        firstExecuted: 0,
        finalPass: 0,
        finalFail: 0,
        finalBlocked: 0,
        finalExecuted: 0,
        rawPass: 0,
        rawFail: 0,
        rawBlocked: 0,
        rawExecuted: 0,
      })
    }
    return byDay.get(dayKey)
  }

  for (const s of sessions) {
    const b = ensureDay(s.dateKey || 'N/A')
    b.sessionsCount += 1
    b.retriesCount += s.retryCount
    b.flakyRecovered += s.recoveredCount
    b.firstPass += s.firstPass
    b.firstFail += s.firstFail
    b.firstBlocked += s.firstBlocked
    b.firstExecuted += s.firstExecuted
    b.finalPass += s.finalPass
    b.finalFail += s.finalFail
    b.finalBlocked += s.finalBlocked
    b.finalExecuted += s.finalExecuted
  }

  for (const r of runs) {
    const dayKey = toVietnamDateKey(r.runAt) || 'N/A'
    const b = ensureDay(dayKey)
    const c = getRunActualCounts(r)
    b.runsCount += 1
    b.rawPass += c.pass
    b.rawFail += c.fail
    b.rawBlocked += c.blocked
    b.rawExecuted += c.executed
  }

  const trend = [...byDay.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => {
      const firstRate = calcRate(b.firstPass, b.firstExecuted)
      const finRate = calcRate(b.finalPass, b.finalExecuted)
      const rRate = calcRate(b.rawPass, b.rawExecuted)
      let passCases = b.firstPass
      let failCases = b.firstFail
      let blockedCases = b.firstBlocked
      let executedCases = b.firstExecuted
      let activeRate = firstRate
      if (safeMode === 'final') {
        passCases = b.finalPass
        failCases = b.finalFail
        blockedCases = b.finalBlocked
        executedCases = b.finalExecuted
        activeRate = finRate
      } else if (safeMode === 'raw') {
        passCases = b.rawPass
        failCases = b.rawFail
        blockedCases = b.rawBlocked
        executedCases = b.rawExecuted
        activeRate = rRate
      }
      return {
        date: b.date,
        label: b.label,
        sessionsCount: b.sessionsCount,
        runsCount: b.runsCount,
        retriesCount: b.retriesCount,
        flakyRecovered: b.flakyRecovered,
        passCases,
        failCases,
        blockedCases,
        executedCases,
        firstRunStabilityRate: firstRate,
        finalPassRate: finRate,
        rawStabilityRate: rRate,
        activeStabilityRate: activeRate,
      }
    })

  // Module Health Breakdown
  const byModule = new Map()
  const ensureMod = (item) => {
    const id = item.moduleId || 'other'
    if (!byModule.has(id)) {
      byModule.set(id, {
        moduleId: id,
        moduleLabel: item.moduleLabel || 'Khác',
        moduleOrder: item.moduleOrder ?? 999,
        cycleKeys: new Set(),
        sessionCount: 0,
        runCount: 0,
        retryCount: 0,
        flakyRecoveredCount: 0,
        firstPass: 0,
        firstFail: 0,
        firstBlocked: 0,
        firstExecuted: 0,
        finalPass: 0,
        finalFail: 0,
        finalBlocked: 0,
        finalExecuted: 0,
        rawPass: 0,
        rawFail: 0,
        rawBlocked: 0,
        rawExecuted: 0,
        durationSum: 0,
        durationCount: 0,
      })
    }
    return byModule.get(id)
  }

  for (const s of sessions) {
    const m = ensureMod(s)
    m.cycleKeys.add(s.cycleKey)
    m.sessionCount += 1
    m.retryCount += s.retryCount
    m.flakyRecoveredCount += s.recoveredCount
    m.firstPass += s.firstPass
    m.firstFail += s.firstFail
    m.firstBlocked += s.firstBlocked
    m.firstExecuted += s.firstExecuted
    m.finalPass += s.finalPass
    m.finalFail += s.finalFail
    m.finalBlocked += s.finalBlocked
    m.finalExecuted += s.finalExecuted
    if (s.primaryDurationMs > 0) {
      m.durationSum += s.primaryDurationMs
      m.durationCount += 1
    }
  }

  for (const r of runs) {
    const m = ensureMod(r)
    m.cycleKeys.add(r.cycleKey)
    const c = getRunActualCounts(r)
    m.runCount += 1
    m.rawPass += c.pass
    m.rawFail += c.fail
    m.rawBlocked += c.blocked
    m.rawExecuted += c.executed
  }

  const moduleBreakdown = [...byModule.values()]
    .map((m) => {
      const fRate = calcRate(m.firstPass, m.firstExecuted)
      const finRate = calcRate(m.finalPass, m.finalExecuted)
      const rRate = calcRate(m.rawPass, m.rawExecuted)
      let passCases = m.firstPass
      let failCases = m.firstFail
      let blockedCases = m.firstBlocked
      let executedCases = m.firstExecuted
      let activeRate = fRate
      if (safeMode === 'final') {
        passCases = m.finalPass
        failCases = m.finalFail
        blockedCases = m.finalBlocked
        executedCases = m.finalExecuted
        activeRate = finRate
      } else if (safeMode === 'raw') {
        passCases = m.rawPass
        failCases = m.rawFail
        blockedCases = m.rawBlocked
        executedCases = m.rawExecuted
        activeRate = rRate
      }
      return {
        moduleId: m.moduleId,
        moduleLabel: m.moduleLabel,
        moduleOrder: m.moduleOrder,
        suiteCount: m.cycleKeys.size,
        sessionCount: m.sessionCount,
        runCount: m.runCount,
        retryCount: m.retryCount,
        flakyRecoveredCount: m.flakyRecoveredCount,
        passCases,
        failCases,
        blockedCases,
        executedCases,
        firstRunStabilityRate: fRate,
        finalPassRate: finRate,
        rawStabilityRate: rRate,
        activeStabilityRate: activeRate,
        avgDurationMs: m.durationCount > 0 ? Math.round(m.durationSum / m.durationCount) : 0,
      }
    })
    .sort(
      (a, b) =>
        a.activeStabilityRate - b.activeStabilityRate ||
        b.failCases - a.failCases ||
        a.moduleOrder - b.moduleOrder
    )

  // Per-cycle stability table + 10-session sparkline
  const sessionsByCycle = new Map()
  for (const s of sessions) {
    if (!sessionsByCycle.has(s.cycleKey)) sessionsByCycle.set(s.cycleKey, [])
    sessionsByCycle.get(s.cycleKey).push(s)
  }
  const runsByCycle = new Map()
  for (const r of runs) {
    if (!runsByCycle.has(r.cycleKey)) runsByCycle.set(r.cycleKey, [])
    runsByCycle.get(r.cycleKey).push(r)
  }

  const cycleStability = [...sessionsByCycle.entries()]
    .map(([cycleKey, cSessions]) => {
      // cSessions is already DESC by endedAtMs
      const latest = cSessions[0]
      const cRuns = runsByCycle.get(cycleKey) || []

      let fPass = 0
      let fFail = 0
      let fBlock = 0
      let fExec = 0
      let finPass = 0
      let finFail = 0
      let finBlock = 0
      let finExec = 0
      let retries = 0
      let recovered = 0
      let durSum = 0
      let durCnt = 0

      for (const s of cSessions) {
        fPass += s.firstPass
        fFail += s.firstFail
        fBlock += s.firstBlocked
        fExec += s.firstExecuted
        finPass += s.finalPass
        finFail += s.finalFail
        finBlock += s.finalBlocked
        finExec += s.finalExecuted
        retries += s.retryCount
        recovered += s.recoveredCount
        if (s.primaryDurationMs > 0) {
          durSum += s.primaryDurationMs
          durCnt += 1
        }
      }

      let rPass = 0
      let rFail = 0
      let rBlock = 0
      let rExec = 0
      for (const r of cRuns) {
        const c = getRunActualCounts(r)
        rPass += c.pass
        rFail += c.fail
        rBlock += c.blocked
        rExec += c.executed
      }

      const fRate = calcRate(fPass, fExec)
      const finRate = calcRate(finPass, finExec)
      const rRate = calcRate(rPass, rExec)

      let passCases = fPass
      let failCases = fFail
      let blockedCases = fBlock
      let executedCases = fExec
      let activeRate = fRate
      if (safeMode === 'final') {
        passCases = finPass
        failCases = finFail
        blockedCases = finBlock
        executedCases = finExec
        activeRate = finRate
      } else if (safeMode === 'raw') {
        passCases = rPass
        failCases = rFail
        blockedCases = rBlock
        executedCases = rExec
        activeRate = rRate
      }

      const avgDur = durCnt > 0 ? Math.round(durSum / durCnt) : 0
      const latestDur = latest?.primaryDurationMs || 0
      const durationAlert = avgDur > 0 && latestDur > 30000 && latestDur > avgDur * 1.5

      const recentSessions = cSessions
        .slice(0, 10)
        .reverse()
        .map((s) => ({
          id: s.id,
          runAt: s.endedAt,
          status: s.status,
          firstPass: s.firstPass,
          firstExecuted: s.firstExecuted,
          firstStabilityRate: s.firstStabilityRate,
          finalPass: s.finalPass,
          finalFail: s.finalFail,
          finalBlocked: s.finalBlocked,
          finalExecuted: s.finalExecuted,
          finalPassRate: s.finalPassRate,
          totalCases: s.totalCases,
          retryCount: s.retryCount,
          recoveredCount: s.recoveredCount,
          pipelineId: s.pipelineId,
          durationMs: s.primaryDurationMs,
        }))

      return {
        cycleKey,
        suiteName: latest.suiteName,
        moduleId: latest.moduleId,
        moduleLabel: latest.moduleLabel,
        taskKey: latest.taskKey,
        sprint: latest.sprint,
        totalSessions: cSessions.length,
        totalRuns: cRuns.length,
        retryCount: retries,
        flakyRecoveredCount: recovered,
        passCases,
        failCases,
        blockedCases,
        executedCases,
        latestTotalCases: latest.totalCases,
        latestExecuted: latest.finalExecuted,
        latestNotExecuted: latest.finalNotExecuted,
        executionCoverage: latest.executionCoverage,
        firstRunStabilityRate: fRate,
        finalPassRate: finRate,
        rawStabilityRate: rRate,
        activeStabilityRate: activeRate,
        stabilityRate: activeRate, // backward-compatible alias
        avgPassRate: finRate, // backward-compatible alias
        avgDurationMs: avgDur,
        latestDurationMs: latestDur,
        durationAlert,
        latestRunAt: latest.endedAt,
        latestStatus: latest.status,
        recentSessions,
      }
    })
    .sort(
      (a, b) =>
        a.activeStabilityRate - b.activeStabilityRate ||
        b.failCases - a.failCases ||
        b.flakyRecoveredCount - a.flakyRecoveredCount ||
        b.totalSessions - a.totalSessions
    )

  // Flaky / Broken / Blocked Test Cases Watchlist (Session-aware)
  const tcWatchMap = new Map()

  for (const [cycleKey, cSessionsDesc] of sessionsByCycle.entries()) {
    // Oldest -> newest for timeline & streak computation
    const cSessionsAsc = [...cSessionsDesc].reverse()
    const snapCasesMap = snapshotCasesByCycle.get(cycleKey) || new Map()

    // Collect every TC key that ever failed, blocked, or recovered in any session of this cycle
    const candidateTcs = new Map()
    for (const s of cSessionsAsc) {
      for (const fc of s.finalFailedCases || []) {
        if (fc?.key) {
          candidateTcs.set(fc.key, {
            key: fc.key,
            title: fc.title || fc.key,
            lastReason: fc.reason || candidateTcs.get(fc.key)?.lastReason || '',
            executionId: fc.executionId || candidateTcs.get(fc.key)?.executionId || null,
          })
        }
      }
      for (const rc of s.recoveredCases || []) {
        if (rc?.key) {
          candidateTcs.set(rc.key, {
            key: rc.key,
            title: rc.title || rc.key,
            lastReason: rc.reason || candidateTcs.get(rc.key)?.lastReason || '',
            executionId: candidateTcs.get(rc.key)?.executionId || null,
          })
        }
      }
    }

    const latestSession = cSessionsDesc[0]

    for (const [tcKey, meta] of candidateTcs.entries()) {
      let failSessions = 0
      let blockedSessions = 0
      let recoveredOccurrences = 0
      let passSessions = 0
      let lastFailedAt = null
      let lastReason = meta.lastReason || ''
      const timeline = []

      for (const s of cSessionsAsc) {
        const finalFc = (s.finalFailedCases || []).find((f) => f.key === tcKey)
        const recFc = (s.recoveredCases || []).find((r) => r.key === tcKey)

        if (finalFc) {
          if (finalFc.status === 'Blocked') {
            blockedSessions += 1
            timeline.push({ sessionId: s.id, runAt: s.endedAt, status: 'blocked' })
          } else {
            failSessions += 1
            timeline.push({ sessionId: s.id, runAt: s.endedAt, status: 'fail' })
          }
          if (finalFc.reason) lastReason = finalFc.reason
          lastFailedAt = s.endedAt
        } else if (recFc) {
          recoveredOccurrences += 1
          failSessions += 1 // Failed on first run of session, then recovered on rerun!
          timeline.push({ sessionId: s.id, runAt: s.endedAt, status: 'flaky_pass' })
          if (recFc.reason && !lastReason) lastReason = recFc.reason
          lastFailedAt = s.endedAt
        } else {
          passSessions += 1
          timeline.push({ sessionId: s.id, runAt: s.endedAt, status: 'pass' })
        }
      }

      // Compute consecutive fail streak from the most recent session backwards
      let consecutiveFailStreak = 0
      for (let i = timeline.length - 1; i >= 0; i--) {
        if (timeline[i].status === 'fail') consecutiveFailStreak += 1
        else break
      }

      // Determine current snapshot info (title, executionId, latest reason)
      const snapTc = snapCasesMap.get(tcKey)
      if (!lastReason && snapTc) {
        const failedStep = (snapTc.steps || []).find(
          (st) => st.status === 'Fail' || st.status === 'Blocked'
        )
        lastReason =
          failedStep?.actualResult ||
          (snapTc.status === 'Fail' || snapTc.status === 'Blocked'
            ? String(snapTc.comment || '')
                .replace(/^GMS CI Run [^;]+;\s*/i, '')
                .replace(/^pipeline \d+;\s*/i, '')
                .slice(0, 220)
            : '')
      }

      let issueType = 'flaky'
      if (consecutiveFailStreak >= 2) {
        issueType = 'broken'
      } else if (blockedSessions > 0 && blockedSessions >= failSessions) {
        issueType = 'blocked'
      } else if (recoveredOccurrences > 0) {
        issueType = 'flaky'
      } else if (consecutiveFailStreak === 1 && passSessions === 0) {
        issueType = 'broken'
      } else if (consecutiveFailStreak === 1) {
        issueType = 'broken'
      } else {
        issueType = 'flaky'
      }

      const totalIssues = failSessions + blockedSessions
      const totalCycleSessions = cSessionsAsc.length || 1

      tcWatchMap.set(`${cycleKey}|${tcKey}`, {
        key: tcKey,
        title: snapTc?.title || snapTc?.name || meta.title || tcKey,
        cycleKey,
        suiteName: latestSession.suiteName,
        taskKey: latestSession.taskKey,
        moduleId: latestSession.moduleId,
        moduleLabel: latestSession.moduleLabel,
        sprint: latestSession.sprint,
        issueType,
        failOccurrences: failSessions,
        blockedOccurrences: blockedSessions,
        recoveredOccurrences,
        passOccurrences: passSessions,
        consecutiveFailStreak,
        cycleSessions: totalCycleSessions,
        cycleRuns: totalCycleSessions, // backward-compatible alias
        issueRate: Math.round((totalIssues / totalCycleSessions) * 100),
        lastFailedAt,
        lastReason,
        executionId: snapTc?.executionId || meta.executionId || null,
        currentStatus: snapTc?.status || timeline[timeline.length - 1]?.status || 'Unknown',
        recentStatuses: timeline.slice(-5),
      })
    }
  }

  const issuePriority = { broken: 3, flaky: 2, blocked: 1 }
  const flakyCases = [...tcWatchMap.values()]
    .sort(
      (a, b) =>
        (issuePriority[b.issueType] || 0) - (issuePriority[a.issueType] || 0) ||
        b.consecutiveFailStreak - a.consecutiveFailStreak ||
        b.failOccurrences - a.failOccurrences ||
        b.recoveredOccurrences - a.recoveredOccurrences ||
        b.blockedOccurrences - a.blockedOccurrences
    )
    .slice(0, 30)

  const brokenCasesCount = flakyCases.filter((c) => c.issueType === 'broken').length
  const flakyOnlyCount = flakyCases.filter((c) => c.issueType === 'flaky').length
  const blockedCasesCount = flakyCases.filter((c) => c.issueType === 'blocked').length

  return {
    overview: {
      mode: safeMode,
      targetRate: TARGET_STABILITY_RATE,
      totalSessions: sessions.length,
      totalRuns: runs.length,
      totalRetries,
      stableSessions: safeMode === 'final' ? stableFinalSessions : stableFirstSessions,
      stableFirstSessions,
      stableFinalSessions,
      failedSessions: failedFinalSessions,
      blockedSessions: blockedFinalSessions,
      activePass,
      activeFail,
      activeBlocked,
      activeExecuted,
      activeStabilityRate,
      firstRunPass,
      firstRunFail,
      firstRunBlocked,
      firstRunExecuted,
      firstRunStabilityRate,
      finalPass,
      finalFail,
      finalBlocked,
      finalExecuted,
      finalNotExecuted,
      totalCases: totalCasesAcrossSessions,
      finalPassRate,
      rawPass,
      rawFail,
      rawBlocked,
      rawExecuted,
      rawStabilityRate,
      executionCoverage,
      flakyRecoveredCount,
      flakySessionsCount,
      flakyRate,
      avgDurationMs,
      flakyCount: flakyCases.length,
      brokenCasesCount,
      flakyOnlyCount,
      blockedCasesCount,
      // Backward-compatible aliases
      stabilityRate: activeStabilityRate,
      avgPassRate: finalPassRate,
      stableRuns: stableFirstSessions,
      failedRuns: failedFinalSessions,
      blockedRuns: blockedFinalSessions,
    },
    trend,
    moduleBreakdown,
    cycleStability,
    flakyCases,
  }
}

export function computePeriodDeltas(currentOverview, prevOverview) {
  if (!prevOverview || (prevOverview.activeExecuted || 0) === 0) {
    return null
  }
  const activeStabilityDelta = round1(
    (currentOverview.activeStabilityRate || 0) - (prevOverview.activeStabilityRate || 0)
  )
  const firstRunDelta = round1(
    (currentOverview.firstRunStabilityRate || 0) - (prevOverview.firstRunStabilityRate || 0)
  )
  const finalDelta = round1(
    (currentOverview.finalPassRate || 0) - (prevOverview.finalPassRate || 0)
  )
  const avgDurationDeltaPct =
    prevOverview.avgDurationMs > 0 && currentOverview.avgDurationMs > 0
      ? round1(
          ((currentOverview.avgDurationMs - prevOverview.avgDurationMs) /
            prevOverview.avgDurationMs) *
            100
        )
      : null

  return {
    activeStabilityDelta,
    firstRunDelta,
    finalDelta,
    avgDurationDeltaPct,
    prevActiveStabilityRate: prevOverview.activeStabilityRate,
    prevFirstRunStabilityRate: prevOverview.firstRunStabilityRate,
    prevFinalPassRate: prevOverview.finalPassRate,
    prevTotalSessions: prevOverview.totalSessions,
    prevExecuted: prevOverview.activeExecuted,
  }
}
