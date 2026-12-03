Trong kỹ nghệ phần mềm hiện đại, một danh sách tính năng **MVP (Minimum Viable Product)** đạt chuẩn không phải là phiên bản cắt xén sơ sài của sản phẩm lớn, mà là **tập giao tối ưu giữa ba yếu tố**: (1) khép kín vòng lặp giá trị cốt lõi cho người dùng, (2) thể hiện rõ chiều sâu kỹ thuật của kiến trúc MERN + LLM, và (3) khả thi tuyệt đối trong giới hạn **2 kỹ sư × 4 tuần** (đóng băng tính năng ở cuối Tuần 3).

Dưới đây là bản chốt tính năng MVP cho **trạng thái Khách (guest)** và **2 vai trò định danh (candidate, admin)**, kèm luận giải chi tiết cho từng quyết định thiết kế.

**1\. Danh sách tính năng MVP theo từng vai trò**

**A. Trạng thái Khách (guest – Chưa xác thực)**

| **Mã**   | **Tính năng MVP**                    | **Ranh giới triển khai cụ thể**                                                                                                                              |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **G-01** | **Trang giới thiệu & Minh họa tĩnh** | Trình bày quy trình 3 bước của sản phẩm kèm 1 báo cáo mẫu tĩnh (_Sample CV–JD Report & Scorecard_) để người dùng thấy ngay giá trị trước khi đăng ký.        |
| **G-02** | **Đăng ký & Đăng nhập tài khoản**    | Xác thực bằng Email/Mật khẩu (mã hóa bcrypt, cấp phát JWT Access/Refresh Token, lưu Refresh Token an toàn). Mặc định tài khoản tạo mới mang quyền candidate. |
| **G-03** | **Chặn tuyệt đối tài nguyên AI**     | Mọi endpoint tải tệp hoặc gọi LLM đều yêu cầu xác thực; khách chưa đăng nhập không được phép tải CV hay thử phỏng vấn.                                       |

**B. Vai trò Ứng viên (candidate – role: "candidate")**

Đây là lõi nghiệp vụ chiếm khoảng **80–85% nỗ lực phát triển**, được tổ chức thành 4 phân hệ nối tiếp nhau thành một vòng lặp khép kín:

