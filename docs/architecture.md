# Kiến trúc hệ thống — Sổ Chăm Sóc Alice

Ứng dụng web theo dõi chăm sóc bé Alice (uống sữa, ăn dặm, cân nặng, đi ngoài, uống thuốc) với dashboard phân tích tăng trưởng và đồng bộ 2 chiều qua Google Sheets.

## 1. Cấu trúc thư mục & tệp

```text
ALICE/
├── index.html                   # Ứng dụng web chính (HTML + Tailwind CDN + nạp ./js/app.js)
├── js/                          # Các ES module thuần trình duyệt (zero build step)
│   ├── config.js                # Hằng số, localStorage keys, WHO_GIRLS_WEIGHT, TAB_CONFIG
│   ├── i18n-data.js             # Từ điển đa ngôn ngữ vi / en / fr
│   ├── entries.js               # Pure helpers: định dạng, parse, sắp xếp, validate & lọc ngày
│   ├── i18n.js                  # Hàm t(), formatAliceAge, bản địa hóa nhãn & tiêu đề bản ghi
│   ├── analytics.js             # Chuỗi ngày/cân nặng, nội suy WHO, tương quan Pearson, MA7
│   ├── store.js                 # State ứng dụng & truy cập cấu hình localStorage
│   ├── dom.js                   # Tham chiếu DOM tập trung (dom + initDom)
│   ├── ui.js                    # Banner, toast, stepper, bộ chọn nhanh & cập nhật UI nhập liệu
│   ├── history.js               # Render danh sách lịch sử nhóm theo ngày
│   ├── charts.js                # Dashboard KPIs & vẽ 4 biểu đồ Canvas 2D
│   ├── sync.js                  # Đồng bộ 2 chiều với Apps Script, chuyển tab & đổi ngôn ngữ
│   ├── modals.js                # Modal Sửa, Xóa, Cài đặt & chia sẻ link nhanh
│   └── app.js                   # Entrypoint khởi tạo ứng dụng, form listeners & auto-sync
├── google-apps-script.gs        # Backend Google Apps Script (Web App API + đồng bộ Sheet)
├── manifest.webmanifest         # Cấu hình PWA (name, icons, display standalone)
├── .nojekyll                    # Tắt Jekyll processing khi deploy lên GitHub Pages
├── favicon.ico                  # Icon trình duyệt
├── apple-touch-icon.png         # Icon iOS home screen (gốc)
├── icons/                       # Bộ icon PWA (favicon-32, icon-192, icon-512, apple-touch-icon)
├── docs/                        # Tài liệu cấu trúc code
│   ├── architecture.md          # Tổng quan kiến trúc & luồng dữ liệu
│   ├── frontend-structure.md    # Chi tiết cấu trúc index.html & js/*.js
│   └── backend-apps-script.md   # Chi tiết API & cấu trúc google-apps-script.gs
├── tests/                       # Bộ kiểm thử tự động không phụ thuộc ngoài (node --test)
│   ├── frontend.test.mjs        # Kiểm thử ES modules, đồ thị import, DOM IDs, I18N & analytics
│   └── backend.test.mjs         # Kiểm thử Apps Script (mock Sheet/Cache/Lock)
├── .gitignore                   # Bỏ qua .DS_Store
├── AGENT.MD                     # Quy tắc coding, module & commit/push/deploy cho AI Agent
└── GEMINI.MD                    # Quy tắc tương đương dành riêng cho Gemini / Antigravity
```

## 2. Công nghệ sử dụng

- **Frontend:** HTML (`index.html`) + Native Browser ES Modules (`js/*.js`), không dùng build tool hay bundler:
  - **UI Styling:** Tailwind CSS qua CDN (`https://cdn.tailwindcss.com`) + font `Inter` từ Google Fonts.
  - **Logic & Biểu đồ:** Vanilla JavaScript ES modules + HTML5 `<canvas>` 2D (tự scale theo `devicePixelRatio` qua `setupCanvas`).
  - **Lưu trữ cục bộ:** `localStorage` để cache danh sách bản ghi và cấu hình kết nối.
  - **PWA:** `manifest.webmanifest` với đường dẫn gốc `/alice/` (phù hợp GitHub Pages repo `h0anle/alice`).
- **Backend:** Google Apps Script (`google-apps-script.gs`) gắn với một Google Sheet:
  - Tab `Entries`: lưu toàn bộ bản ghi thô (mới nhất ở trên cùng).
  - Tab `Summary` (tab #1): tự động tổng hợp số liệu mới nhất để trợ lý Gemini đọc nhanh.
  - Bảo vệ ghi đồng thời bằng `LockService` và tăng tốc đọc bằng `CacheService` (TTL 15 giây).

## 3. Luồng dữ liệu & đồng bộ 2 chiều

1. **Khởi động (`DOMContentLoaded`):**
   - Khôi phục ngôn ngữ (`LANG_KEY`), đọc cấu hình chia sẻ qua URL hash (`#gas=...&pin=...`) nếu có.
   - Đọc cache `localStorage` (`STORAGE_ENTRIES_KEY`) để hiển thị ngay lập tức.
   - Nếu đã kết nối Web App (`GAS_URL_KEY`), gọi `fetchEntries()` (`GET ?action=list&days=all`).
2. **Tạo / Sửa / Xóa bản ghi:**
   - Cập nhật lạc quan (optimistic update) vào `allEntries` & `localStorage`, đồng thời tăng `syncVersion` và hủy request nền đang chạy (`activeFetchController.abort()`).
   - Gửi `POST` (`Content-Type: text/plain;charset=utf-8` để tránh CORS preflight của Apps Script) với `action: 'add' | 'update' | 'delete'`.
   - Nếu có lỗi mạng/timeout (`WRITE_TIMEOUT_MS = 20000`), rollback về `prevEntries`.
3. **Tự động đồng bộ giữa 2 thiết bị:**
   - Tự động gọi `fetchEntries(false, { silent: true })` mỗi `AUTO_SYNC_INTERVAL_MS` (15 giây) khi tab đang `visible`.
   - Khi quay lại app (`visibilitychange`, `focus`, `pageshow`, `online`), `triggerResumeSync()` kích hoạt đồng bộ lại (debounce 1.5 giây).

## 4. Quy trình Deploy

- **Frontend (GitHub Pages):**
  - Remote: `https://github.com/h0anle/alice.git`, nhánh `main`.
  - Mỗi lần push lên `origin main`, GitHub Pages tự động publish `index.html` và tài nguyên tĩnh tại `/alice/`.
- **Kiểm thử tự động:** Chạy `node --check js/*.js && node --test` để kiểm tra cú pháp ES module, đồ thị phụ thuộc không vòng lặp, ánh xạ DOM IDs, đối chiếu khóa `I18N` (`vi`/`en`/`fr`), helper thuần túy và mô phỏng endpoint Apps Script.
- **Backend (Google Apps Script):**
  - Khi chỉnh sửa `google-apps-script.gs`, cần dán code mới vào trình soạn thảo Apps Script trên Google Sheet và chọn **Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy**.
