# **4. Bộ quy ước đặt tên nhánh và Commit chuẩn (Conventional Commits)** 

## **A. Quy ước đặt tên nhánh** 

Dùng định dạng chữ thường, nối bằng dấu gạch ngang, kèm tiền tố phân loại và phạm vi (fe, be, ai, docs): 

### Plaintext 

<loại-nhánh>/<scope>-<mô-tả-ngắn> 

- feature/be-auth-jwt — Xây dựng xác thực JWT và middleware RBAC (candidate, admin). 

- feature/ai-cv-gap-prompt — Xây dựng prompt phân tích CV–JD và kiểm chứng lược đồ Zod. 

- feature/fe-interview-room — Xây dựng giao diện phòng phỏng vấn và tích hợp Web Speech API. 

- fix/be-pii-regex-phone — Sửa lỗi biểu thức chính quy che mờ nhầm năm kinh nghiệm. 

- docs/api-contract-v1 — Cập nhật tài liệu hợp đồng API cho phân hệ Scorecard. 

## **B. Quy ước thông điệp Commit** 

Mọi commit phải tuân theo định dạng mà commitlint.config.cjs đã khóa ở Bước 2: 

### Plaintext 

<type>(<scope>): <mô <u>tả ngắn gọn bằng động từ nguyên mẫu, tối đa 72 ký tự></u> 

|**Loại**<br>**(type)**|**Khi nào sử dụng**|**Ví dụ chuẩn cho đề tài này**|
|---|---|---|
|**feat**|Thêm tính năng nghiệp vụ mới|feat(ai): implement rolling summary for<br>interview context|
|**fix**|Sửa lỗi chức năng hoặc lỗi biên|fix(be): prevent duplicate submission with<br>processing lock|
|**docs**|Cập nhật đặc tả, schema,<br>README|docs(docs): finalize rubric weights for intern<br>fresher junior|
|**refactor**|Tái cấu trúc mã nguồn không<br>đổi hành vi|refactor(be): extract llm client into<br>orchestration layer|
|**test**|Thêm hoặc sửa bài kiểm thử|test(be): add unit tests for vietnam phone pii<br>masking|
|**perf**|Tối ưu hiệu năng hoặc truy vấn<br>DB|perf(db): add compound index on workspaceId<br>and version|



|**Loại**<br>**(type)**|**Khi nào sử dụng**|**Ví dụ chuẩn cho đề tài này**|
|---|---|---|
|**style**|Định dạng code, CSS, khoảng<br>trắng|style(fe): improve responsive layout for gap<br>analysis table|
|**chore**|Cấu hình môi trường, thư viện,<br>CI|chore(root): configure commitlint rules for<br>monorepo|



**Lý do tách riêng scope ai và db bên cạnh fe và be:** Khi giảng viên xem lịch sử commit cuối kỳ, chỉ cần lướt qua các nhãn feat(ai), fix(ai), perf(db) là họ thấy ngay chiều sâu kỹ thuật của đồ án nằm ở lớp điều phối LLM và MongoDB thay vì chỉ là những commit CRUD thông thường. 

