// AI services for Task Acceptance: Checklist generation, Bug Sub-task drafting, and Jira Comment drafting
import { randomUUID } from 'node:crypto'
import { getAiConfig } from './release.js'
import { computeCurrentQuarterLabel } from './acceptance-jira.js'

function formatVietnamDate(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(date)
    const d = parts.find((p) => p.type === 'day')?.value || '01'
    const m = parts.find((p) => p.type === 'month')?.value || '01'
    const y = parts.find((p) => p.type === 'year')?.value || '2026'
    return `${d}/${m}/${y}`
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

async function callLlmJson(prompt, systemInstruction = 'You are a Senior QC/QA Lead. Always return valid raw JSON only.') {
  const config = getAiConfig()
  if (!config.hasApiKey) {
    throw new Error('NO_API_KEY')
  }

  let rawOutput = ''

  if (config.provider === 'gemini') {
    const candidateModels = Array.from(new Set([
      config.model,
      'gemini-3.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
    ])).filter(Boolean)

    let response = null
    let lastErr = ''

    for (const mName of candidateModels) {
      try {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent?key=${config.apiKey}`
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemInstruction}\n\n${prompt}` }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        })
        if (res.ok) {
          response = res
          break
        }
        const errBody = await res.text()
        lastErr = `Gemini (${res.status}): ${errBody.slice(0, 220)}`
        if (res.status === 404 || res.status === 503 || res.status === 429) {
          continue
        }
        throw new Error(lastErr)
      } catch (e) {
        lastErr = e.message
      }
    }

    if (!response || !response.ok) {
      throw new Error(lastErr || 'Không thể kết nối Gemini API')
    }

    const resData = await response.json()
    rawOutput = resData.candidates?.[0]?.content?.parts?.[0]?.text || ''
  } else {
    const baseUrl = config.provider === 'deepseek'
      ? 'https://api.deepseek.com/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions'

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model: config.model || (config.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini'),
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`${config.provider} API lỗi (${res.status}): ${errText.slice(0, 220)}`)
    }
    const resData = await res.json()
    rawOutput = resData.choices?.[0]?.message?.content || ''
  }

  const cleaned = String(rawOutput || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  return JSON.parse(cleaned)
}

