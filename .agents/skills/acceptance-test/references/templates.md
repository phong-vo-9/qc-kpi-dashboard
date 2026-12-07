# Mẫu Jira Wiki Markup & JSON Payload cho Nghiệm thu Task (Vexere)

Tài liệu tham khảo này dùng cho Bước 4 & Bước 5 của skill `acceptance-test`.

---

## 1. Mẫu Bug Sub-task (Jira Wiki Markup)

### Quy tắc đặt tiêu đề (`summary`)
- Bắt buộc theo định dạng: `[BUG] [<Tên màn hình / chức năng>] <Mô tả ngắn gọn lỗi>` (dưới 120 ký tự).
- Nếu nhiều mục fail có cùng nguyên nhân gốc (VD cùng lỗi 1 API hoặc 1 màn hình), gộp thành **1 Bug Sub-task** hợp lý thay vì tạo trùng.

### Mẫu nội dung (`description`)
```text
📌 Summary
<1–2 câu tóm tắt ngắn gọn hiện tượng lỗi>

Môi trường: <Canary | Production | UAT>

🔁 Steps to Reproduce
# Bước 1...
# Bước 2...
# Bước 3...

❌ Actual Result
<Mô tả rõ lỗi thực tế + mã lỗi API/Console nếu có. Nếu lỗi API, nhúng cURL và response lỗi:>
{code:bash}
curl ...
{code}
{code:json}
{ "error": "..." }
{code}

✅ Expected Result
<Kết quả mong đợi đúng nghiệp vụ theo Jira card / QC Scope>

📎 Attachment
<Mô tả ngắn các ảnh chụp màn hình / evidence đính kèm>
```

### Trường metadata trên Jira
- `priority`: `Critical` | `High` | `Medium` | `Low`
- `severity` (`customfield_11215`): `Critical` | `Major` | `Moderate` | `Minor` | `Low` | `None`
- `environment` (`customfield_10500`): `UAT` | `Canary` | `Production`
- `assigneeName`: `card.assigneeUsername` (username Dev của task gốc)
- `labels`: mặc định quý hiện tại (VD `["Q4-2026"]`)

### JSON payload cho lệnh `log-bug`
```json
{
  "parentKey": "GOP-4654",
  "projectKey": "GOP",
  "summary": "[BUG] [GMS - Tạo đơn] Không lưu được ghi chú khi cập nhật đơn hàng",
  "description": "📌 Summary\n...",
  "priority": "Medium",
  "severity": "Major",
  "environment": "Canary",
  "assigneeName": "dev.username",
  "labels": ["Q4-2026"],
  "attachmentPaths": [
    {
      "path": "C:/path/to/evidence-1.png",
      "caption": "Màn hình lỗi sau khi bấm Lưu"
    }
  ]
}
```
*(Script sẽ tự upload file trong `attachmentPaths` lên Jira và tự nhúng `!filename|width=1000!` vào cuối `description` nếu chưa có.)*

---

## 2. Mẫu Comment Kết quả Nghiệm thu (Jira Wiki Markup)

```text
*Kết quả Nghiệm thu Task <ISSUE_KEY> (Vòng <ROUND>) – Môi trường <ENV> (<DD/MM/YYYY>)*

*Kết luận:* *<ĐẠT NGHIỆM THU (PASS 100%) | CHƯA ĐẠT NGHIỆM THU (FAIL – X hạng mục lỗi) | TẠM DỪNG / CÓ HẠNG MỤC BLOCKED (X mục)>*
*Tổng kết:* <pass>/<total> PASS | <fail> FAIL | <blocked> BLOCKED

*Chi tiết các hạng mục nghiệm thu:*
|| STT || Hạng mục nghiệm thu || Kết quả || Ghi chú / Thực tế ||
| 1 | <Tiêu đề hạng mục 1> | (/) PASS | <Bằng chứng / Đạt yêu cầu> |
| 2 | <Tiêu đề hạng mục 2> | (x) FAIL | <Lỗi thực tế ghi nhận> |
| 3 | <Tiêu đề hạng mục 3> | (!) BLOCKED | <Lý do bị chặn> |

*Bug Sub-task đã log trong vòng nghiệm thu này:*
* [<BUG_KEY>|<BUG_URL>] (<Priority>) — <Bug summary>

*Ngoài phạm vi nghiệm thu (Out of scope):*
* <Mục out of scope 1>
```

### Quy ước ký hiệu trạng thái Jira Wiki
- PASS: `(/) PASS`
- FAIL: `(x) FAIL`
- BLOCKED: `(!) BLOCKED`
- SKIPPED: `(-) SKIPPED`

*(Lưu ý: Thay ký tự `|` trong nội dung ô bảng thành `/` để không làm vỡ bảng Jira Wiki.)*

### JSON payload cho lệnh `post-comment`
```json
{
  "issueKey": "GOP-4654",
  "body": "*Kết quả Nghiệm thu Task GOP-4654 (Vòng 1) – Môi trường Canary (07/12/2026)*\n...",
  "attachmentPaths": [
    {
      "path": "C:/path/to/pass-evidence.png",
      "caption": "AC-01 PASS — Màn hình hiển thị đúng"
    }
  ]
}
```

---

## 3. Mẫu Comment Thông báo Bug (tùy chọn khi chỉ muốn báo bug)

```text
*Thông báo Bug phát sinh khi nghiệm thu <ISSUE_KEY> (Vòng <ROUND>) – Môi trường <ENV> (<DD/MM/YYYY>)*

Trong quá trình nghiệm thu trên môi trường *<ENV>*, QC ghi nhận *<N>* bug sub-task cần xử lý:
* [<BUG_KEY>|<BUG_URL>] (<Priority> / <Severity>) — <Bug summary>

Nhờ anh/chị Dev (<Assignee Display Name>) kiểm tra và hỗ trợ fix để QC re-test lại ạ.
```
