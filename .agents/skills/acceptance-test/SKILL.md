---
name: acceptance-test
description: >-
  Run end-to-end QC task acceptance testing (nghiệm thu task) directly in chat:
  fetch Jira task context & scope (description, QC Scope comments, Zephyr test cases),
  build an acceptance checklist, execute real UI/API verification on GMS (Canary/Production/UAT)
  using the dashboard's Jira token and GMS vault + TOTP auto-login, capture evidence screenshots,
  draft Bug Sub-tasks and Jira Acceptance Comments, and post to Jira after explicit user approval.
  Use this skill whenever the user asks to nghiệm thu a Jira task/card (e.g., "nghiệm thu GOP-xxxx",
  "test card Jira này trên GMS", "chạy acceptance test cho task ...").
---

# Nghiệm thu Task (Acceptance Test) — Jira + GMS

Skill này thay thế AI API key miễn phí trong dashboard bằng chính agent trong khung chat, đồng thời tái sử dụng toàn bộ hạ tầng **Jira token (`.env`)**, **GMS Vault + TOTP 2FA**, và **Playwright session** của project `qc-kpi-dashboard`.

## Nguyên tắc bắt buộc (Guardrails)

1. **Bảo mật tuyệt đối:** Không bao giờ in ra `JIRA_TOKEN`, mật khẩu, `totpSecret`, cookie hay Authorization header trong log hoặc tin nhắn.
2. **Human-in-the-Loop trước khi ghi Jira:** **KHÔNG BAO GIỜ** tự ý tạo Bug Sub-task hay đăng Comment lên Jira khi người dùng chưa duyệt nội dung draft.
3. **An toàn Production (Safe Mode):** Khi chạy trên `Production` (hoặc khi profile bật `safeReadOnly: true`), **tuyệt đối không** bấm nút tạo/sửa/xóa/hủy dữ liệu thật trừ khi người dùng cho phép rõ ràng cho case cụ thể. Nếu hạng mục bắt buộc ghi dữ liệu thật trên Prod, đánh dấu `BLOCKED` và báo người dùng.
4. **Không kết luận PASS suông:** Mọi kết luận `PASS` hoặc `FAIL` đều phải có bằng chứng thực tế (ảnh chụp màn hình đã kiểm tra bằng `read_file` và/hoặc response API/console diagnostics).

---

## Quy trình 5 bước

### Bước 1: Đọc Task Jira & Kiểm tra Môi trường GMS

Chạy lệnh sau bằng `run_command` để lấy toàn bộ ngữ cảnh card Jira (Description, Comment QC Scope, Discussions, Zephyr Test Cases, Subtasks, Attachments, Custom Fields):

```powershell
node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs fetch <ISSUE_KEY_HOAC_URL>
```

Nếu chưa chắc trạng thái session GMS, kiểm tra thêm:

```powershell
node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs env-status
```

*Lưu ý:* Credentials + TOTP trong vault `Canary` dùng chung được cho cả `Canary` và `Production` GMS — helper [acceptance-cli.mjs](./scripts/acceptance-cli.mjs) sẽ tự fallback sang credentials của `Canary` khi `Production` chưa điền riêng.

---

### Bước 2: Phân tích Scope & Lập Checklist Nghiệm thu

Từ dữ liệu Jira ở Bước 1, phân tích và trình bày ngắn gọn cho người dùng:
1. **Tóm tắt Task:** Mã card, tiêu đề, Assignee (Dev), trạng thái, môi trường mục tiêu (`Canary` / `Production` / `UAT`).
2. **Phạm vi kiểm thử:**
   - **In Scope:** Ưu tiên lấy từ Comment `QC Scope` / `In scope`, `Zephyr Test Cases` gắn trên card, các comment chốt rule mới nhất, và `Description`.
   - **Out of Scope:** Liệt kê rõ (nếu có) để không test lan man.
3. **Checklist Nghiệm thu (`AC-01`, `AC-02`, ...):**
   - Nhóm theo: `Luồng chính (Happy Path)`, `Giao diện & Hiển thị (UI/UX)`, `Validate & Edge Cases`, `BE / API` (nếu có).
   - Mỗi mục gồm: Mã, Tiêu đề, Mức ưu tiên (`P0`/`P1`/`P2`), Loại (`UI` / `API` / `Manual`), Kết quả mong đợi.
4. **Xác nhận nhanh với người dùng** (chỉ hỏi những điểm còn thiếu, không hỏi rườm rà):
   - Môi trường cần test (`Canary` hay `Production`, và URL nếu dùng `Production` khác mặc định `https://guihang.vexere.com`).
   - Dữ liệu mẫu cần thiết (VD: mã đơn hàng, SĐT, nhà xe, tuyến đường) nếu card chưa nêu rõ.
   - Cho phép chạy kiểm thử ngay khi checklist đã rõ ràng (hoặc nếu người dùng đã chỉ định sẵn môi trường + yêu cầu "chạy luôn" thì sang thẳng Bước 3).

---

### Bước 3: Thực thi Kiểm thử trên GMS (Playwright + API)

1. **Đảm bảo phiên đăng nhập GMS (tự động xử lý TOTP 2FA):**
   ```powershell
   node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs ensure-login <Canary|Production|UAT> [targetUrl]
   ```
   Kiểm tra output `ok: true`. Nếu thất bại (VD đổi màn hình login hoặc bị chặn), báo rõ cho người dùng.

