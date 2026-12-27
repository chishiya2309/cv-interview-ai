# Hướng dẫn Triển khai (Deploy) CV-Interview AI lên AWS EC2 & Vercel

Tài liệu này hướng dẫn từng bước triển khai dự án **CV-Interview AI** (Monorepo MERN + LLM) lên môi trường Production theo kiến trúc:
- **Frontend (React 19 + Vite 8):** Triển khai trên **Vercel** (HTTPS tự động — bắt buộc cho Web Speech API).
- **Backend (Node.js + Express 4 + AI Orchestration):** Triển khai trên **AWS EC2 (Ubuntu 24.04 LTS)**, quản lý tiến trình bằng **PM2**, reverse proxy & HTTPS bằng **Nginx + Certbot (Let's Encrypt)**.
- **Database:** **MongoDB Atlas** (Replica Set M0 Free trở lên).

---

## 1. Sơ đồ Kiến trúc Triển khai

```text
[Trình duyệt Người dùng]
   │
   ├── HTTPS (443) ──▶ [Vercel CDN] (Frontend: https://your-app.vercel.app)
   │
   └── HTTPS API + HttpOnly Cookie (443)
          │
          ▼
     [AWS EC2 - Nginx Reverse Proxy + SSL] (https://cv-ai-api.duckdns.org)
          │  (proxy_pass http://127.0.0.1:5000)
          ▼
     [PM2 -> Node.js Express Server (:5000)]
          ├──▶ [MongoDB Atlas] (Whitelist Elastic IP của EC2)
          └──▶ [LLM API] (Gemini 2.5 Flash / OpenAI-compatible)
```

> **Tại sao không gọi trực tiếp `http://<EC2_IP>:5000` từ Vercel?**  
> 1. Frontend trên Vercel chạy **HTTPS** (`https://your-app.vercel.app`), trình duyệt sẽ chặn lỗi **Mixed Content** nếu gọi sang Backend `http://`.  
> 2. Trong `server/src/utils/token.js`, Refresh Token Cookie ở `production` dùng `httpOnly: true, secure: true, sameSite: 'none'`, bắt buộc Backend phải có **HTTPS** hợp lệ.  
> **Giải pháp 0 đồng (không cần mua tên miền):** Lấy 1 subdomain miễn phí tại **DuckDNS** (ví dụ `cv-ai-api.duckdns.org`) trỏ về IP EC2 rồi cấp chứng chỉ SSL miễn phí bằng **Certbot**.

---

## 2. Chuẩn bị trước khi Deploy (Không cần mua tên miền)

1. **Tài khoản cần có:** GitHub (chứa mã nguồn), AWS (EC2), Vercel, MongoDB Atlas, và API Key LLM (`GEMINI_API_KEY` hoặc `OPENAI_COMPAT_API_KEY`).
2. **Lấy tên miền miễn phí cho Backend EC2 bằng DuckDNS (1 phút):**
   - Truy cập [https://www.duckdns.org](https://www.duckdns.org) và đăng nhập nhanh bằng tài khoản GitHub/Google.
   - Ở mục **sub domain**, nhập tên bạn muốn (ví dụ `cv-ai-api`) → nhấn **add domain** → bạn sẽ có `cv-ai-api.duckdns.org`.
   - Sau khi tạo EC2 và có **Elastic IP** ở Bước 2, dán IP đó vào ô **current ip** trên DuckDNS rồi nhấn **update ip**.
3. **Kiểm tra cấu hình SPA Rewrite cho Vercel:**  
   Tạo tệp `vercel.json` ở **thư mục gốc repo** để React Router không bị lỗi `404` khi nhấn F5 ở các trang con (`/workspaces/...`, `/interviews/...`):

```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

Push tệp `vercel.json` lên nhánh chính (`main`) trên GitHub trước khi deploy Vercel.

---

## 3. Bước 1 — Cấu hình MongoDB Atlas

1. Đăng nhập **MongoDB Atlas** → Chọn Cluster của dự án.
2. Vào **Database Access**: Tạo tài khoản database riêng cho production (ví dụ `cv_ai_prod`) với quyền `Read and write to any database`.
3. Vào **Network Access** → **Add IP Address**:
   - Sau khi tạo EC2 và gắn **Elastic IP** ở Bước 2, thêm chính xác địa chỉ `<EC2_ELASTIC_IP>/32` vào danh sách cho phép *(không khuyến khích mở `0.0.0.0/0` ở production)*.
4. Vào **Database → Connect → Drivers** để lấy chuỗi kết nối dạng:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cv_interview_prod?retryWrites=true&w=majority
   ```

---

## 4. Bước 2 — Khởi tạo & Cấu hình AWS EC2 (Backend)

### 4.1. Tạo EC2 Instance từng bước trên AWS Console

#### Bước 4.1.1 — Chọn Region & Mở màn hình tạo máy chủ
1. Đăng nhập [AWS Management Console](https://console.aws.amazon.com).
2. Ở **góc trên bên phải**, đổi Region sang **Asia Pacific (Singapore) `ap-southeast-1`** (gần Việt Nam nhất, độ trễ thấp nhất).
3. Gõ `EC2` vào thanh tìm kiếm trên cùng → chọn dịch vụ **EC2**.
4. Tại trang EC2 Dashboard, nhấn nút màu cam **Launch instance**.

#### Bước 4.1.2 — Cấu hình thông số Instance
Điền lần lượt các mục từ trên xuống dưới:

1. **Name and tags:**
   - **Name:** `cv-interview-ai-backend`
2. **Application and OS Images (Amazon Machine Image):**
   - Nhấn chọn biểu tượng **Ubuntu**.
   - Giữ mặc định **Ubuntu Server 24.04 LTS (HVM), SSD Volume Type** (`64-bit (x86)`, có nhãn *Free tier eligible*).
3. **Instance type:**
   - Chọn **`t2.micro`** hoặc **`t3.micro`** (có nhãn *Free tier eligible* — 1 vCPU, 1 GiB RAM). *(Sẽ tạo thêm 2GB Swap ở bước 4.2 để cài npm mượt mà).*
4. **Key pair (login):**
   - Nhấn **Create new key pair**:
     - **Key pair name:** `cv-ai-key`
     - **Key pair type:** `RSA`
     - **Private key file format:** `.pem`
   - Nhấn **Create key pair** → trình duyệt tự tải file `cv-ai-key.pem` về máy tính. **Cất kỹ file này** (chỉ tải được 1 lần duy nhất).
5. **Network settings (Firewall / Security Group):**
   - Giữ chọn **Create security group** và **tick đủ 3 ô**:
     - `[x]` **Allow SSH traffic from** → chọn `My IP` *(nếu bạn hay đổi Wi-Fi/4G thì tạm chọn `Anywhere 0.0.0.0/0`)*
     - `[x]` **Allow HTTPS traffic from the internet** (mở cổng `443`)
     - `[x]` **Allow HTTP traffic from the internet** (mở cổng `80`)
   - Bảng cổng chuẩn sau khi cấu hình:
     | Type | Port | Source | Mục đích |
     | :--- | :---: | :--- | :--- |
     | SSH | `22` | My IP / `0.0.0.0/0` | Kết nối quản trị máy chủ |
     | HTTP | `80` | `0.0.0.0/0` | Xác thực Certbot & chuyển hướng sang HTTPS |
     | HTTPS | `443` | `0.0.0.0/0` | Nhận request API từ Frontend Vercel |
     *(Không cần mở cổng `5000` ra ngoài Internet vì Nginx sẽ proxy nội bộ).*
6. **Configure storage:**
   - Sửa `8` GiB thành **`20` GiB**, loại **`gp3`** *(AWS Free Tier miễn phí tới 30 GiB ổ cứng EBS nên chọn 20 GiB vẫn hoàn toàn miễn phí và thoải mái lưu log/swap)*.
7. Nhấn nút cam **Launch instance** ở cột bên phải → nhấn **View all instances**.
8. Chờ 1–2 phút đến khi cột **Instance state** chuyển sang xanh lá **Running** và **Status check** là **2/2 checks passed**.

#### Bước 4.1.3 — Gắn Elastic IP (IP tĩnh, không bị đổi khi restart)
1. Ở menu bên trái trang EC2 → kéo xuống mục **Network & Security** → chọn **Elastic IPs**.
2. Nhấn nút cam **Allocate Elastic IP address** → giữ nguyên mặc định → nhấn **Allocate**.
3. Nhấn vào địa chỉ IP mới được cấp → nhấn **Actions → Associate Elastic IP address**:
   - **Resource type:** `Instance`
   - **Instance:** chọn `cv-interview-ai-backend`
   - Nhấn **Associate**.
4. Copy địa chỉ **Allocated IPv4 address** (Elastic IP) này và thực hiện ngay 2 việc:
   - Dán vào mục **current ip** trên **DuckDNS** (`cv-ai-api.duckdns.org`) → nhấn **update ip**.
   - Thêm `<EC2_ELASTIC_IP>/32` vào **MongoDB Atlas → Network Access**.

*(Lưu ý chi phí: Từ 2024 AWS tính phí rất nhỏ ~$0.005/giờ cho IPv4 công cộng trên EC2; khi kết thúc đồ án không dùng nữa hãy nhớ Release Elastic IP và Terminate Instance để tránh phát sinh phí).*

### 4.2. Kết nối SSH & Cài đặt môi trường trên EC2

**Cách A — Kết nối bằng Windows PowerShell (Khuyên dùng):**  
Mở PowerShell tại thư mục chứa file `cv-ai-key.pem` và chạy:
```powershell
ssh -i .\cv-ai-key.pem ubuntu@<EC2_ELASTIC_IP>
```
*(Lần đầu kết nối sẽ hỏi `Are you sure you want to continue connecting (yes/no)?` → gõ `yes` rồi Enter).*

> **Nếu Windows báo lỗi `WARNING: UNPROTECTED PRIVATE KEY FILE!`**, chạy 3 lệnh sau trong PowerShell để khóa quyền file `.pem` rồi SSH lại:
> ```powershell
> icacls .\cv-ai-key.pem /inheritance:r
> icacls .\cv-ai-key.pem /grant:r "$($env:USERNAME):R"
> ssh -i .\cv-ai-key.pem ubuntu@13.214.105.195
> ```

**Cách B — Kết nối nhanh ngay trên trình duyệt (Không cần file `.pem`):**  
Vào **EC2 → Instances** → chọn `cv-interview-ai-backend` → nhấn nút **Connect** ở góc trên → tab **EC2 Instance Connect** → nhấn **Connect**.

Sau khi đã vào được terminal Ubuntu (`ubuntu@ip-...:~$`), chạy lần lượt các lệnh sau:

```bash
# 1. Cập nhật hệ thống
sudo apt update && sudo apt upgrade -y

# 2. Tạo 2GB Swap (tránh tràn RAM trên t2.micro/t3.micro khi chạy npm install)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 3. Cài đặt Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git nginx certbot python3-certbot-nginx

# Kiểm tra phiên bản
node -v
npm -v

# 4. Cài PM2 toàn cục để chạy nền và tự khởi động lại khi crash/reboot
sudo npm install -g pm2
```

### 4.3. Clone mã nguồn & Cấu hình `.env` trên EC2

```bash
# Clone repo về /var/www/cv-interview-ai
sudo mkdir -p /var/www
sudo chown -R $USER:$USER /var/www
cd /var/www
git clone https://github.com/chishiya2309/cv-interview-ai.git cv-interview-ai
cd cv-interview-ai

# Cài đặt dependencies cho workspace server và shared (bỏ qua husky ở production)
HUSKY=0 npm install --workspace=shared --workspace=server --omit=dev
```

Tạo tệp `.env` ở thư mục gốc `/var/www/cv-interview-ai/.env`:
```bash
nano /var/www/cv-interview-ai/.env
```

Điền nội dung sau (thay thế các giá trị thực tế của bạn):

```env
NODE_ENV=production
PORT=5000

# URL Frontend miễn phí của Vercel (KHÔNG có dấu / ở cuối — sẽ cập nhật lại sau khi deploy Vercel)
CLIENT_ORIGIN=https://your-app.vercel.app

# MongoDB Atlas Production URI
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/cv_interview_prod?retryWrites=true&w=majority

# Tạo chuỗi ngẫu nhiên >= 32 ký tự bằng lệnh: openssl rand -hex 32
JWT_ACCESS_SECRET=<chuoi_bi_mat_ngau_nhien_64_ky_tu>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_DAYS=7

# Tài khoản Admin khởi tạo (đổi mật khẩu mạnh!)
SEED_ADMIN_EMAIL=admin@yourdomain.com
SEED_ADMIN_PASSWORD=<MatKhauAdminManh123!>
SEED_ADMIN_NAME=System Administrator

# Chọn nhà cung cấp LLM: gemini hoặc openai_compatible
LLM_PROVIDER=gemini
GEMINI_API_KEY=<your_gemini_api_key>
GEMINI_MODEL=gemini-2.5-flash

# (Nếu dùng LLM_PROVIDER=openai_compatible thì cấu hình 3 dòng dưới)
# OPENAI_COMPAT_BASE_URL=https://...
# OPENAI_COMPAT_API_KEY=<your_api_key>
# OPENAI_COMPAT_MODEL=claude-haiku-4-5
```

> Lưu file trong `nano`: nhấn `Ctrl + O` → `Enter` → `Ctrl + X`.  
> Khóa quyền đọc file `.env`: `chmod 600 /var/www/cv-interview-ai/.env`.

### 4.4. Khởi chạy Backend bằng PM2

```bash
cd /var/www/cv-interview-ai
pm2 start server/src/server.js --name cv-interview-api

# Kiểm tra log khởi động (phải thấy kết nối MongoDB Atlas & Listening on port 5000)
pm2 logs cv-interview-api --lines 30

# Lưu cấu hình để tự khởi động lại nếu EC2 reboot
pm2 save
pm2 startup
# (Copy và chạy lệnh sudo mà `pm2 startup` in ra màn hình)
```

Kiểm tra nhanh nội bộ trên EC2:
```bash
curl http://127.0.0.1:5000/api/v1/health
# Kỳ vọng trả về: {"success":true,"data":{"status":"ok","service":"cv-interview-ai-server","version":"1.0.0"}}
```

### 4.5. Cấu hình Nginx Reverse Proxy & Cấp chứng chỉ SSL (HTTPS)

Tạo file cấu hình Nginx cho subdomain DuckDNS của bạn (thay `cv-ai-api.duckdns.org` bằng tên bạn đã tạo):
```bash
sudo nano /etc/nginx/sites-available/cv-interview-api
```

Dán nội dung sau *(đã tinh chỉnh `client_max_body_size` cho file PDF 5MB và `proxy_read_timeout` cho các tác vụ LLM lâu)*:

```nginx
server {
    listen 80;
    server_name cv-ai-api.duckdns.org;

    # Cho phép tải tệp CV PDF tối đa 5MB (mặc định Nginx chỉ 1MB -> sẽ lỗi 413)
    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Tăng timeout cho các API gọi LLM (Phân tích CV, Phỏng vấn, Chấm Scorecard)
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }
}
```

Kích hoạt cấu hình Nginx và cấp SSL miễn phí bằng Certbot:
```bash
sudo ln -s /etc/nginx/sites-available/cv-interview-api /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

# Cấp SSL HTTPS tự động (nhập email & chọn đồng ý chuyển hướng HTTP -> HTTPS)
sudo certbot --nginx -d cv-ai-api.duckdns.org
```

Kiểm tra lại từ trình duyệt bất kỳ:  
Truy cập `https://cv-ai-api.duckdns.org/api/v1/health` → Phải hiển thị JSON `status: "ok"` có biểu tượng khóa xanh HTTPS.

---

## 5. Bước 3 — Deploy Frontend lên Vercel (Monorepo)

Vì dự án sử dụng **npm workspaces** (`client/` import trực tiếp `@cv-ai/shared`), cần cấu hình Vercel build từ **thư mục gốc repo** như sau:

1. Đăng nhập [Vercel](https://vercel.com) → **Add New → Project** → Import repository GitHub của bạn.
2. Trong mục **Configure Project**, thiết lập chính xác:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `./` *(để mặc định thư mục gốc repo, KHÔNG chọn `client` để npm workspaces liên kết được `@cv-ai/shared`)*
   - **Build and Output Settings** (bật Override):
     - **Install Command:** `HUSKY=0 npm install`
     - **Build Command:** `npm run build:client`
     - **Output Directory:** `client/dist`
3. Trong mục **Environment Variables**, thêm biến:
   | Name | Value |
   | :--- | :--- |
   | `VITE_API_BASE_URL` | `https://cv-ai-api.duckdns.org/api/v1` |
   | `VITE_ENABLE_MSW` | `false` |
4. Nhấn **Deploy** và chờ Vercel build xong.
5. **Cập nhật URL Vercel vào Backend EC2:**
   - Sau khi deploy xong, Vercel sẽ cấp URL dạng `https://cv-interview-ai.vercel.app` (bạn có thể đổi tên đẹp hơn trong **Settings → Domains** của Vercel miễn phí với đuôi `.vercel.app`).
   - SSH lại vào EC2, cập nhật đúng URL đó vào `CLIENT_ORIGIN` trong `/var/www/cv-interview-ai/.env` (không có dấu `/` ở cuối), rồi khởi động lại:
     ```bash
     pm2 restart cv-interview-api
     ```

> **Phương án dự phòng (Không cần tạo DuckDNS & không cần cài SSL trên EC2):**  
> Nếu bạn muốn bỏ qua luôn bước DuckDNS/Certbot, có thể dùng **Vercel Rewrites** để chuyển tiếp `/api/v1/*` trực tiếp sang `http://<EC2_ELASTIC_IP>/api/v1/*` (và đặt `VITE_API_BASE_URL=/api/v1` trên Vercel). Tuy nhiên gói Vercel Free giới hạn kích thước request proxy tối đa **4.5 MB** (thấp hơn mức 5MB của app) và có thể bị timeout nếu LLM trả lời quá lâu, nên **cách dùng DuckDNS + HTTPS ở trên vẫn ổn định hơn cho đồ án**.

---

## 6. Quy trình Cập nhật Code sau này (Redeploy)

- **Frontend (Vercel):** Tự động build & deploy mỗi khi bạn `git push` lên nhánh `main`.
- **Backend (EC2):** SSH vào EC2 và chạy:
  ```bash
  cd /var/www/cv-interview-ai
  git pull origin main
  HUSKY=0 npm install --workspace=shared --workspace=server --omit=dev
  pm2 restart cv-interview-api
  pm2 logs cv-interview-api --lines 20
  ```

---

## 7. Checklist Kiểm thử sau Deploy & Xử lý Sự cố thường gặp

### Checklist Nghiệm thu (Smoke Test)
- [ ] Mở `https://your-app.vercel.app` → Trang Landing hiển thị Sample Report, có khóa xanh HTTPS, không có lỗi Console/CORS.
- [ ] Đăng ký tài khoản mới → Đăng nhập → Nhấn **F5 tải lại trang** → Vẫn giữ nguyên trạng thái đăng nhập (chứng minh `HttpOnly` Refresh Cookie hoạt động đúng qua HTTPS).
- [ ] Tạo Job Workspace → Tải 1 tệp CV PDF → Xác nhận JSON → Chạy phân tích CV–JD.
- [ ] Bắt đầu phiên phỏng vấn → Kiểm tra nút **Micro (Web Speech API)** hoạt động trên HTTPS (Chrome/Edge).
- [ ] Tải lại trang khi đang ở `/workspaces/...` hoặc `/interviews/...` → Không bị lỗi `404` của Vercel.

### Bảng Xử lý Lỗi Thường gặp

| Triệu chứng lỗi | Nguyên nhân phổ biến | Cách khắc phục |
| :--- | :--- | :--- |
| **Lỗi CORS trên Console** | `CLIENT_ORIGIN` trên EC2 sai URL hoặc thừa dấu `/` ở cuối (vd `...vercel.app/`). | Sửa chính xác `CLIENT_ORIGIN=https://your-app.vercel.app` trong `.env` trên EC2 rồi `pm2 restart cv-interview-api`. |
| **Đăng nhập được nhưng bấm F5 bị văng ra ngoài** | Backend chưa chạy HTTPS hoặc trình duyệt (Safari / chế độ Ẩn danh) chặn Third-Party Cookie giữa `.vercel.app` và `.duckdns.org`. | Đảm bảo `VITE_API_BASE_URL` dùng `https://`. Khi demo trên Chrome/Edge ở chế độ thường sẽ hoạt động ổn định; nếu cần chạy cả trên Safari/Ẩn danh thì dùng phương án **Vercel Rewrites** (`/api/v1/*`) để gộp về cùng 1 origin `*.vercel.app`. |
| **Certbot báo lỗi không xác thực được `cv-ai-api.duckdns.org`** | Chưa cập nhật IP EC2 trên DuckDNS hoặc chưa mở cổng `80` trong Security Group EC2. | Kiểm tra `ping cv-ai-api.duckdns.org` đã ra đúng `<EC2_ELASTIC_IP>` và cổng `80`/`443` đã mở trong AWS Security Group chưa. |
| **Upload PDF báo lỗi `413 Payload Too Large`** | Nginx mặc định giới hạn body là `1MB`. | Kiểm tra dòng `client_max_body_size 10M;` trong file cấu hình Nginx rồi `sudo systemctl reload nginx`. |
| **Phân tích CV / Phỏng vấn bị `504 Gateway Timeout`** | Nginx cắt kết nối sau 60s khi LLM xử lý lâu. | Tăng `proxy_read_timeout 120s;` trong Nginx và reload. |
| **Vercel build lỗi không tìm thấy `@cv-ai/shared`** | Đặt Root Directory là `client` thay vì `./`. | Đổi Root Directory về `./`, Build Command là `npm run build:client`, Output Directory là `client/dist`. |
| **F5 ở trang con trên Vercel báo `404 NOT_FOUND`** | Thiếu file `vercel.json` cấu hình rewrite SPA. | Tạo `vercel.json` ở thư mục gốc repo theo Mục 2 và push lại lên GitHub. |
| **PM2 báo lỗi kết nối MongoDB Atlas** | Chưa whitelist Elastic IP của EC2 trên Atlas. | Thêm `<EC2_ELASTIC_IP>/32` vào mục Network Access của MongoDB Atlas. |
