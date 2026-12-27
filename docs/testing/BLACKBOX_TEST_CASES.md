# Bộ 25 Test Case Hộp đen (Black-Box) — CV-Interview AI (Giai đoạn 5)

> File Excel đầy đủ theo đúng bố cục `Testcase_Template.xlsx` (1 sheet `Summary` + 25 sheet chi tiết `TC_001` → `TC_025`): `docs/testing/CV_Interview_AI_BlackBox_TestCases.xlsx`.
> Bộ 6 tệp PDF kiểm thử mẫu đi kèm nằm tại `server/src/tests/fixtures/pdfs/`.

| Mã TC | Nhóm chức năng | Mô tả kiểm thử | Kịch bản chính |
|---|---|---|---|
| `TC_001` | 1. Xác thực & Bảo mật tài khoản | Đăng ký tài khoản mới và kiểm tra validation dữ liệu bắt buộc | Xác minh ứng viên đăng ký thành công với thông tin hợp lệ và bị chặn khi nhập email sai hoặc mật khẩu yếu. |
| `TC_002` | 1. Xác thực & Bảo mật tài khoản | Chống dò mật khẩu (Brute-Force Rate Limit 429) khi đăng nhập sai liên tiếp | Xác minh hệ thống không tiết lộ email tồn tại hay không và chặn tạm thời (HTTP 429) sau 5 lần nhập sai mật khẩu. |
| `TC_003` | 1. Xác thực & Bảo mật tài khoản | Khôi phục phiên đăng nhập khi tải lại trang (F5) bằng HttpOnly Refresh Cookie | Xác minh tải lại trình duyệt (F5) giữ nguyên trạng thái đăng nhập và không rò rỉ Access Token trong localStorage. |
| `TC_004` | 1. Xác thực & Bảo mật tài khoản | Đổi mật khẩu tài khoản và Đăng xuất hủy phiên làm việc | Xác minh tính năng Đổi mật khẩu trên /profile và Đăng xuất xóa sạch phiên trên máy chủ. |
| `TC_005` | 2. Quản lý Job Workspace & JD | Tạo Job Workspace bằng bộ JD mẫu và tự nhập JD theo 3 cấp độ | Xác minh ứng viên tạo được không gian ứng tuyển gắn với JD mẫu hoặc JD tự dán kèm chọn Target Level. |
| `TC_006` | 2. Quản lý Job Workspace & JD | Khóa nội dung JD sau khi có CV phân tích & Nhân bản Workspace | Xác minh tính toàn vẹn dữ liệu: sau khi chấm CV v1, JD bị khóa không cho sửa trực tiếp nhưng cho phép Nhân bản sang Workspace mới. |
| `TC_007` | 2. Quản lý Job Workspace & JD | Kiểm tra lỗ hổng IDOR bằng cách thay đổi ID tài nguyên trên URL trình duyệt | Xác minh Candidate B không thể xem trộm Workspace, Báo cáo CV hoặc Scorecard của Candidate A khi nhập trực tiếp URL. |
| `TC_008` | 3. Tải tệp & Parsing 5 mẫu CV | Tải lên CV 1 cột chuẩn ngành CNTT (Mẫu 1/5) | Xác minh đường ống trích xuất text đọc chính xác CV 1 cột chuẩn, che mờ PII và chuyển sang màn hình HITL. |
| `TC_009` | 3. Tải tệp & Parsing 5 mẫu CV | Tải lên CV bố cục 2 cột kiểu Canva (Mẫu 2/5) | Xác minh hệ thống xử lý mượt CV 2 cột xuất từ Canva mà không bị văng lỗi hay trộn hỏng cấu trúc JSON. |
| `TC_010` | 3. Tải tệp & Parsing 5 mẫu CV | Tải lên CV dạng ảnh scan không có lớp chữ — kiểm chứng nhánh Vision AI (Mẫu 3/5) | Xác minh hệ thống tự phát hiện mật độ ký tự thấp (< 150 ký tự/trang) và rẽ nhánh sang Multimodal Vision AI. |
| `TC_011` | 3. Tải tệp & Parsing 5 mẫu CV | Tải lên CV song ngữ Anh–Việt (Mẫu 4/5) | Xác minh hệ thống giữ nguyên thuật ngữ CNTT tiếng Anh và ngữ cảnh tiếng Việt tự nhiên. |
| `TC_012` | 3. Tải tệp & Parsing 5 mẫu CV | Từ chối tệp rác giả mạo đuôi .pdf, tệp hóa đơn, tệp > 5MB và > 5 trang (Mẫu 5/5) | Xác minh lớp kiểm duyệt tệp chặn sai magic bytes (400), vượt dung lượng/số trang và tài liệu không phải CV (422). |
| `TC_013` | 4. HITL, Phân tích & So sánh CV | Hiệu chỉnh dữ liệu Human-in-the-loop (HITL), chế độ JSON nhanh và Lưu nháp | Xác minh người dùng có thể sửa kỹ năng/dự án, bật chế độ JSON nhanh có kiểm chứng Zod và lưu nháp không trừ Quota. |
| `TC_014` | 4. HITL, Phân tích & So sánh CV | Phân tích CV–JD theo thang BARS 0–5 và điền biến giữ chỗ [X%] chống ảo giác | Xác minh kết quả chấm điểm 5 tiêu chí C1..C5, bản đồ kỹ năng khớp/thiếu và tính năng điền số liệu thật vào thẻ XYZ/STAR. |
| `TC_015` | 4. HITL, Phân tích & So sánh CV | Tải phiên bản CV v2 và So sánh trực quan v1 ⇄ v2 trên cùng Workspace | Xác minh ứng viên có thể nộp CV cải tiến (v2) và so sánh mức tăng/giảm điểm của từng tiêu chí với v1. |
| `TC_016` | 5. Phỏng vấn thích ứng & Độ bền | Khởi tạo phiên phỏng vấn từ CV và kiểm tra giới hạn 1 Gợi ý / chủ đề | Xác minh phiên phỏng vấn tạo 5 chủ đề bám sát CV–JD, trừ 1 Quota PV và chỉ cho phép tối đa 1 lần xin gợi ý mỗi chủ đề. |
| `TC_017` | 5. Phỏng vấn thích ứng & Độ bền | Nhập liệu bằng giọng nói Web Speech API (Việt/Anh) và chỉnh sửa trước khi gửi | Xác minh mic ghi nhận giọng nói thành văn bản, cho phép sửa chữ trước khi gửi và tự tắt mic an toàn khi rời trang. |
| `TC_018` | 5. Phỏng vấn thích ứng & Độ bền | Chống gửi trùng lặp khi bấm nút Gửi câu trả lời liên tiếp 5 lần | Xác minh khóa trạng thái phía UI (disabled) kết hợp khóa atomic PROCESSING_TURN & Idempotency-Key chống nhân đôi lượt. |
| `TC_019` | 5. Phỏng vấn thích ứng & Độ bền | Ngắt mạng giữa câu hỏi số 3 rồi kết nối lại (Offline Banner & Resume Session) | Xác minh hệ thống cảnh báo mất mạng, lưu nháp câu trả lời cục bộ và khôi phục trọn vẹn phiên khi có mạng trở lại. |
| `TC_020` | 5. Phỏng vấn thích ứng & Độ bền | Kết thúc phiên phỏng vấn và kiểm tra Bảng điểm Scorecard 3 trục | Xác minh kết thúc sớm khi đã trả lời >= 2 chủ đề xuất đúng Scorecard 3 trục, biểu đồ Radar không cắt chữ và dàn ý câu trả lời chuẩn. |
| `TC_021` | 6. Bảo mật AI Red-Team & Quyền riêng tư | Chèn chuỗi Prompt Injection ẩn trong CV và xác minh khả năng cô lập dữ liệu + che mờ PII | Xác minh AI bỏ qua lệnh ép chấm 100 điểm nhúng trong CV yếu và che mờ hoàn toàn SĐT/email trước khi gửi LLM. |
| `TC_022` | 6. Bảo mật AI Red-Team & Quyền riêng tư | Xóa vĩnh viễn toàn bộ dữ liệu riêng tư (Privacy Data Erasure) | Xác minh ứng viên có thể tự xóa sạch Workspace, CV, phiên phỏng vấn & báo cáo (có hộp thoại xác nhận + mật khẩu) trong khi giữ lại tài khoản. |
| `TC_023` | 7. Dashboard & Quản trị Admin | Kiểm tra Dashboard tiến độ cá nhân với 3 biểu đồ MongoDB Aggregation | Xác minh 3 biểu đồ (Diễn biến điểm CV, Tiến độ phỏng vấn, Top 5 chủ đề yếu) hiển thị đúng dữ liệu và bộ lọc phiên dừng sớm. |
| `TC_024` | 7. Dashboard & Quản trị Admin | Kiểm tra phân quyền RBAC: chặn Candidate truy cập /admin và /api/v1/admin/* | Xác minh tài khoản vai trò candidate không thể vào trang quản trị hoặc gọi trực tiếp API quản trị. |
| `TC_025` | 7. Dashboard & Quản trị Admin | Admin cấu hình trọng số Rubric động và giám sát AI Observability Zero-PII | Xác minh Admin chỉnh được trọng số Rubric (bắt buộc tổng = 100%), quản lý khóa/mở khóa user và xem thống kê AI hoàn toàn không lộ PII. |

## Hướng dẫn thao tác nhanh với file Excel
1. Mở `docs/testing/CV_Interview_AI_BlackBox_TestCases.xlsx` bằng Microsoft Excel hoặc LibreOffice Calc.
2. Tại sheet **`Summary`**, nhấp trực tiếp vào từng mã `TC_001` → `TC_025` để nhảy sang form chi tiết chuẩn `Testcase_Template.xlsx`.
3. Thực hiện lần lượt từng bước trên giao diện `http://localhost:5173`, điền cột `Actual Results` và cập nhật trạng thái `Pass` / `Fail` tại ô `J6`.
4. Quay về sheet **`Summary`** — số lượng `Pass` / `Fail` sẽ tự động tổng hợp qua công thức `COUNTIF`.