| **Phân hệ**                 | **Mã**   | **Tính năng MVP**                          | **Ranh giới kỹ thuật & Kịch bản biên bắt buộc**                                                                                                                                                                                                      |
| --------------------------- | -------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1\. Hồ sơ & Workspace**   | **C-01** | **Quản lý Job Workspace**                  | Tạo, xem, sửa, xóa không gian ứng tuyển; mỗi workspace gắn cố định với 1 vị trí, 1 nội dung JD (tự dán hoặc chọn từ bộ JD mẫu CNTT) và 1 _Target Level_ (Intern, Fresher, Junior).                                                                   |
|                             | **C-02** | **Quản lý tài khoản & Quyền xóa dữ liệu**  | Đổi mật khẩu; cung cấp nút **Xóa vĩnh viễn** từng phiên bản CV, từng Workspace hoặc toàn bộ dữ liệu cá nhân (xóa sạch cả bản ghi MongoDB lẫn tệp gốc).                                                                                               |
| **2\. Phân tích CV–JD**     | **C-03** | **Tải CV & Tiền xử lý đa phương án**       | Tải tệp PDF (giới hạn ≤ 5 MB, ≤ 5 trang, kiểm tra magic bytes) hoặc dán văn bản trực tiếp. Tự động phát hiện PDF lỗi font/dạng ảnh scan để chuyển sang nhánh Vision AI đọc nội dung; tự động phân loại loại bỏ tệp rác (is_valid_cv).                |
|                             | **C-04** | **Xác nhận dữ liệu (Human-in-the-loop)**   | Hiển thị cấu trúc CV đã bóc tách dạng JSON (Kỹ năng, Dự án, Kinh nghiệm, Học vấn) để ứng viên kiểm tra và sửa nhanh trước khi chạy chấm điểm.                                                                                                        |
|                             | **C-05** | **Phân tích Gap Mapping & Gợi ý viết lại** | Chạy che mờ PII (SĐT, email, địa chỉ) trước khi gọi LLM. Trả về điểm khớp theo trọng số _Target Level_, danh sách kỹ năng khớp/thiếu và gợi ý viết lại gạch đầu dòng theo chuẩn XYZ/STAR dùng biến giữ chỗ (\[X%\], \[N người dùng\]).               |
|                             | **C-06** | **Quản lý & So sánh phiên bản CV**         | Lưu nhiều phiên bản (v1, v2, v3...) trong cùng một Workspace và hiển thị bảng đối chiếu mức tăng/giảm điểm số giữa hai phiên bản.                                                                                                                    |
| **3\. Phỏng vấn giả lập**   | **C-07** | **Phỏng vấn thích ứng từ giao điểm CV–JD** | Sinh kịch bản phỏng vấn gồm 5–6 chủ đề bám sát dự án trên CV và yêu cầu của JD. Cho phép AI hỏi đào sâu tối đa 1–2 câu phụ mỗi chủ đề và đưa 1 gợi ý nhỏ nếu ứng viên trả lời quá ngắn hoặc bí. Chấp nhận câu trả lời song ngữ Anh–Việt tự nhiên.    |
|                             | **C-08** | **Nhập liệu Văn bản & Giọng nói**          | Hỗ trợ gõ phím và chuyển giọng nói thành văn bản qua **Web Speech API** (chạy phía trình duyệt, miễn phí), luôn cho phép người dùng rà sửa chữ trước khi bấm gửi.                                                                                    |
|                             | **C-09** | **Lưu phiên bền vững & Nén ngữ cảnh**      | Lưu từng lượt hỏi–đáp vào MongoDB để hỗ trợ khôi phục phiên (_Resume Session_) khi rớt mạng/tải lại trang, khóa trạng thái processing chống gửi trùng, cho phép kết thúc sớm vẫn xuất điểm, và áp dụng **Rolling Summary** để cố định chi phí token. |
| **4\. Chấm điểm & Tiến độ** | **C-10** | **Bảng điểm chi tiết (Scorecard)**         | Chấm từng câu trả lời trên 3 trục (_Độ chính xác kỹ thuật_, _Cấu trúc trình bày_, _Độ sát thực tế_) kèm nhận xét điểm mạnh/yếu và dàn ý câu trả lời chuẩn hóa từ chính kinh nghiệm của ứng viên.                                                     |
|                             | **C-11** | **Dashboard Tiến độ cá nhân**              | Dùng **MongoDB Aggregation Pipeline** vẽ biểu đồ tiến bộ điểm CV qua các phiên bản, diễn biến điểm phỏng vấn theo thời gian và danh sách nhóm kiến thức thường bị trừ điểm.                                                                          |

**C. Vai trò Quản trị viên (admin – role: "admin")**

Chiếm khoảng **15–20% nỗ lực phát triển**, tập trung hoàn toàn vào **quản trị vận hành và kiểm soát chi phí/độ ổn định AI**, không biến thành hệ thống quản trị nội dung (CMS) cồng kềnh:

| **Mã**   | **Tính năng MVP**                                  | **Ranh giới kỹ thuật & Quyền riêng tư**                                                                                                                                                                                                                                                               |
| -------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A-01** | **Quản lý tài khoản & Hạn mức AI (Quota)**         | Xem danh sách người dùng, khóa/mở khóa tài khoản có dấu hiệu spam và thiết lập hạn mức lượt phân tích CV / phiên phỏng vấn theo ngày (mặc định hệ thống hoặc tùy chỉnh riêng cho từng tài khoản).                                                                                                     |
| **A-02** | **Cấu hình trọng số Rubric & Bộ JD mẫu**           | Xem và điều chỉnh bảng trọng số chấm điểm theo 3 cấp độ (Intern, Fresher, Junior) lưu trong MongoDB (không hard-code trong mã nguồn); thêm/sửa/xóa bộ JD mẫu ngành CNTT (Backend, Frontend, Fullstack, Mobile) cho ứng viên dùng thử.                                                                 |
| **A-03** | **Dashboard Giám sát vận hành AI (Observability)** | Thống kê bằng Aggregation Pipeline: tổng lượt gọi LLM theo ngày, lượng token tiêu thụ ước tính, tỷ lệ PDF phải chuyển sang Vision fallback, tỷ lệ vượt qua kiểm chứng lược đồ Zod và nhật ký lỗi API (429/500). **Bắt buộc ẩn PII và không có quyền đọc CV gốc hay nội dung hội thoại của ứng viên.** |

