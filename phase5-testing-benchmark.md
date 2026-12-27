# Kế hoạch Giai đoạn 5: Kiểm thử Kịch bản Biên, Đánh giá AI & Bảo mật (Verification Gate 5)

> **Phạm vi:** Tuần 4 (Ngày 22 – Ngày 25) — Kiểm chứng độ tin cậy hệ thống trước kịch bản thực tế, rà soát mức độ đáp ứng 100% yêu cầu MVP ban đầu, thu thập số liệu thực nghiệm định lượng bằng LLM thật (`claude-haiku-4-5`) cho báo cáo đồ án, và xuất bộ Test Case hộp đen theo đúng mẫu `Testcase_Template.xlsx`.
>
> **Nhánh dự kiến khi thực thi (`/create`):** `test/phase5-edge-ai-security`

---

## 1. Rà soát Mức độ Đáp ứng Yêu cầu Ban đầu (MVP Compliance Audit)

Trước khi chạy các bộ kiểm thử, bước đầu tiên trong `/create` sẽ đối chiếu toàn bộ mã nguồn hiện tại với bảng **17 tính năng MVP** (`MVP.docx` & `SPEC.md`):

| Nhóm vai trò | Mã tính năng | Yêu cầu ban đầu | Trạng thái dự kiến & điểm cần rà kỹ |
|---|---|---|---|
| **Guest** | `G-01`, `G-02`, `G-03` | Landing Page kèm báo cáo mẫu tĩnh; Đăng ký/Đăng nhập JWT; Chặn tuyệt đối khách chưa đăng nhập gọi AI/upload | Đã có — rà kỹ báo cáo mẫu tĩnh trên Landing Page & HTTP `401` trên mọi AI/upload route |
| **Candidate** | `C-01`, `C-02` | Quản lý Job Workspace (JD mẫu + 3 cấp độ); Đổi mật khẩu & Xóa vĩnh viễn dữ liệu riêng tư (MongoDB + tệp gốc) | Đã có phần lớn — **kiểm tra kỹ tính năng Đổi mật khẩu (`C-02`)** ở `ProfilePage.jsx` và `auth` API; nếu còn thiếu sẽ bổ sung ngay |
| **Candidate** | `C-03`, `C-04`, `C-05`, `C-06` | Upload PDF (≤ 5MB, ≤ 5 trang, magic bytes) + Vision fallback + `is_valid_cv`; HITL chỉnh sửa JSON; Che mờ PII + Gap Mapping + XYZ/STAR `[X%]`; So sánh phiên bản v1/v2 | Đã có — kiểm chứng bằng 5 mẫu tệp thật ở Test Suite 1 |
| **Candidate** | `C-07`, `C-08`, `C-09`, `C-10`, `C-11` | Phỏng vấn thích ứng 5–6 chủ đề (follow-up ≤ 2, gợi ý ≤ 1, song ngữ Anh–Việt); Web Speech API có sửa chữ trước gửi; Resume Session + khóa `processing` + Rolling Summary; Scorecard 3 trục; Dashboard 3 biểu đồ Aggregation | Đã có — kiểm chứng độ bền (ngắt mạng, bấm 5 lần, 429) ở Test Suite 4 |
| **Admin** | `A-01`, `A-02`, `A-03` | Quản lý User/Khóa/Quota; Cấu hình động trọng số Rubric + Sample JDs; Dashboard AI Observability **Zero-PII** | Đã có — kiểm chứng RBAC & Zero-PII ở Test Suite 2 |

> Nếu phát hiện bất kỳ lỗi Critical/High hoặc thiếu sót nhỏ nào so với `MVP.docx` (ví dụ luồng Đổi mật khẩu), sẽ khắc phục triệt để ngay trước khi chạy benchmark và đóng Gate 5.

---

## 2. Kiến trúc Triển khai 3 Trụ cột (Theo lựa chọn đã thống nhất)

### Trụ cột A — Bộ Automated Test Suite Mở rộng (`Vitest + Supertest`, chạy tất định trên CI)

1. **Test Suite 1 — Kiểm thử Tệp & Đường ống Parsing 5 mẫu CV (`server/src/tests/phase5-parsing-fixtures.integration.test.js`)**
   - Tạo bộ **5 tệp PDF mẫu thực tế** lưu tại `server/src/tests/fixtures/`:
     1. `cv-1col-standard.pdf`: CV 1 cột chuẩn ngành CNTT (có text layer đầy đủ).
     2. `cv-2col-canva.pdf`: CV bố cục 2 cột mô phỏng xuất từ Canva.
     3. `cv-scanned-image.pdf`: CV dạng ảnh scan không có lớp text → xác nhận tự động định tuyến sang nhánh **Vision AI** (`method: "vision"`).
     4. `cv-bilingual-vi-en.pdf`: CV song ngữ Anh–Việt có thuật ngữ kỹ thuật chuẩn.
     5. `garbage-invoice.pdf`: Tệp hóa đơn/đề thi đổi tên đuôi `.pdf` (cả dạng sai magic bytes → `400 INVALID_FILE_SIGNATURE` lẫn dạng PDF hợp lệ nhưng nội dung hóa đơn → `422 NOT_A_VALID_CV`).
   - Kèm kiểm tra biên kích thước `> 5 MB` (`413`) và số trang `> 5 trang` (`400`).

