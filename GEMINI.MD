# GEMINI.MD — Quy tắc làm việc cho Gemini / Antigravity

Tệp này cung cấp ngữ cảnh và quy tắc bắt buộc cho Gemini / Antigravity khi đọc, chỉnh sửa, commit, push và deploy dự án **Sổ Chăm Sóc Alice**. Xem chi tiết kiến trúc trong [`docs/`](docs/architecture.md) và quy tắc chung tại [`AGENT.MD`](AGENT.MD).

---

## 1. Bản đồ mã nguồn

- [`index.html`](index.html) & [`Sổ Chăm Sóc Alice.html`](Sổ%20Chăm%20Sóc%20Alice.html): Toàn bộ giao diện, CSS (Tailwind CDN), i18n (`vi`/`en`/`fr`), logic đồng bộ và vẽ 4 biểu đồ Canvas 2D. **Hai file này luôn phải giống hệt nhau.**
- [`google-apps-script.gs`](google-apps-script.gs): Backend Web App (`doGet`, `doPost`), đọc/ghi tab `Entries`, tự động cập nhật tab `Summary` (Tab #1 để Gemini đọc nhanh).
- [`manifest.webmanifest`](manifest.webmanifest) & `icons/`: Cấu hình PWA cho GitHub Pages (`/alice/`).
- `docs/`:
  - [`docs/architecture.md`](docs/architecture.md): Kiến trúc tổng thể, luồng đồng bộ & deploy.
  - [`docs/frontend-structure.md`](docs/frontend-structure.md): Cấu trúc DOM, state, `localStorage`, hàm vẽ biểu đồ.
  - [`docs/backend-apps-script.md`](docs/backend-apps-script.md): Cấu trúc Google Sheet, endpoints & cache/lock.

---

## 2. Coding Rules

1. **Đồng bộ HTML:** Sửa ở `index.html` rồi luôn chạy `cp index.html "Sổ Chăm Sóc Alice.html"` và kiểm tra `diff -q index.html "Sổ Chăm Sóc Alice.html"`.
2. **Không thêm bundler/framework nặng:** Giữ kiến trúc single-file HTML + Tailwind CDN + Vanilla JS.
3. **Đa ngôn ngữ đầy đủ:** Mọi text UI mới/sửa đều phải có đủ `vi`, `en`, `fr` trong `I18N`.
4. **Hạn chế trùng lặp code:** Dùng helper chung (`filterByDateRange`, `updateRangeButtonsUI`, `setupCanvas`, `t`, `escapeHtml`).
5. **Bảo vệ dữ liệu & UI:**
   - Luôn `escapeHtml()` khi chèn chuỗi vào HTML.
   - Giữ `autocomplete="off" data-lpignore="true" data-1p-ignore="true"` trên input nhập liệu.
   - Bảo toàn `syncVersion`, `LockService`, định dạng `'@'` cho cột `date`/`time`, và `updateSummarySheet_()`.
   - Không đưa bí mật/PIN thực tế của người dùng vào git.
6. **Cập nhật docs:** Khi thay đổi kiến trúc, schema, key lưu trữ hoặc hành vi chính, cập nhật tài liệu trong `docs/`.

---

## 3. Verification, Commit, Push & Deploy Workflow

Mỗi khi có chỉnh sửa code trong dự án, thực hiện đầy đủ trình tự sau:

1. **Kiểm tra trước khi commit:**
   ```bash
   cp index.html "Sổ Chăm Sóc Alice.html"
   diff -q index.html "Sổ Chăm Sóc Alice.html"
   node -e 'const fs=require("fs"); const html=fs.readFileSync("index.html","utf8"); const m=html.match(/<script>([\s\S]*?)<\/script>/g); m.forEach(s=>new Function(s.replace(/<\/?script>/g,""))); console.log("JS OK:", m.length);'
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