**2\. Luận giải thiết kế: Tại sao lại chốt đúng tập tính năng này?**

Mỗi quyết định giữ lại hoặc lược bỏ một tính năng trong bản MVP trên đều xuất phát từ 5 nguyên lý thiết kế hệ thống có chủ đích:

 **Khép kín vòng lặp giá trị (Closed-Loop Utility) thay vì làm rời rạc:** Nếu chỉ làm phân tích CV hoặc chỉ làm chatbot phỏng vấn, sản phẩm sẽ rất dễ bị đánh đồng với việc dán prompt vào ChatGPT. Chuỗi tính năng **C-01 → C-06 → C-07 → C-11** tạo thành một vòng lặp có trạng thái mà chatbot đa dụng không làm được: ứng viên phát hiện lỗ hổng ở v1, sửa thành v2, bước vào phỏng vấn xoáy đúng vào dự án trong v2, nhận danh sách chủ đề yếu trên Dashboard và tiếp tục vòng cải thiện tiếp theo. Mọi dữ liệu đều nối kết với nhau trên cùng một trục JobWorkspace.

 **Tư duy FinOps & Bảo mật ngay từ đầu cho ứng dụng tích hợp LLM:** Khác với web CRUD truyền thống, mỗi thao tác người dùng ở hệ thống tích hợp LLM đều gắn trực tiếp với chi phí API và rủi ro an toàn dữ liệu. Đó là lý do:

- **guest bị chặn hoàn toàn khỏi LLM (G-03):** Chỉ cần 1 script tự động gửi yêu cầu từ khách chưa đăng nhập cũng đủ làm cạn hạn mức API trong vài phút. Dùng báo cáo mẫu tĩnh (G-01) giải quyết bài toán trải nghiệm mà chi phí bằng 0.
- **PII Masking, kiểm chứng Zod, khóa processing và Rolling Summary được xếp vào P0 (C-05, C-09):** Đây không phải tính năng "làm thêm cho đẹp", mà là rào chắn kỹ thuật tối thiểu để hệ thống không bị crash JSON, không lộ thông tin cá nhân của sinh viên và không phình chi phí token khi chấm bài.

 **Tái định nghĩa vai trò admin đúng bản chất của hệ thống AI hiện đại:** Rất nhiều đồ án sinh viên thiết kế trang Admin một cách hình thức (chỉ có bảng xem danh sách user và nút xóa), thậm chí vi phạm quyền riêng tư khi cho Admin đọc toàn bộ dữ liệu cá nhân của người dùng. Bằng cách giới hạn admin vào 3 chức năng **Quota (A-01) – Rubric động (A-02) – AI Observability (A-03)** và cấm đọc CV gốc:

- Hệ thống thể hiện được tư duy kiến trúc chuyên nghiệp (_Data-driven Rubric_ thay vì hard-code prompt, _LLM Monitoring_ để đo tỷ lệ lỗi Zod và chi phí token).
- Dữ liệu từ **A-03** cung cấp trực tiếp số liệu thực nghiệm định lượng để đưa vào chương Đánh giá kết quả trong báo cáo cuối kỳ.

 **Khai thác trọn vẹn thế mạnh kỹ thuật của MERN Stack:** Tập tính năng MVP này buộc nhóm phải sử dụng đúng những năng lực đặc trưng của MERN thay vì chỉ dùng MongoDB như một bảng lưu trữ phẳng:

- Dữ liệu CV bóc tách nhiều cấp và phiên bản (C-04, C-06) tận dụng tốt cấu trúc tài liệu lồng nhau của MongoDB.
- Hai Dashboard (C-11 và A-03) tạo đất diễn rõ ràng cho **MongoDB Aggregation Pipeline** (\$match, \$unwind, \$group, \$avg).
- Luồng xác thực JWT kết hợp kiểm tra quyền sở hữu tài nguyên (người dùng A không thể truy cập Workspace/CV của người dùng B) và phân quyền RBAC (candidate vs admin) chứng minh năng lực thiết kế middleware chuẩn trên Express.js.

 **Phù hợp với quỹ thời gian 2 người / 4 tuần nhờ loại bỏ các "hố đen kỹ thuật":** Dùng **Web Speech API** phía trình duyệt thay vì xây đường ống thu âm/gửi file audio lên máy chủ giúp nhóm vẫn có tính năng luyện nói thực tế mà không tốn thêm 1 tuần xử lý định dạng âm thanh hay chi phí Whisper API. Tương tự, đặt giới hạn 5–6 chủ đề với tối đa 1–2 câu hỏi phụ giúp thời lượng một phiên phỏng vấn gói gọn trong 10–15 phút — vừa sát thực tế luyện tập, vừa đủ nhanh để trình diễn trực tiếp trọn vẹn một vòng đời trước giảng viên.

**3\. Các tính năng chủ động loại khỏi MVP (Out-of-Scope)**

Xác định rõ những gì **không làm** quan trọng ngang bằng với danh sách tính năng sẽ làm, giúp nhóm không bị trượt tiến độ ở Tuần 2–3 và có sẵn lập luận vững chắc nếu hội đồng đặt câu hỏi mở rộng:

| **Tính năng loại khỏi MVP**                                                            | **Lý do kỹ thuật & quản trị phạm vi**                                                                                                                                                               |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vai trò Nhà tuyển dụng (HR) hoặc Mentor**                                            | Đi lệch khỏi phạm vi tên đề tài (_hỗ trợ ứng viên CNTT_), phá vỡ không gian luyện tập riêng tư và làm phình gấp đôi khối lượng CRUD không liên quan đến lõi AI.                                     |
| **Trình tạo/kéo-thả chỉnh sửa CV (CV Builder)**                                        | Xây dựng trình dựng bố cục PDF chuẩn mực rất tốn công sức Frontend nhưng không tạo ra giá trị khác biệt so với Canva/Overleaf; sản phẩm tập trung vào _phân tích và phản biện_ nội dung CV.         |
| **Gọi Video (WebRTC), phân tích cảm xúc khuôn mặt & giọng nói tổng hợp (TTS trả phí)** | Tiêu tốn lớn về băng thông, chi phí API và thời gian xử lý lỗi đa trình duyệt; dễ bị giảng viên vặn hỏi về độ chính xác khoa học của thuật toán nhận diện cảm xúc.                                  |
| **Cổng thanh toán & Gói cước thương mại (Subscription/VNPAY)**                         | Không phải trọng tâm chuyên môn của bài toán MERN + LLM; cơ chế **Quota do Admin cấu hình (A-01)** đã đủ chứng minh năng lực kiểm soát tài nguyên và sẵn sàng mở rộng sang mô hình trả phí sau này. |
| **Đăng nhập mạng xã hội (OAuth2 Google/GitHub) & Hệ thống gửi Email OTP phức tạp**     | Tăng rủi ro mất thời gian cấu hình dịch vụ bên thứ ba (SMTP/OAuth callback khi deploy) mà không đóng góp trực tiếp vào điểm kỹ thuật cốt lõi; có thể đưa vào mục _Hướng phát triển tương lai_.      |

Với ranh giới MVP khóa chặt gồm **3 tính năng Guest, 11 tính năng Candidate và 3 tính năng Admin**, nhóm có thể chuyển hóa trực tiếp danh sách mã G-01 đến A-03 thành các mục tiêu trong tệp SPEC.md và phân bổ đều cho 2 thành viên hoàn thành sạch sẽ trước mốc đóng băng tính năng ở cuối Tuần 3.