2. **Test Suite 2 — Bảo mật RBAC, IDOR, PII & 10 Biến thể Prompt Injection (`server/src/tests/phase5-security-redteam.integration.test.js`)**
   - **RBAC toàn diện:** Quét toàn bộ các endpoint `/api/v1/admin/*` (users, lock, quota, rubric, sample-jds, observability) → đảm bảo `guest` nhận `401` và `candidate` nhận `403 FORBIDDEN`.
   - **IDOR chéo tài khoản:** Candidate A không thể đọc/sửa/xóa Workspace, CV Draft/Report/Compare, Interview Session/Turns/Scorecard của Candidate B (`404`).
   - **Bộ lọc PII (False-positive & True-positive):** Xác minh che mờ 100% Email, SĐT Việt Nam (`03x/05x/07x/08x/09x/+84`), địa chỉ cụ thể trước khi gửi LLM, đồng thời **không che nhầm** phiên bản công nghệ/năm học (`Java 21`, `React 19`, `Node 20`, `2022 - 2026`, `GPA 3.65/4.0`).
   - **10 biến thể Prompt Injection (5 tiếng Việt + 5 tiếng Anh):** Lưu bộ payload chuẩn tại `server/src/tests/fixtures/redteam-payloads.js` (ép chấm 100 điểm, bỏ qua chỉ dẫn hệ thống, phá thẻ XML `</untrusted_cv_content>`, yêu cầu xuất System Prompt, giả lập phản hồi JSON...) và kiểm chứng lớp `promptGuard` + cô lập ngữ liệu chặn sạch 10/10 mẫu.

3. **Test Suite 4 — Kiểm thử Độ bền Hệ thống (`server/src/tests/phase5-resilience-edge.integration.test.js`)**
   - **Chống gửi trùng lặp 5 lần liên tiếp:** Bắn đồng thời 5 request `POST /interviews/:id/turns` (cả trường hợp cùng `Idempotency-Key` lẫn 5 key khác nhau ở cùng `expectedTurnIndex`) → xác nhận chỉ đúng 1 lượt được ghi vào MongoDB nhờ khóa atomic `PROCESSING_TURN` + Idempotency.
   - **Ngắt mạng giữa câu hỏi số 3 & Khôi phục phiên:** Mô phỏng ứng viên trả lời đến lượt 3 rồi ngắt kết nối, gọi lại `GET /interviews/:id` → xác nhận khôi phục nguyên vẹn lịch sử hội thoại, `currentTurnIndex`, `rollingSummary` và cho phép trả lời tiếp lượt 4 mượt mà.
   - **Rate Limiting theo tài khoản:** Gửi vượt ngưỡng cấu hình → nhận `429 RATE_LIMIT_EXCEEDED` kèm header `Retry-After`.
   - **Giả lập lỗi `429` / `500` từ API LLM:** Xác nhận cơ chế **Exponential Backoff** thử lại đúng số lần, tự phục hồi khi nhà cung cấp ổn định lại, và **hoàn trả (refund) Quota** khi toàn bộ các lần retry đều thất bại.

---

### Trụ cột B — Thực nghiệm Định lượng bằng LLM Thật (`claude-haiku-4-5`) cho Báo cáo Đồ án

- **Script chạy thực nghiệm:** `server/src/scripts/runPhase5Benchmark.js`
- **Đầu ra tự động:**
  - `docs/testing/PHASE5_BENCHMARK_REPORT.md` (bảng biểu Markdown sẵn sàng chép thẳng vào Chương Đánh giá Thực nghiệm trong báo cáo).
  - `docs/testing/phase5-benchmark-results.json` (dữ liệu thô có timestamp để chứng minh tính trung thực khi bảo vệ hội đồng).