function normalizeChecklistItem(item, index) {
  const steps = Array.isArray(item.steps)
    ? item.steps.map((s) => String(s || '').trim()).filter(Boolean)
    : String(item.steps || '')
        .split('\n')
        .map((s) => s.replace(/^[-*•#\d.)\s]+/, '').trim())
        .filter(Boolean)

  return {
    id: item.id || randomUUID(),
    code: item.code || `AC-${String(index + 1).padStart(2, '0')}`,
    group: String(item.group || 'Luồng chính (Happy Path)').trim(),
    title: String(item.title || `Hạng mục nghiệm thu #${index + 1}`).trim(),
    precondition: String(item.precondition || '').trim(),
    steps,
    expectedResult: String(item.expectedResult || '').trim(),
    priority: ['P0', 'P1', 'P2'].includes(item.priority) ? item.priority : 'P1',
    testType: ['auto_ui', 'auto_api', 'ci_playwright', 'manual'].includes(item.testType)
      ? item.testType
      : 'auto_ui',
    sourceRef: String(item.sourceRef || 'Jira Description').trim(),
    selected: item.selected !== false,
    status: ['pending', 'pass', 'fail', 'blocked', 'skipped'].includes(item.status)
      ? item.status
      : 'pending',
    actualResult: String(item.actualResult || '').trim(),
    notes: String(item.notes || '').trim(),
    evidenceImages: Array.isArray(item.evidenceImages) ? item.evidenceImages : [],
    apiSpec: item.apiSpec && typeof item.apiSpec === 'object' ? item.apiSpec : null,
    apiResult: item.apiResult && typeof item.apiResult === 'object' ? item.apiResult : null,
    diagnostics: item.diagnostics || null,
  }
}

export function generateFallbackChecklist(cardContext = {}, environment = 'UAT') {
  const items = []
  const outOfScope = []

  // 1. Prefer linked Zephyr test cases if present
  if (Array.isArray(cardContext.zephyrCases) && cardContext.zephyrCases.length > 0) {
    cardContext.zephyrCases.forEach((tc) => {
      const steps = (tc.steps || []).map((s) => s.description).filter(Boolean)
      const expected = (tc.steps || []).map((s) => s.expectedResult).filter(Boolean).join('; ')
      items.push({
        group: 'Zephyr Test Cases đã gắn trên card',
        title: `${tc.key ? `[${tc.key}] ` : ''}${tc.name}`,
        precondition: tc.precondition || `Đăng nhập môi trường ${environment}`,
        steps: steps.length ? steps : [`Thực hiện kịch bản theo Test Case ${tc.key || tc.name}`],
        expectedResult: expected || tc.objective || 'Hoạt động đúng mô tả test case và không phát sinh lỗi.',
        priority: /high|critical/i.test(tc.priority) ? 'P0' : 'P1',
        testType: 'auto_ui',
        sourceRef: `Zephyr ${tc.key || 'TC'}`,
      })
    })
  }

  // 2. Parse QC Scope bullets if present
  if (cardContext.qcScope) {
    const inMatch = cardContext.qcScope.match(/\*?in\s*scope\*?([\s\S]*?)(?=\*?out\s*of\s*scope\*?|$)/i)
    if (inMatch) {
      const lines = inMatch[1]
        .split('\n')
        .map((l) => l.replace(/^[-*•#\d.)\s]+/, '').trim())
        .filter((l) => l.length > 6)
      lines.slice(0, 8).forEach((line) => {
        items.push({
          group: 'Luồng chính (Happy Path)',
          title: line.slice(0, 140),
          precondition: `Đăng nhập tài khoản kiểm thử trên môi trường ${environment}`,
          steps: [`Mở màn hình liên quan đến: ${cardContext.summary}`, `Kiểm tra yêu cầu: ${line}`],
          expectedResult: 'Hệ thống xử lý và hiển thị chính xác theo yêu cầu In Scope.',
          priority: 'P0',
          testType: 'auto_ui',
          sourceRef: 'Comment QC Scope',
        })
      })
    }

    const outMatch = cardContext.qcScope.match(/\*?out\s*of\s*scope\*?([\s\S]*?)$/i)
    if (outMatch) {
      outMatch[1]
        .split('\n')
        .map((l) => l.replace(/^[-*•#\d.)\s]+/, '').trim())
        .filter((l) => l.length > 5)
        .slice(0, 6)
        .forEach((l) => outOfScope.push(l))
    }
  }

  // 3. Fallback from Description bullets or Summary
  if (items.length === 0) {
    const descLines = String(cardContext.description || '')
      .split('\n')
      .map((l) => l.replace(/^[-*•#\d.)\s]+/, '').trim())
      .filter((l) => l.length > 12 && !l.startsWith('http') && !l.startsWith('!'))

    if (descLines.length > 0) {
      descLines.slice(0, 6).forEach((line, idx) => {
        items.push({
          group: idx < 3 ? 'Luồng chính (Happy Path)' : 'Validate & Edge Cases',
          title: line.slice(0, 140),
          precondition: `Môi trường ${environment} sẵn sàng dữ liệu kiểm thử`,
          steps: [`Truy cập chức năng liên quan đến ${cardContext.key}`, `Kiểm tra kịch bản: ${line}`],
          expectedResult: 'Hoạt động đúng nghiệp vụ mô tả trên card, không lỗi console/API.',
          priority: idx === 0 ? 'P0' : 'P1',
          testType: 'auto_ui',
          sourceRef: 'Jira Description',
        })
      })
    } else {
      items.push(
        {
          group: 'Luồng chính (Happy Path)',
          title: `Kiểm tra luồng chính: ${cardContext.summary || cardContext.key}`,
          precondition: `Đăng nhập môi trường ${environment}`,
          steps: ['Mở màn hình chức năng được cập nhật', 'Thực hiện thao tác chính theo mô tả card', 'Kiểm tra dữ liệu lưu và hiển thị sau khi tải lại trang'],
          expectedResult: 'Chức năng hoạt động đúng yêu cầu, dữ liệu đồng bộ chính xác.',
          priority: 'P0',
          testType: 'auto_ui',
          sourceRef: 'Jira Summary',
        },
        {
          group: 'Giao diện & Hiển thị (UI/UX)',
          title: 'Kiểm tra hiển thị UI, thông báo và phản hồi trạng thái',
          precondition: `Đăng nhập môi trường ${environment}`,
          steps: ['Kiểm tra bố cục, nhãn tiếng Việt, định dạng số/tiền/ngày', 'Kiểm tra trạng thái loading, toast thành công và thông báo lỗi'],
          expectedResult: 'Giao diện rõ ràng, không vỡ layout, không xuất hiện lỗi Console hoặc API 4xx/5xx.',
          priority: 'P1',
          testType: 'auto_ui',
          sourceRef: 'Tiêu chuẩn QC',
        },
        {
          group: 'Validate & Edge Cases',
          title: 'Kiểm tra dữ liệu biên, thao tác trùng lặp và phân quyền',
          precondition: `Đăng nhập môi trường ${environment}`,
          steps: ['Thử bỏ trống trường bắt buộc hoặc nhập dữ liệu không hợp lệ', 'Thử nhấn submit liên tục (double click) để kiểm tra chống gọi trùng API'],
          expectedResult: 'Hệ thống validate rõ ràng, không phát sinh dữ liệu rác hoặc lỗi 500.',
          priority: 'P1',
          testType: 'auto_ui',
          sourceRef: 'Tiêu chuẩn QC',
        }
      )
    }
  }

  return {
    checklist: items.map((it, idx) => normalizeChecklistItem(it, idx)),
    outOfScope,
    clarificationNotes: [],
    isFallback: true,
  }
}

export async function generateAcceptanceChecklist({ cardContext, environment = 'UAT', customNotes = '' }) {
  const config = getAiConfig()
  if (!config.hasApiKey) {
    return generateFallbackChecklist(cardContext, environment)
  }

  const zephyrBlock = (cardContext.zephyrCases || []).length > 0
    ? cardContext.zephyrCases
        .slice(0, 15)
        .map((tc) => `- [${tc.key}] ${tc.name} (Objective: ${tc.objective || 'N/A'}; Steps: ${(tc.steps || []).map((s) => s.description).join(' -> ').slice(0, 300)})`)
        .join('\n')
    : 'Không có Zephyr Test Case đính kèm.'

  const discussionsBlock = (cardContext.discussions || []).length > 0
    ? cardContext.discussions.map((d) => `[${d.author}]: ${d.body}`).join('\n---\n')
    : 'Không có thảo luận bổ sung.'

  const subtasksBlock = (cardContext.subtasks || []).length > 0
    ? cardContext.subtasks.map((s) => `- ${s.key} [${s.status}]: ${s.summary}`).join('\n')
    : 'Chưa có subtask.'

  const prompt = `Bạn là Senior QC Lead của hệ thống Vexere (GMS - Quản lý hàng hóa / BMS - Quản lý vé).
Hãy đọc kỹ toàn bộ thông tin thẻ Jira dưới đây và XUẤT DANH SÁCH CÁC MỤC CẦN NGHIỆM THU (Acceptance Checklist) đầy đủ, thực tế, không bỏ sót nghiệp vụ đã chốt trong comment, để chuẩn bị kiểm thử nghiệm thu trên môi trường ${environment}.

=== THÔNG TIN CARD JIRA ===
- Mã Task: ${cardContext.key}
- Tiêu đề: ${cardContext.summary}
- Trạng thái: ${cardContext.status} | Ưu tiên: ${cardContext.priority} | Components: ${(cardContext.components || []).join(', ') || 'N/A'}
- Mô tả (Description):
"""
${String(cardContext.description || '(Trống)').slice(0, 4500)}
"""
- QC Scope trích từ Comments:
"""
${cardContext.qcScope || '(Chưa có)'}
"""
- Thảo luận chốt nghiệp vụ trong Comments:
"""
${discussionsBlock.slice(0, 3000)}
"""
- Zephyr Test Cases gắn sẵn:
${zephyrBlock}
- Sub-tasks / Bugs hiện có:
${subtasksBlock}
${customNotes ? `- Ghi chú / Yêu cầu bổ sung từ QC:\n"""\n${customNotes}\n"""` : ''}

=== QUY TẮC XUẤT CHECKLIST ===
1. Bám sát 100% mô tả card, QC Scope, các comment chốt nghiệp vụ mới nhất (ưu tiên quyết định chốt sau cùng nếu có mâu thuẫn với description cũ) và Zephyr Test Cases.
2. Chia thành các nhóm hợp lý:
   - "Luồng chính (Happy Path)"
   - "Giao diện & Hiển thị (UI/UX)"
   - "Validate & Edge Cases"
   - "Tích hợp & Regression liên quan"
3. Mỗi hạng mục phải cụ thể, có thể kiểm thử được ngay (tránh chung chung):
   - "title": Ngắn gọn, rõ ý (dưới 120 ký tự).
   - "precondition": Điều kiện dữ liệu/tài khoản cần có.
   - "steps": Mảng 2-5 bước thao tác tuần tự rõ ràng.
   - "expectedResult": Kết quả mong đợi cụ thể, dễ xác minh Pass/Fail.
   - "priority": "P0" (chặn luồng/core), "P1" (quan trọng), "P2" (nhỏ/edge case).
   - "testType": "auto_ui" (test giao diện Web bằng Playwright), "auto_api" (kiểm tra API/Network), "manual" (mẫu in phần cứng, SMS, app mobile, mắt thường).
   - "sourceRef": Trích dẫn nguồn gốc (VD: "Description", "Comment chốt PO", "Zephyr GMS-T123", "Ghi chú QC").
4. Tạo khoảng 5 đến 14 hạng mục tinh gọn, phủ đủ nghiệp vụ, không trùng lặp.
5. Nếu có nội dung nằm ngoài phạm vi (Out of Scope), đưa vào mảng "outOfScope".
6. Nếu phát hiện điểm nghiệp vụ còn mơ hồ / mâu thuẫn cần làm rõ với PO/Dev (Clear Doc), đưa vào mảng "clarificationNotes".

TRẢ VỀ ĐÚNG ĐỊNH DẠNG JSON THUẦN:
{
  "checklist": [
    {
      "group": "Luồng chính (Happy Path)",
      "title": "...",
      "precondition": "...",
      "steps": ["Bước 1...", "Bước 2..."],
      "expectedResult": "...",
      "priority": "P0",
      "testType": "auto_ui",
      "sourceRef": "Description"
    }
  ],
  "outOfScope": ["..."],
  "clarificationNotes": ["..."]
}`

  try {
    const parsed = await callLlmJson(prompt)
    const rawList = Array.isArray(parsed?.checklist) ? parsed.checklist : []
    if (rawList.length === 0) {
      return generateFallbackChecklist(cardContext, environment)
    }

    return {
      checklist: rawList.map((it, idx) => normalizeChecklistItem(it, idx)),
      outOfScope: Array.isArray(parsed.outOfScope) ? parsed.outOfScope.map(String).filter(Boolean) : [],
      clarificationNotes: Array.isArray(parsed.clarificationNotes) ? parsed.clarificationNotes.map(String).filter(Boolean) : [],
      isFallback: false,
    }
  } catch (err) {
    console.warn('[Acceptance AI] Lỗi sinh checklist, dùng fallback:', err.message)
    const fb = generateFallbackChecklist(cardContext, environment)
    return { ...fb, aiWarning: err.message }
  }
}

function buildFallbackBugDraft(session, item) {
  const card = session.jiraSnapshot || {}
  const env = session.environment || 'UAT'
  const moduleHint = (card.components && card.components[0]) || 'GMS'
  const stepsText = (item.steps || []).length > 0
    ? item.steps.map((s) => `# ${s}`).join('\n')
    : `# Truy cập chức năng liên quan đến ${session.issueKey}\n# Thực hiện kiểm tra mục: ${item.title}`

  const diagText = item.diagnostics?.summary ? `\nLog kỹ thuật: ${item.diagnostics.summary}` : ''
  const actual = item.actualResult || item.notes || 'Kết quả thực tế không khớp với kết quả mong đợi trong quá trình nghiệm thu.'
  const expected = item.expectedResult || 'Hệ thống hoạt động đúng theo yêu cầu nghiệp vụ.'

  const apiEvidenceParts = []
  if (item.apiResult) {
    const ar = item.apiResult
    apiEvidenceParts.push(
      `Endpoint: \`${ar.method} ${ar.resolvedUrl}\` → HTTP *${ar.status}* (${ar.durationMs}ms)`
    )
    if (ar.curlCommand) {
      apiEvidenceParts.push(`*cURL tái hiện:*\n{code:bash}\n${ar.curlCommand}\n{code}`)
    }
    if (ar.responseBody) {
      apiEvidenceParts.push(`*Response thực tế:*\n{code:json}\n${String(ar.responseBody).slice(0, 1500)}\n{code}`)
    }
  }

  const description = [
    '📌 Summary',
    `${item.title} bị lỗi khi nghiệm thu task ${session.issueKey}.`,
    '',
    `Môi trường: ${env}`,
    '',
    '🔁 Steps to Reproduce',
    stepsText,
    '',
    '❌ Actual Result',
    `${actual}${diagText}`,
    ...(apiEvidenceParts.length > 0 ? ['', ...apiEvidenceParts] : []),
    '',
    '✅ Expected Result',
    expected,
    '',
    '📎 Attachment',
    (item.evidenceImages || []).length > 0
      ? 'Đính kèm ảnh chụp màn hình lỗi ghi nhận trong quá trình nghiệm thu.'
      : item.apiResult
        ? 'Đã đính kèm cURL và JSON response thực tế ở mục Actual Result.'
        : '(Chưa đính kèm ảnh — có thể dán thêm ảnh trước khi duyệt)',
  ].join('\n')

  const priority = item.priority === 'P0' ? 'High' : item.priority === 'P2' ? 'Low' : 'Medium'
  const severity = item.priority === 'P0' ? 'Major' : item.priority === 'P2' ? 'Minor' : 'Moderate'

  return {
    id: randomUUID(),
    sessionId: session.id,
    issueKey: session.issueKey,
    status: 'draft',
    selected: true,
    sourceItemIds: [item.id],
    summary: `[BUG] [${moduleHint}] ${item.title}`.slice(0, 140),
    description,
    priority,
    severity,
    environment: env,
    assigneeName: card.assigneeUsername || '',
    assigneeDisplay: card.assignee || '',
    labels: [computeCurrentQuarterLabel()],
    attachments: (item.evidenceImages || []).map((img, idx) => ({
      filename: img.filename || `${session.issueKey}-${item.code || 'bug'}-${idx + 1}.png`,
      mimeType: img.mimeType || 'image/png',
      dataUrl: img.dataUrl,
      caption: img.caption || item.title,
    })),
    jiraBugKey: '',
    jiraBugUrl: '',
    errorMsg: '',
  }
}

export async function generateBugDraftsFromFailures(session, failedItems = []) {
  if (!Array.isArray(failedItems) || failedItems.length === 0) {
    return { drafts: [], isFallback: false }
  }

  const card = session.jiraSnapshot || {}
  const env = session.environment || 'UAT'
  const config = getAiConfig()

  if (!config.hasApiKey) {
    return {
      drafts: failedItems.map((item) => buildFallbackBugDraft(session, item)),
      isFallback: true,
    }
  }

  const itemsBlock = failedItems.map((it) => ({
    id: it.id,
    code: it.code,
    group: it.group,
    title: it.title,
    precondition: it.precondition,
    steps: it.steps,
    expectedResult: it.expectedResult,
    actualResult: it.actualResult || it.notes || 'Không đạt kỳ vọng',
    priority: it.priority,
    diagnostics: it.diagnostics || null,
    apiResult: it.apiResult
      ? {
          method: it.apiResult.method,
          resolvedUrl: it.apiResult.resolvedUrl,
          status: it.apiResult.status,
          durationMs: it.apiResult.durationMs,
          requestBody: it.apiResult.requestBody,
          responseBody: String(it.apiResult.responseBody || '').slice(0, 1200),
          failedAssertions: (it.apiResult.assertionResults || []).filter((a) => !a.passed),
          curlCommand: it.apiResult.curlCommand,
        }
      : null,
  }))

  const prompt = `Bạn là Senior QC Lead. Dựa trên các hạng mục nghiệm thu bị FAIL của card Jira ${session.issueKey} ("${session.summary}") trên môi trường ${env}, hãy soạn danh sách **Bug Sub-task Draft** chuẩn form của team Vexere để QC duyệt trước khi log lên Jira.

DỮ LIỆU CÁC MỤC FAIL:
${JSON.stringify(itemsBlock, null, 2)}

QUY TẮC SOẠN BUG SUB-TASK:
1. Nếu 2 hay nhiều mục fail có cùng nguyên nhân gốc (VD cùng lỗi 1 API/1 màn hình), hãy gộp thành 1 bug hợp lý và ghi cả các id vào "sourceItemIds". Nếu khác nguyên nhân, tách thành từng bug riêng.
2. "summary": Bắt buộc theo định dạng: "[BUG] [<Tên màn hình/chức năng>] <Mô tả ngắn gọn lỗi>" (dưới 120 ký tự).
3. "description": Viết bằng Jira Wiki Markup đúng mẫu sau:
📌 Summary
<1-2 câu tóm tắt ngắn gọn hiện tượng lỗi>

Môi trường: ${env}

🔁 Steps to Reproduce
# Bước 1...
# Bước 2...

❌ Actual Result
<Mô tả rõ lỗi thực tế + mã lỗi API/Console nếu có. Nếu có apiResult, hãy nhúng nguyên đoạn cURL tái hiện bằng {code:bash}...{code} và Response JSON lỗi bằng {code:json}...{code}>

✅ Expected Result
<Kết quả mong đợi đúng nghiệp vụ>

📎 Attachment
<Mô tả ngắn ảnh/evidence đính kèm>
4. "priority": Một trong ["Critical", "High", "Medium", "Low"].
5. "severity": Một trong ["Critical", "Major", "Moderate", "Minor", "Low", "None"].

TRẢ VỀ JSON THUẦN:
{
  "bugs": [
    {
      "sourceItemIds": ["id1"],
      "summary": "[BUG] [...] ...",
      "description": "...",
      "priority": "Medium",
      "severity": "Major"
    }
  ]
}`

  try {
    const parsed = await callLlmJson(prompt)
    const rawBugs = Array.isArray(parsed?.bugs) ? parsed.bugs : []
    if (rawBugs.length === 0) {
      return {
        drafts: failedItems.map((item) => buildFallbackBugDraft(session, item)),
        isFallback: true,
      }
    }

    const itemMap = new Map(failedItems.map((i) => [i.id, i]))
    const drafts = rawBugs.map((b, idx) => {
      const sourceIds = Array.isArray(b.sourceItemIds) && b.sourceItemIds.length > 0
        ? b.sourceItemIds
        : [failedItems[Math.min(idx, failedItems.length - 1)].id]
      const attachments = []
      sourceIds.forEach((sid) => {
        const src = itemMap.get(sid)
        if (src && Array.isArray(src.evidenceImages)) {
          src.evidenceImages.forEach((img, i) => {
            attachments.push({
              filename: img.filename || `${session.issueKey}-${src.code || 'bug'}-${i + 1}.png`,
              mimeType: img.mimeType || 'image/png',
              dataUrl: img.dataUrl,
              caption: img.caption || src.title,
            })
          })
        }
      })

      return {
        id: randomUUID(),
        sessionId: session.id,
        issueKey: session.issueKey,
        status: 'draft',
        selected: true,
        sourceItemIds: sourceIds,
        summary: String(b.summary || `[BUG] Lỗi nghiệm thu ${session.issueKey}`).trim(),
        description: String(b.description || '').trim(),
        priority: ['Critical', 'High', 'Medium', 'Low'].includes(b.priority) ? b.priority : 'Medium',
        severity: ['Critical', 'Major', 'Moderate', 'Minor', 'Low', 'None'].includes(b.severity) ? b.severity : 'Minor',
        environment: env,
        assigneeName: card.assigneeUsername || '',
        assigneeDisplay: card.assignee || '',
        labels: [computeCurrentQuarterLabel()],
        attachments,
        jiraBugKey: '',
        jiraBugUrl: '',
        errorMsg: '',
      }
    })

    return { drafts, isFallback: false }
  } catch (err) {
    console.warn('[Acceptance AI] Lỗi soạn draft bug, dùng fallback:', err.message)
    return {
      drafts: failedItems.map((item) => buildFallbackBugDraft(session, item)),
      isFallback: true,
      aiWarning: err.message,
    }
  }
}

export function buildAcceptanceCommentDraft(session, bugDrafts = [], commentType = 'acceptance_result') {
  const todayVn = formatVietnamDate(new Date())
  const env = session.environment || 'UAT'
  const round = Number(session.roundNumber) || 1
  const items = (session.checklist || []).filter((i) => i.selected !== false)

  const passCount = items.filter((i) => i.status === 'pass').length
  const failCount = items.filter((i) => i.status === 'fail').length
  const blockedCount = items.filter((i) => i.status === 'blocked').length
  const pendingCount = items.filter((i) => !i.status || i.status === 'pending').length
  const totalCount = items.length

  const loggedBugs = (bugDrafts || []).filter((b) => b.status === 'logged' && b.jiraBugKey)
  const pendingDraftBugs = (bugDrafts || []).filter((b) => b.status === 'draft' && b.selected)

  if (commentType === 'bug_notification') {
    const lines = [
      `*Thông báo Bug phát sinh khi nghiệm thu ${session.issueKey} (Vòng ${round}) – Môi trường ${env} (${todayVn})*`,
      '',
      `Trong quá trình nghiệm thu trên môi trường *${env}*, QC ghi nhận *${loggedBugs.length}* bug sub-task cần xử lý:`,
    ]
    for (const b of loggedBugs) {
      lines.push(`* [${b.jiraBugKey}|${b.jiraBugUrl}] (${b.priority} / ${b.severity}) — ${b.summary}`)
    }
    if (session.jiraSnapshot?.assignee) {
      lines.push('')
      lines.push(`Nhờ anh/chị Dev (${session.jiraSnapshot.assignee}) kiểm tra và hỗ trợ fix để QC re-test lại ạ.`)
    }
    return lines.join('\n')
  }

  let verdictText = 'CHƯA HOÀN TẤT NGHIỆM THU'
  if (totalCount > 0 && failCount === 0 && blockedCount === 0 && pendingCount === 0) {
    verdictText = 'ĐẠT NGHIỆM THU (PASS 100%)'
  } else if (failCount > 0) {
    verdictText = `CHƯA ĐẠT NGHIỆM THU (FAIL – ${failCount} hạng mục lỗi)`
  } else if (blockedCount > 0) {
    verdictText = `TẠM DỪNG / CÓ HẠNG MỤC BLOCKED (${blockedCount} mục)`
  }

  const lines = [
    `*Kết quả Nghiệm thu Task ${session.issueKey} (Vòng ${round}) – Môi trường ${env} (${todayVn})*`,
    '',
    `*Kết luận:* *${verdictText}*`,
    `*Tổng kết:* ${passCount}/${totalCount} PASS | ${failCount} FAIL | ${blockedCount} BLOCKED${pendingCount > 0 ? ` | ${pendingCount} CHƯA TEST` : ''}`,
    '',
    '*Chi tiết các hạng mục nghiệm thu:*',
    '|| STT || Hạng mục nghiệm thu || Kết quả || Ghi chú / Thực tế ||',
  ]

  items.forEach((item, idx) => {
    const statusMap = {
      pass: '(/) PASS',
      fail: '(x) FAIL',
      blocked: '(!) BLOCKED',
      skipped: '(-) SKIPPED',
      pending: '(?) CHƯA TEST',
    }
    const statusLabel = statusMap[item.status] || '(?) CHƯA TEST'
    const safeTitle = String(item.title || '').replace(/\|/g, '/').replace(/\n/g, ' ')
    const noteText = String(item.actualResult || item.notes || (item.status === 'pass' ? 'Đạt yêu cầu' : '—'))
      .replace(/\|/g, '/')
      .replace(/\n/g, ' ')
      .slice(0, 220)
    lines.push(`| ${idx + 1} | ${safeTitle} | ${statusLabel} | ${noteText} |`)
  })

  if (loggedBugs.length > 0) {
    lines.push('')
    lines.push('*Bug Sub-task đã log trong vòng nghiệm thu này:*')
    for (const b of loggedBugs) {
      lines.push(`* [${b.jiraBugKey}|${b.jiraBugUrl}] (${b.priority}) — ${b.summary}`)
    }
  } else if (pendingDraftBugs.length > 0) {
    lines.push('')
    lines.push(`*Lưu ý:* Có ${pendingDraftBugs.length} bug draft đang chờ duyệt log lên Jira.`)
  }

  const outOfScope = session.jiraSnapshot?.outOfScope || []
  if (Array.isArray(outOfScope) && outOfScope.length > 0) {
    lines.push('')
    lines.push('*Ngoài phạm vi nghiệm thu (Out of scope):*')
    outOfScope.slice(0, 4).forEach((o) => lines.push(`* ${o}`))
  }

  return lines.join('\n')
}

/**
 * Multimodal AI Playwright Step Planner (v2 — Set-of-Mark Vision + Multi-Action Batching + Domain Context):
 * Inspects SoM-annotated screenshot + Modal-first Label-aware DOM snapshot + failed API/console diagnostics
 * and returns either 1..4 batched Playwright actions or a final verdict (pass / fail / blocked).
 */
export async function planNextPlaywrightAction({
  session,
  item,
  stepIndex,
  maxSteps,
  pageSnapshot,
  history = [],
  diagnostics = {},
  screenshotBase64 = '',
  safeMode = false,
  envProfile = {},
  aiMode = 'fast',
  testDataHint = '',
}) {
  const config = getAiConfig()
  if (!config.hasApiKey) {
    throw new Error('NO_API_KEY')
  }

  const historyText = history.length > 0
    ? history
        .slice(-14)
        .map((h, i) => `  ${i + 1}. [${h.action}${h.ref ? ' ' + h.ref : ''}${h.value ? '="' + h.value + '"' : ''}] ${h.reason || ''} -> ${h.outcome || 'OK'}`)
        .join('\n')
    : '  (Chưa thực hiện bước nào)'

  const failedApis = (diagnostics.failedRequests || []).slice(-8)
  const consoleErrs = (diagnostics.consoleErrors || []).slice(-6)
  const diagBlock = [
    failedApis.length > 0
      ? `API lỗi (4xx/5xx):\n${failedApis.map((r) => `  - ${r.method} ${r.status} ${r.url} ${r.snippet ? `| ${r.snippet}` : ''}`).join('\n')}`
      : 'API lỗi: Không có',
    consoleErrs.length > 0
      ? `Console/Page Errors:\n${consoleErrs.map((e) => `  - ${e}`).join('\n')}`
      : 'Console Errors: Không có',
  ].join('\n')

  const alertsText = (pageSnapshot.alerts || []).length > 0
    ? `Thông báo / Toast / Modal đang mở:\n${pageSnapshot.alerts.map((a) => `  - ${a}`).join('\n')}`
    : ''

  const elementsText = (pageSnapshot.elements || [])
    .slice(0, 160)
    .map((el) => {
      const zoneTag = el.zone && el.zone !== 'MAIN' ? `{${el.zone}}` : ''
      const attrs = [
        zoneTag,
        el.role || el.tag,
        el.label ? `label="${el.label}"` : '',
        el.text ? `"${el.text}"` : '',
        el.placeholder ? `placeholder="${el.placeholder}"` : '',
        el.ariaLabel && el.ariaLabel !== el.label ? `aria="${el.ariaLabel}"` : '',
        el.value ? `val="${el.value}"` : '',
        el.checked ? '[CHECKED]' : '',
        el.disabled ? '[DISABLED]' : '',
      ].filter(Boolean)
      return `  [${el.ref}] ${attrs.join(' ')}`
    })
    .join('\n')

  const card = session.jiraSnapshot || {}
  const jiraContextSnippet = [
    card.qcScope ? `QC Scope: ${String(card.qcScope).slice(0, 600)}` : '',
    card.description ? `Mô tả card (tóm tắt): ${String(card.description).slice(0, 700)}` : '',
  ].filter(Boolean).join('\n')

  const domainHints = [
    envProfile.notes ? `Ghi chú môi trường ${session.environment}: ${envProfile.notes}` : '',
    envProfile.secondaryUrl ? `URL hệ thống phụ (BMS/khác): ${envProfile.secondaryUrl}` : '',
    testDataHint ? `Dữ liệu mẫu / Gợi ý của QC cho phiên này: ${testDataHint}` : '',
  ].filter(Boolean).join('\n')

  const prompt = `Bạn là Senior QA Automation Engineer điều khiển trình duyệt Playwright thực tế để nghiệm thu 1 hạng mục của card Jira ${session.issueKey} (${session.summary}) trên môi trường ${session.environment}.

QUAN TRỌNG VỀ ẢNH CHỤP (SET-OF-MARK):
Trên ảnh chụp đính kèm, MỖI phần tử tương tác đã được gắn trực tiếp nhãn số [e1], [e2], [e15]... ngay góc trên-trái của nó (màu xanh dương = nút/link, xanh lá = ô nhập/dropdown, tím = phần tử trong Modal/Popup).
Hãy đối chiếu TRỰC TIẾP nhãn số trên ảnh với danh sách phần tử bên dưới để chọn đúng mã "ref", KHÔNG đoán mò!

=== HẠNG MỤC ĐANG NGHIỆM THU (${item.code}) ===
- Tiêu đề: ${item.title}
- Điều kiện tiên quyết: ${item.precondition || 'N/A'}
- Các bước dự kiến:
${(item.steps || []).map((s, i) => `  ${i + 1}. ${s}`).join('\n') || '  (Xem tiêu đề)'}
- Kết quả mong đợi (Expected Result): ${item.expectedResult}
- Chế độ An toàn Production (Safe Mode): ${safeMode ? 'BẬT — TUYỆT ĐỐI KHÔNG bấm nút tạo/sửa/xóa/hủy dữ liệu thật. Nếu hạng mục bắt buộc thay đổi dữ liệu Production thì finish với verdict="blocked".' : 'Tắt (được phép thao tác kiểm thử trên môi trường test).'}
${domainHints ? `\n=== GỢI Ý DỮ LIỆU & MÔI TRƯỜNG ===\n${domainHints}` : ''}
${jiraContextSnippet ? `\n=== NGỮ CẢNH CARD JIRA ===\n${jiraContextSnippet}` : ''}

=== TRẠNG THÁI TRANG HIỆN TẠI (Lượt ${stepIndex}/${maxSteps}) ===
- URL hiện tại: ${pageSnapshot.url || '(chưa mở trang)'}
- Tiêu đề trang: ${pageSnapshot.title || ''}
${alertsText ? `${alertsText}\n` : ''}- Nội dung văn bản hiển thị (rút gọn):
"""
${String(pageSnapshot.textExcerpt || '').slice(0, 2400)}
"""
- Phần tử tương tác có sẵn (đã ưu tiên {MODAL}/{DROPDOWN} lên đầu):
${elementsText || '  (Không thấy phần tử tương tác)'}

=== DIAGNOSTICS (NETWORK & CONSOLE) ===
${diagBlock}

=== CÁC THAO TÁC ĐÃ THỰC HIỆN ===
${historyText}

=== QUY TẮC THAO TÁC THÔNG MINH & NHANH ===
1. **GỘP CHUỖI THAO TÁC (MULTI-ACTION BATCHING):**
   - Nếu trên màn hình hiện tại đã nhìn rõ sẵn 2-4 bước liên tiếp trên cùng 1 form (VD: nhập Mã đơn vào [e5] -> nhập 4 số SĐT vào [e6] -> bấm nút Tra cứu [e7]), HÃY trả về mảng "actions" gồm cả 3 bước đó trong 1 lượt để chạy nhanh gấp 3 lần!
   - DỪNG mảng "actions" ngay sau thao tác nào làm mở Dropdown, mở Modal, hoặc gọi API/đổi trang (để lượt sau nhìn thấy DOM mới).
2. **ANT DESIGN DROPDOWN / SELECT:**
   - Nếu là dropdown Ant Design ({MAIN} ant-select / combobox), dùng action "select" với "ref" và "value" (text hiển thị của option), HOẶC "click" vào nó để mở danh sách {DROPDOWN} ở lượt sau.
3. **CÁC LOẠI ACTION HỢP LỆ:**
   - "navigate": { "action": "navigate", "url": "https://...", "reason": "..." }
   - "click": { "action": "click", "ref": "e12", "reason": "..." }
   - "fill": { "action": "fill", "ref": "e14", "value": "...", "clearFirst": true, "reason": "..." }
   - "select": { "action": "select", "ref": "e15", "value": "Tên option cần chọn", "reason": "..." }
   - "press": { "action": "press", "key": "Enter" | "Escape" | "Tab", "reason": "..." }
   - "hover": { "action": "hover", "ref": "e12", "reason": "..." }
   - "scroll": { "action": "scroll", "direction": "down" | "up", "amount": 500, "reason": "..." }
   - "wait": { "action": "wait", "ms": 1500, "reason": "..." }
   - "finish": KẾT THÚC kiểm thử khi đã xác minh chắc chắn PASS / FAIL / BLOCKED.
4. **CHỐNG KẾT LUẬN VỘI / SAI:**
   - Nếu thấy màn hình yêu cầu đăng nhập (Login/OTP), lập tức finish với verdict="blocked".
   - KHÔNG kết luận PASS khi chưa thực sự nhìn thấy bằng chứng khớp Expected Result trên UI.
   - KHÔNG lặp lại cùng 1 thao tác thất bại quá 2 lần — hãy thử cách khác (scroll, đổi menu, gõ vào ô search, hoặc finish blocked nếu thiếu dữ liệu mẫu).
   - Nếu đây là lượt cuối (${stepIndex >= maxSteps}), BẮT BUỘC trả về "done": true kèm "verdict" và "actualResult" trung thực.

TRẢ VỀ ĐÚNG JSON THUẦN (không markdown fence):
- Khi cần thao tác tiếp (1 đến 4 bước):
{
  "done": false,
  "actions": [
    { "action": "fill", "ref": "e5", "value": "1234", "clearFirst": true, "reason": "Nhập mã đơn hàng" },
    { "action": "click", "ref": "e8", "reason": "Bấm nút Tra cứu" }
  ]
}
- Khi đã xong và kết luận:
{
  "done": true,
  "verdict": "pass" | "fail" | "blocked",
  "actualResult": "Mô tả rõ bằng chứng thực tế trên UI và API/Console (nếu có)"
}`

  let rawOutput = ''

  if (config.provider === 'gemini') {
    const candidateModels = aiMode === 'smart'
      ? Array.from(new Set([config.model, 'gemini-3.5-flash', 'gemini-3.5-flash-lite'])).filter(Boolean)
      : Array.from(new Set(['gemini-3.5-flash-lite', config.model, 'gemini-3.5-flash'])).filter(Boolean)
    const timeoutMs = aiMode === 'smart' ? 35000 : 18000

    const parts = [{ text: prompt }]
    if (screenshotBase64) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: screenshotBase64,
        },
      })
    }

    let response = null
    let lastErr = ''
    for (const mName of candidateModels) {
      try {
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent?key=${config.apiKey}`
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        })
        if (res.ok) {
          response = res
          break
        }
        const errBody = await res.text()
        lastErr = `Gemini (${res.status}): ${errBody.slice(0, 200)}`
        if (res.status === 404 || res.status === 503 || res.status === 429) continue
        throw new Error(lastErr)
      } catch (e) {
        lastErr = e.message
      }
    }
    if (!response || !response.ok) {
      throw new Error(lastErr || 'Không thể gọi Gemini Vision Planner')
    }
    const resData = await response.json()
    rawOutput = resData.candidates?.[0]?.content?.parts?.[0]?.text || ''
  } else {
    const baseUrl = config.provider === 'deepseek'
      ? 'https://api.deepseek.com/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions'

    const userContent = config.provider === 'openai' && screenshotBase64
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${screenshotBase64}`, detail: aiMode === 'smart' ? 'high' : 'low' } },
        ]
      : prompt

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: AbortSignal.timeout(35000),
      body: JSON.stringify({
        model: config.model || (config.provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini'),
        messages: [
          { role: 'system', content: 'You are an expert Playwright QA automation agent. Always output strict JSON.' },
          { role: 'user', content: userContent },
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' },
      }),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`${config.provider} API lỗi (${res.status}): ${errText.slice(0, 200)}`)
    }
    const resData = await res.json()
    rawOutput = resData.choices?.[0]?.message?.content || ''
  }

  const cleaned = String(rawOutput || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  const parsed = JSON.parse(cleaned)

  const normalizeAction = (a = {}) => ({
    action: String(a.action || 'wait').toLowerCase(),
    ref: String(a.ref || '').trim(),
    url: String(a.url || '').trim(),
    value: a.value !== undefined && a.value !== null ? String(a.value) : '',
    clearFirst: a.clearFirst !== false,
    key: String(a.key || 'Enter').trim(),
    direction: a.direction === 'up' ? 'up' : 'down',
    ms: Math.min(Math.max(Number(a.ms) || 1200, 300), 5000),
    reason: String(a.reason || '').trim(),
  })

  // Support both new batched format (`done` + `actions[]`) and legacy single-action format (`action === 'finish'`)
  if (parsed.done === true || String(parsed.action || '').toLowerCase() === 'finish') {
    return {
      done: true,
      verdict: ['pass', 'fail', 'blocked'].includes(parsed.verdict) ? parsed.verdict : 'blocked',
      actualResult: String(parsed.actualResult || parsed.reason || '').trim(),
      actions: [],
    }
  }

  let actions = []
  if (Array.isArray(parsed.actions) && parsed.actions.length > 0) {
    actions = parsed.actions.slice(0, 4).map(normalizeAction)
  } else if (parsed.action) {
    actions = [normalizeAction(parsed)]
  }

  if (actions.length === 0) {
    return {
      done: true,
      verdict: 'blocked',
      actualResult: String(parsed.actualResult || parsed.reason || 'AI không trả về thao tác tiếp theo.').trim(),
      actions: [],
    }
  }

  return {
    done: false,
    actions,
    verdict: 'blocked',
    actualResult: '',
  }
}

/**
 * Generate ready-to-run BE/API Acceptance Test Cases (with `apiSpec`) from Jira Card + optional pasted cURL / contract notes.
 * Execution of these API cases afterwards costs 0 AI calls!
 */
export async function generateApiAcceptanceCases({
  session,
  curlParsed = null,
  rawCurl = '',
  contractNotes = '',
  apiBaseUrl = '',
}) {
  const card = session.jiraSnapshot || {}
  const env = session.environment || 'UAT'
  const existingCount = (session.checklist || []).length

  const buildFallbackFromCurl = () => {
    const items = []
    if (curlParsed?.url) {
      items.push({
        group: 'BE / API — Happy Path',
        title: `[API] ${curlParsed.method} ${curlParsed.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 80)} — Thành công (2xx)`,
        precondition: `Có phiên đăng nhập hợp lệ trên môi trường ${env}`,
        steps: [`Gửi request ${curlParsed.method} tới ${curlParsed.url}`, 'Kiểm tra HTTP Status 200/201 và cấu trúc JSON trả về'],
        expectedResult: 'API trả về HTTP 200/201 với dữ liệu hợp lệ, không phát sinh lỗi server.',
        priority: 'P0',
        testType: 'auto_api',
        sourceRef: 'cURL nhập vào',
        apiSpec: {
          method: curlParsed.method,
          url: curlParsed.url,
          headers: curlParsed.headers || {},
          body: curlParsed.body ?? null,
          expectedStatus: [200, 201],
          maxResponseMs: 5000,
          assertions: [],
        },
      })
      items.push({
        group: 'BE / API — Bảo mật & Phân quyền',
        title: `[API] ${curlParsed.method} không có Auth Token — Trả về 401/403`,
        precondition: 'Gửi request không đính kèm Authorization / Cookie',
        steps: [`Gửi ${curlParsed.method} ${curlParsed.url} không kèm Auth`],
        expectedResult: 'API từ chối truy cập với mã 401 hoặc 403.',
        priority: 'P0',
        testType: 'auto_api',
        sourceRef: 'Chuẩn bảo mật BE',
        apiSpec: {
          method: curlParsed.method,
          url: curlParsed.url,
          headers: {},
          body: curlParsed.body ?? null,
          noAuth: true,
          expectedStatus: [401, 403],
          assertions: [],
        },
      })
      if (curlParsed.body && typeof curlParsed.body === 'object' && !Array.isArray(curlParsed.body)) {
        items.push({
          group: 'BE / API — Validate & Edge Cases',
          title: `[API] ${curlParsed.method} gửi body rỗng {} — Validate trả 400/422`,
          precondition: `Có phiên đăng nhập hợp lệ trên ${env}`,
          steps: [`Gửi ${curlParsed.method} tới ${curlParsed.url} với body {}`],
          expectedResult: 'API validate và trả lỗi 400 hoặc 422 rõ ràng, không trả 500.',
          priority: 'P1',
          testType: 'auto_api',
          sourceRef: 'Chuẩn validate BE',
          apiSpec: {
            method: curlParsed.method,
            url: curlParsed.url,
            headers: curlParsed.headers || {},
            body: {},
            expectedStatus: [400, 422],
            assertions: [],
          },
        })
      }
    } else {
      items.push({
        group: 'BE / API — Kiểm thử Endpoint',
        title: `[API] Kiểm tra endpoint chính của ${session.issueKey}`,
        precondition: `Cấu hình API Base URL cho môi trường ${env}`,
        steps: ['Điền Endpoint, Method, Body mẫu vào mục API này rồi bấm Chạy API'],
        expectedResult: 'API trả HTTP 200 và dữ liệu khớp contract.',
        priority: 'P0',
        testType: 'auto_api',
        sourceRef: 'Mẫu BE/API',
        apiSpec: {
          method: 'GET',
          url: apiBaseUrl ? `${apiBaseUrl.replace(/\/$/, '')}/` : '/api/health',
          headers: {},
          body: null,
          expectedStatus: [200],
          assertions: [],
        },
      })
    }

    return {
      cases: items.map((it, i) => normalizeChecklistItem({ ...it, code: `API-${String(existingCount + i + 1).padStart(2, '0')}` }, existingCount + i)),
      isFallback: true,
    }
  }

  const config = getAiConfig()
  if (!config.hasApiKey) {
    return buildFallbackFromCurl()
  }

  const prompt = `Bạn là Senior Backend QA / API Test Engineer. Hãy đọc thông tin card Jira BE và cURL / ghi chú contract bên dưới để sinh danh sách **API Test Cases chạy trực tiếp được bằng HTTP Runner** (tốn 0 AI khi execute).

=== CARD JIRA ===
- Mã: ${session.issueKey}
- Tiêu đề: ${session.summary}
- Môi trường: ${env}
- API Base URL: ${apiBaseUrl || '(dùng URL đầy đủ trong cURL hoặc path tương đối)'}
- Description:
"""
${String(card.description || '').slice(0, 3500)}
"""
- QC Scope / Comments:
"""
${String(card.qcScope || '').slice(0, 1500)}
"""
${rawCurl ? `- cURL mẫu do QC cung cấp:\n"""\n${rawCurl.slice(0, 2000)}\n"""\n` : ''}
${curlParsed ? `- cURL đã parse: ${JSON.stringify(curlParsed).slice(0, 1800)}\n` : ''}
${contractNotes ? `- Ghi chú contract / dữ liệu mẫu bổ sung từ QC:\n"""\n${contractNotes.slice(0, 1500)}\n"""\n` : ''}

=== QUY TẮC SINH API TEST CASES ===
1. Sinh từ 3 đến 8 API test cases thực chiến nhất:
   - Happy Path (200/201) kiểm tra đúng dữ liệu/field trả về.
   - Validation / Negative cases (thiếu field bắt buộc, sai kiểu dữ liệu, giá trị biên âm/0 -> 400/422, KHÔNG ĐƯỢC 500).
   - Security / Auth case ("noAuth": true -> kỳ vọng 401 hoặc 403).
   - Nếu card liên quan đến chống gọi trùng / double-submit: tạo 1 case có "repeatCount": 2 hoặc 3.
2. Nếu QC có dán cURL mẫu, BẮT BUỘC giữ nguyên đúng URL thực tế và cấu trúc JSON body từ cURL đó cho Happy Path, sau đó biến đổi hợp lý cho các case Negative/Edge!
3. Các phép kiểm tra "assertions" hỗ trợ các toán tử (op):
   "exists", "not_exists", "equals", "not_equals", "contains", "not_contains", "type_is" ("array"|"object"|"string"|"number"|"boolean"), "gt", "gte", "lt", "lte", "length_gt", "length_eq".
   Ví dụ: { "path": "data.id", "op": "exists" } hoặc { "path": "$body", "op": "contains", "value": "success" }.
4. KHÔNG chèn token thật vào headers (Runner sẽ tự bơm Authorization & Cookie từ Session môi trường trừ khi case đó đặt "noAuth": true).

TRẢ VỀ ĐÚNG JSON THUẦN:
{
  "cases": [
    {
      "group": "BE / API — Happy Path",
      "title": "[API] ...",
      "precondition": "...",
      "steps": ["Gửi POST ...", "Verify HTTP 200 và field ..."],
      "expectedResult": "...",
      "priority": "P0",
      "sourceRef": "cURL / Jira Contract",
      "apiSpec": {
        "method": "GET",
        "url": "https://... hoặc /path",
        "headers": {},
        "body": null,
        "noAuth": false,
        "repeatCount": 1,
        "expectedStatus": [200],
        "maxResponseMs": 5000,
        "assertions": [
          { "path": "data", "op": "exists" }
        ]
      }
    }
  ]
}`

  try {
    const parsed = await callLlmJson(prompt)
    const rawCases = Array.isArray(parsed?.cases) ? parsed.cases : []
    if (rawCases.length === 0) return buildFallbackFromCurl()

    const cases = rawCases.map((c, idx) => {
      const spec = c.apiSpec || {}
      // Strip any accidental Authorization/Cookie headers from generated spec (runner injects live auth unless noAuth=true)
      const cleanHeaders = {}
      for (const [k, v] of Object.entries(spec.headers || {})) {
        if (!/^(authorization|cookie)$/i.test(k)) cleanHeaders[k] = v
      }
      return normalizeChecklistItem(
        {
          ...c,
          code: `API-${String(existingCount + idx + 1).padStart(2, '0')}`,
          testType: 'auto_api',
          apiSpec: {
            method: String(spec.method || 'GET').toUpperCase(),
            url: String(spec.url || curlParsed?.url || '').trim(),
            headers: cleanHeaders,
            body: spec.body !== undefined ? spec.body : null,
            noAuth: Boolean(spec.noAuth),
            repeatCount: Math.min(Math.max(Number(spec.repeatCount) || 1, 1), 5),
            expectedStatus: Array.isArray(spec.expectedStatus) && spec.expectedStatus.length
              ? spec.expectedStatus.map(Number).filter(Number.isFinite)
              : [200],
            maxResponseMs: Number(spec.maxResponseMs) || 5000,
            assertions: Array.isArray(spec.assertions) ? spec.assertions : [],
          },
        },
        existingCount + idx
      )
    })

    return { cases, isFallback: false }
  } catch (err) {
    console.warn('[Acceptance AI] Lỗi sinh API cases, dùng fallback:', err.message)
    const fb = buildFallbackFromCurl()
    return { ...fb, aiWarning: err.message }
  }
}