2. **Viết và chạy script Playwright kiểm thử thực tế:**
   - Tạo script tạm trong thư mục scratch của hội thoại (`<Artifact Directory Path>/scratch/run-<ISSUE_KEY>.mjs`) import `withAuthenticatedPage` từ [acceptance-cli.mjs](./scripts/acceptance-cli.mjs):
     ```js
     import { pathToFileURL } from 'node:url'
     const { withAuthenticatedPage } = await import(
       pathToFileURL('e:/TESTER/dashboard/qc-kpi-dashboard/.agents/skills/acceptance-test/scripts/acceptance-cli.mjs').href
     )

     await withAuthenticatedPage('Canary', { url: 'https://canary-guihang.vexere.com/...', headless: true }, async ({ page, diagnostics }) => {
       // 1. Thao tác kiểm thử từng mục AC-01, AC-02...
       // 2. Chụp ảnh evidence vào <Artifact Directory Path>/scratch/evidence-AC-01.png
       // 3. Log kết quả DOM + diagnostics (failedRequests 4xx/5xx, consoleErrors)
     })
     ```
   - Với **mọi ảnh chụp evidence**, gọi `read_file` lên file ảnh `.png` để **tự mắt xác minh giao diện** (bố cục, text tiếng Việt, toast, modal, dữ liệu bảng, lỗi hiển thị) trước khi kết luận `PASS` hoặc `FAIL`.
   - Ghi nhận đầy đủ các lỗi `consoleErrors`, `pageErrors`, và `failedRequests` (HTTP 4xx/5xx kèm URL + response snippet).
   - Nếu gặp mục không thể tự test (VD cần app mobile, cần quyền khác, hoặc bị chặn bởi Safe Mode trên Production), đánh dấu `BLOCKED` kèm lý do rõ ràng.

---

### Bước 4: Tổng hợp Kết quả, Đồng bộ về Dashboard & Soạn Draft (CHƯA ghi lên Jira)

Đọc [references/templates.md](./references/templates.md) để lấy đúng mẫu Jira Wiki Markup của team Vexere, sau đó:

1. **Đồng bộ đầy đủ 3 bước về Dashboard SQLite** (dùng `sessionId` từ prompt nếu được gửi từ Dashboard; nếu bắt đầu từ chat thì bỏ trống `sessionId` để tự tạo phiên mới trên Dashboard):
   - Ghi file JSON vào `<Artifact Directory Path>/scratch/sync-<ISSUE_KEY>.json`:
     ```json
     {
       "sessionId": "<Dashboard Session ID nếu có>",
       "issueKey": "GOP-xxxx",
       "environment": "Canary",
       "status": "checklist_ready",
       "outOfScope": ["..."],
       "checklist": [
         {
           "code": "AC-01",
           "group": "Luồng chính (Happy Path)",
           "title": "...",
           "precondition": "...",
           "steps": ["..."],
           "expectedResult": "...",
           "priority": "P0",
           "status": "pass",
           "actualResult": "...",
           "evidencePaths": [{ "path": "C:/.../evidence-AC-01.png", "caption": "AC-01 PASS" }]
         }
       ],
       "bugDrafts": [
         {
           "summary": "[BUG] [...] ...",
           "description": "...",
           "priority": "Medium",
           "severity": "Major",
           "environment": "Canary",
           "attachmentPaths": [{ "path": "C:/.../evidence-AC-02.png", "caption": "Lỗi thực tế" }]
         }
       ],
       "commentDraft": {
         "commentType": "acceptance_result",
         "status": "draft",
         "body": "*Kết quả Nghiệm thu Task ...*"
       }
     }
     ```
   - Chạy lệnh đồng bộ:
     ```powershell
     node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs sync-dashboard <path/to/sync-payload.json>
     ```
   - Khi chạy xong, cả 3 bước trên giao diện Dashboard (**1. Checklist & Kiểm thử**, **2. Cổng duyệt #1: Log Bug**, **3. Cổng duyệt #2: Comment Task**) sẽ tự động hiển thị kết quả + ảnh evidence!

2. **Trình bày tóm tắt trong chat để người dùng duyệt:**
   - Bảng kết quả nghiệm thu (`PASS / FAIL / BLOCKED`) + tóm tắt Bug Sub-task Draft (nếu có) + Draft Comment Jira.
   - Báo rõ người dùng có thể **duyệt trực tiếp trong chat** (mình sẽ gọi `log-bug` / `post-comment` kèm `sessionId` để đồng bộ trạng thái đã đăng về Dashboard) **HOẶC bấm duyệt ngay trên 2 cổng duyệt của Dashboard**.

---

### Bước 5: Ghi lên Jira (Chỉ chạy sau khi người dùng duyệt)

1. **Log Bug Sub-task (nếu có và được duyệt trong chat):**
   - Ghi JSON payload ra file tạm trong scratch (nhớ kèm `sessionId` để cập nhật luôn trạng thái `logged` trên Dashboard), rồi chạy:
     ```powershell
     node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs log-bug <path/to/bug-payload.json>
     ```
   - Lấy `key` và `url` của các Bug Sub-task vừa tạo để chèn vào Comment nghiệm thu.

2. **Đăng Comment Nghiệm thu (nếu được duyệt trong chat):**
   - Cập nhật danh sách `[BUG_KEY|BUG_URL]` vào nội dung comment (nếu vừa log bug ở trên).
   - Ghi JSON payload ra file tạm trong scratch (kèm `sessionId` để cập nhật trạng thái `completed` trên Dashboard), rồi chạy:
     ```powershell
     node .agents/skills/acceptance-test/scripts/acceptance-cli.mjs post-comment <path/to/comment-payload.json>
     ```

3. **Báo cáo hoàn tất:** Trả về link trực tiếp tới card Jira, các Bug Sub-task đã tạo (nếu có), và xác nhận comment + ảnh đính kèm đã đăng thành công và đã đồng bộ vào Dashboard.