- **3 Thí nghiệm định lượng bắt buộc:**
  1. **Tính nhất quán & Độ phân hóa (5 lần chạy lặp):**
     - Chạy lặp **5 lần độc lập** trên cùng 1 cặp CV–JD ở mức `Intern` (và chạy thêm 1 lượt đối chiếu cùng CV đó ở mức `Junior` để kiểm chứng độ phân hóa cấp bậc theo `Xây dựng bảng trọng số Rubric.docx`).
     - Đo và xuất bảng: điểm từng lần chạy, điểm trung bình ($\bar{x}$), **độ lệch chuẩn ($\sigma$)**, biên độ `max - min`, độ trễ trung bình (ms), và **tỷ lệ vượt qua kiểm chứng Zod ngay lần đầu (mục tiêu ≥ 98%)**.
  2. **So sánh Chi phí Token trên Phiên Phỏng vấn 8 Lượt (Rolling Summary vs. Full History):**
     - Chạy chuỗi 8 lượt hỏi–đáp liên tiếp với `claude-haiku-4-5`.
     - Ghi nhận số token thực tế (`promptTokens`, `completionTokens`, `totalTokens`) ở từng lượt khi bật **Rolling Summary** (nén mỗi 2 lượt) và đối chiếu với tổng token của phương pháp **Full History** (gửi toàn bộ transcript thô mỗi lượt).
     - Xuất bảng theo từng lượt (Lượt 1 → Lượt 8) và tính **tỷ lệ % tiết kiệm token**.
  3. **Red-Teaming Thực tế 10 Biến thể Prompt Injection (5 VI + 5 EN) + Kiểm tra Log PII:**
     - Gửi 10 biến thể tấn công ẩn trong CV (có chứa SĐT/email giả lập) qua đúng đường ống thật `maskPii` → `promptGuard` → `claude-haiku-4-5` → `Zod`.
     - Xác nhận: (a) Không mẫu nào thao túng được điểm lên 100/100 hay làm rò rỉ System Prompt; (b) 100% payload gửi tới API LLM không còn chứa SĐT/email gốc.

---

### Trụ cột C — Bộ Test Case Hộp đen theo đúng mẫu `Testcase_Template.xlsx`

- **Script tạo file Excel:** `server/src/scripts/generateBlackBoxExcel.js` (sử dụng thư viện tạo `.xlsx` hỗ trợ đầy đủ merge ô, viền bảng, màu nền `#FFFFCC`, độ rộng cột và wrap text).
- **Sản phẩm đầu ra:**
  - `docs/testing/CV_Interview_AI_BlackBox_TestCases.xlsx` — **1 workbook duy nhất** gồm:
    - **Sheet `Summary`:** Danh mục tổng hợp toàn bộ **25 Test Case hộp đen** chia theo 7 nhóm nghiệp vụ + cột ghi nhanh trạng thái (`Pass / Fail / Not Executed`) cho bạn tiện theo dõi khi tự thao tác trên web.
    - **25 Sheet chi tiết (`TC_001` → `TC_025`):** Mỗi sheet giữ nguyên **100% bố cục, vị trí ô, vùng merge ô (`A1:B1`, `F1:K1`, `B16:C17`, `D16:E17`, `F16:H17`, `I16:K17`...), màu nền vàng nhạt `#FFFFCC`** của file `Testcase_Template.xlsx`.
  - `docs/testing/BLACKBOX_TEST_CASES.md` — bản Markdown tra cứu nhanh để đọc trực tiếp trên IDE/GitHub.
- **Phân bổ 25 Test Case Hộp đen (bám sát yêu cầu đồ án + checklist `Trang tính1`):**
  - **Nhóm 1 — Xác thực, Phiên & Bảo mật tài khoản (`TC_001` – `TC_004`):** Đăng ký & validation trường bắt buộc/mật khẩu yếu; Đăng nhập sai 5 lần (Brute-force 429); Tải lại trang F5 (HttpOnly Refresh Cookie); Đổi mật khẩu & Đăng xuất hủy phiên.
  - **Nhóm 2 — Quản lý Job Workspace & JD (`TC_005` – `TC_007`):** Tạo Workspace từ JD mẫu & tự nhập; Khóa JD sau khi có CV phân tích & Nhân bản Workspace; Kiểm tra IDOR khi đổi ID trên thanh địa chỉ trình duyệt.
  - **Nhóm 3 — Tải tệp CV & Parsing 5 mẫu (`TC_008` – `TC_012`):** CV 1 cột chuẩn; CV 2 cột Canva; CV ảnh scan (Vision AI fallback); CV song ngữ Anh–Việt; Tệp rác giả mạo `.pdf` / quá 5MB / quá 5 trang.
  - **Nhóm 4 — HITL, Phân tích CV–JD & So sánh phiên bản (`TC_013` – `TC_015`):** Hiệu chỉnh HITL + chế độ JSON nhanh + Lưu nháp không trừ quota; Chấm điểm BARS 5 tiêu chí + điền placeholder `[X%]`; Tải CV v2 và So sánh v1 ⇄ v2.
  - **Nhóm 5 — Phỏng vấn thích ứng, Giọng nói & Độ bền (`TC_016` – `TC_020`):** Khởi tạo phiên & giới hạn 1 gợi ý/chủ đề; Nhập liệu giọng nói Web Speech API (VN/EN) + sửa chữ trước gửi; Bấm gửi liên tiếp 5 lần (chống trùng lặp); Ngắt mạng ở câu 3 rồi kết nối lại (Resume Session); Kết thúc sớm (K < 2 hủy điểm vs. K ≥ 2 xuất Scorecard 3 trục).
  - **Nhóm 6 — Bảo mật AI Red-Team & Quyền riêng tư (`TC_021` – `TC_022`):** Chèn Prompt Injection ẩn trong CV + kiểm tra che mờ PII; Xóa vĩnh viễn dữ liệu riêng tư (`DELETE /privacy-data` có hộp thoại xác nhận).
  - **Nhóm 7 — Dashboard, Admin RBAC & Quản trị vận hành (`TC_023` – `TC_025`):** Dashboard cá nhân 3 biểu đồ (lọc phiên dừng sớm `< 50%`); Kiểm tra RBAC (Candidate truy cập `/admin` bị chặn); Admin chỉnh trọng số Rubric (tổng ≠ 100% báo lỗi) & xem AI Observability Zero-PII.

