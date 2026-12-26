# GEMINI.MD — Quy tắc làm việc cho Gemini / Antigravity

Tệp này cung cấp ngữ cảnh và quy tắc bắt buộc cho Gemini / Antigravity khi đọc, chỉnh sửa, commit, push và deploy dự án **Sổ Chăm Sóc Alice**. Xem chi tiết kiến trúc trong [`docs/`](docs/architecture.md) và quy tắc chung tại [`AGENT.MD`](AGENT.MD).

---

## 1. Bản đồ mã nguồn

- [`index.html`](index.html): Giao diện HTML + Tailwind CSS CDN, nạp entrypoint ES module [`js/app.js`](js/app.js).
- `js/`: Các ES module thuần trình duyệt (zero build step, đồ thị phụ thuộc không vòng lặp):
  - `config.js`, `i18n-data.js`, `entries.js`, `i18n.js`, `analytics.js` (pure modules)
  - `store.js`, `dom.js`, `ui.js`, `history.js`, `charts.js`, `sync.js`, `modals.js`, `app.js` (runtime & UI modules)
- [`google-apps-script.gs`](google-apps-script.gs): Backend Web App (`doGet`, `doPost`), đọc/ghi tab `Entries`, tự động cập nhật tab `Summary` (Tab #1 để Gemini đọc nhanh).
- [`tests/`](tests/): Bộ kiểm thử `node --test` không phụ thuộc ngoài (`frontend.test.mjs`, `backend.test.mjs`).
- [`manifest.webmanifest`](manifest.webmanifest) & `icons/`: Cấu hình PWA cho GitHub Pages (`/alice/`).
- `docs/`:
  - [`docs/architecture.md`](docs/architecture.md): Kiến trúc tổng thể, luồng đồng bộ & deploy.
  - [`docs/frontend-structure.md`](docs/frontend-structure.md): Cấu trúc DOM, state, `localStorage`, hàm vẽ biểu đồ.
  - [`docs/backend-apps-script.md`](docs/backend-apps-script.md): Cấu trúc Google Sheet, endpoints & cache/lock.

---

## 2. Coding Rules

1. **Kiến trúc ES Modules thuần (không bundler/framework):** Giữ `index.html` + Tailwind CDN + native ES modules trong `js/*.js` (import tương đối `./...`, không vòng lặp phụ thuộc, không thêm `npm` hay build step). Mỗi khi sửa `js/*.js` hoặc đổi/xóa DOM ID trong `index.html`, tăng đồng bộ `?v=...` trong `<script type="importmap">` và `<script type="module" src="./js/app.js?v=...">` ở `index.html` để tránh lỗi cache JS cũ với HTML mới trên GitHub Pages.
2. **Đa ngôn ngữ đầy đủ:** Mọi text UI mới/sửa đều phải có đủ `vi`, `en`, `fr` trong `I18N` (`js/i18n-data.js`).
3. **Hạn chế trùng lặp code:** Dùng helper chung (`filterByDateRange`, `updateRangeButtonsUI`, `setupCanvas`, `t`, `escapeHtml`, `buildValidatedEntry`, `postGasAction`).
4. **Bảo vệ dữ liệu & UI:**
   - Luôn `escapeHtml()` khi chèn chuỗi vào HTML.
   - Giữ `autocomplete="off" data-lpignore="true" data-1p-ignore="true"` trên input nhập liệu.
   - Bảo toàn `syncVersion`, `LockService`, định dạng `'@'` cho cột `date`/`time`, và `updateSummarySheet_()`.
   - Không đưa bí mật/PIN thực tế của người dùng vào git.
5. **Cập nhật docs:** Khi thay đổi kiến trúc, schema, key lưu trữ hoặc hành vi chính, cập nhật tài liệu trong `docs/`.

---

## 3. Verification, Commit, Push & Deploy Workflow

Mỗi khi có chỉnh sửa code trong dự án, thực hiện đầy đủ trình tự sau:

1. **Kiểm tra trước khi commit:**
   ```bash
   node --check js/*.js
   node --test
   git status -s
   ```
2. **Commit các thay đổi hợp lệ (loại trừ `.DS_Store`):**
   ```bash
   git add <danh-sach-file-da-sua>
   git commit -m "<thong-diep-commit-ro-rang>"
   ```
3. **Push & Deploy GitHub Pages:**
   - Repo deploy trực tiếp từ nhánh `main` của `origin` (`https://github.com/h0anle/alice.git`).
   ```bash
   git push origin main
   ```
4. **Deploy Apps Script (nếu có sửa `google-apps-script.gs`):**
   - Nhắc rõ người dùng cập nhật mã nguồn trên Google Apps Script Editor và tạo phiên bản Web App mới (**Deploy -> Manage deployments -> Edit -> New version -> Deploy**).