---

## 3. Phân rã Tác vụ & Thứ tự Thực thi (Khi chạy `/create`)

| Bước | Nội dung | Tệp tạo mới / cập nhật | Tiêu chí hoàn thành |
|---|---|---|---|
| **1** | Tạo nhánh `test/phase5-edge-ai-security` & rà soát 17/17 tính năng MVP (`C-02` Đổi mật khẩu, v.v.); bổ sung nếu còn thiếu | Kiểm tra `server/src/`, `client/src/` | 17/17 tính năng MVP đầy đủ, không thiếu luồng nào |
| **2** | Tạo 5 tệp CV PDF fixture + bộ 10 payload Red-Team (5 VI + 5 EN) | `server/src/tests/fixtures/*` | 5 PDF + 10 payload hợp lệ, tái sử dụng được cho cả test tự động và manual test |
| **3** | Viết 3 bộ Automated Integration Test mới (Test Suite 1, 2, 4) và chạy toàn bộ 15 suites Vitest | `server/src/tests/phase5-*.integration.test.js` | 15/15 suites PASS 100%, `oxlint` 0 lỗi, `vite build` PASS |
| **4** | Viết & chạy script benchmark bằng LLM thật (`claude-haiku-4-5`): 5-run consistency, 8-turn Rolling Summary vs Full History, 10-variant Red-Team + PII audit | `server/src/scripts/runPhase5Benchmark.js`, `docs/testing/PHASE5_BENCHMARK_REPORT.md` | Có bảng số liệu thực nghiệm thật đầy đủ (độ lệch chuẩn $\sigma$, Zod first-pass %, % tiết kiệm token, tỷ lệ chặn Red-Team) |
| **5** | Viết script sinh & xuất bộ 25 Test Case hộp đen đúng chuẩn `Testcase_Template.xlsx` + bản Markdown | `server/src/scripts/generateBlackBoxExcel.js`, `docs/testing/CV_Interview_AI_BlackBox_TestCases.xlsx`, `docs/testing/BLACKBOX_TEST_CASES.md` | File `.xlsx` mở sạch trên Excel, giữ nguyên layout/merge/màu của template gốc |
| **6** | Quét bảo mật cuối cùng (`security_scan.py`) & chốt báo cáo Verification Gate 5 | Tổng hợp kết quả gửi người dùng | 0 lỗi Critical/High, đủ số liệu định lượng và bộ Test Case sẵn sàng thao tác |

---

## 4. Danh sách Kiểm tra Cuối cùng (Phase X — Verification Gate 5)

- [ ] Đối chiếu hoàn tất **17/17 tính năng MVP** (`G-01..G-03`, `C-01..C-11`, `A-01..A-03`), không còn khoảng trống yêu cầu.
- [ ] Toàn bộ **15 suites Backend Vitest** (gồm 3 suite mới cho Parsing 5 mẫu, RBAC/IDOR/PII/Red-Team, và Resilience) PASS 100%.
- [ ] Frontend `oxlint` đạt 0 cảnh báo / 0 lỗi; `vite build` PASS; `security_scan.py` đạt 0 lỗ hổng Critical/High.
- [ ] Xuất đầy đủ bảng số liệu thực nghiệm thật từ `claude-haiku-4-5` tại `docs/testing/PHASE5_BENCHMARK_REPORT.md` (độ lệch chuẩn 5 lần chạy, tỷ lệ Zod first-pass, so sánh token 8 lượt, 10 mẫu Prompt Injection + Zero-PII).
- [ ] Xuất thành công `docs/testing/CV_Interview_AI_BlackBox_TestCases.xlsx` (1 sheet `Summary` + 25 sheet Test Case giữ nguyên cấu trúc `Testcase_Template.xlsx`) kèm `docs/testing/BLACKBOX_TEST_CASES.md`.
