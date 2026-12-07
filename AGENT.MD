# AGENT.MD — Quy tắc làm việc cho AI Agent

Tài liệu này quy định các nguyên tắc lập trình, đồng bộ tệp, kiểm tra, commit, push và deploy cho dự án **Sổ Chăm Sóc Alice**. Tham khảo thêm cấu trúc mã nguồn trong thư mục [`docs/`](docs/architecture.md).

---

## 1. Nguyên tắc cấu trúc & đồng bộ tệp

1. **Giữ đồng bộ 2 file HTML:**
   - `index.html` và `Sổ Chăm Sóc Alice.html` **bắt buộc phải giống hệt nhau từng byte**.
   - Sau khi sửa `index.html`, luôn đồng bộ sang bản còn lại và kiểm tra:
     ```bash
     cp index.html "Sổ Chăm Sóc Alice.html"
     diff -q index.html "Sổ Chăm Sóc Alice.html"
     ```
2. **Kiến trúc Single-file:**
   - Không thêm build step (`webpack`, `vite`, `npm`...) trừ khi người dùng yêu cầu rõ ràng.
   - Giữ frontend tự chứa trong `index.html` (Tailwind CSS CDN + Vanilla JS + Canvas 2D).
3. **Cập nhật tài liệu:**
   - Khi thay đổi cấu trúc UI, biểu đồ, `localStorage` keys, API hoặc schema Google Sheet, cập nhật các file tương ứng trong `docs/`.

---

## 2. Quy tắc Coding

1. **Đa ngôn ngữ (`I18N`):**
   - Mọi nhãn giao diện mới hoặc chỉnh sửa phải cập nhật đầy đủ cả 3 ngôn ngữ `vi`, `en`, `fr` trong object `I18N`.
   - Sử dụng `data-i18n`, `data-i18n-html`, `data-i18n-placeholder` hoặc hàm `t(key, params)`.
2. **Chất lượng & tái sử dụng code:**
   - Tránh lặp logic: tách helper dùng chung (ví dụ `filterByDateRange`, `updateRangeButtonsUI`, `setupCanvas`) thay vì copy-paste giữa các biểu đồ/tab.
   - Giữ hàm gọn, single-purpose, dùng early return.
   - Luôn giữ `escapeHtml()` khi render dữ liệu người dùng vào `innerHTML`.
3. **UI/UX Mobile-first & PWA:**
   - Bảo toàn responsive layout (`max-w-2xl lg:max-w-5xl`), nút bấm đủ lớn cho mobile (`active:scale-95`), và vẽ `<canvas>` qua `setupCanvas()` để nét trên màn hình Retina/DPR cao.
   - Giữ các thuộc tính `autocomplete="off" data-lpignore="true" data-1p-ignore="true"` trên các ô nhập liệu để tránh trình duyệt bật gợi ý mật khẩu.
   - Không làm thay đổi đường dẫn `/alice/...` của PWA icons & manifest.
4. **Đồng bộ dữ liệu & An toàn:**
   - Giữ cơ chế `syncVersion`, `activeFetchController.abort()`, optimistic update và rollback khi lỗi mạng ở frontend.
   - Trong `google-apps-script.gs`, luôn giữ `LockService` trong `doPost`, định dạng text `'@'` cho cột `date`/`time`, gọi `updateSummarySheet_()` và cập nhật `CacheService` sau mỗi thay đổi.
   - **Không** commit mã PIN riêng tư thực tế của gia đình hay URL Web App cá nhân vào repo.

---

## 3. Kiểm tra trước khi Commit

Mỗi khi chỉnh sửa code, bắt buộc chạy các bước kiểm tra sau trước khi commit:

1. Kiểm tra đồng bộ 2 file HTML:
   ```bash
   diff -q index.html "Sổ Chăm Sóc Alice.html"
   ```
2. Kiểm tra cú pháp JavaScript trong `index.html`:
   ```bash
   node -e 'const fs=require("fs"); const html=fs.readFileSync("index.html","utf8"); const m=html.match(/<script>([\s\S]*?)<\/script>/g); m.forEach(s=>new Function(s.replace(/<\/?script>/g,""))); console.log("JS OK:", m.length);'
   ```
3. Kiểm tra `git status` và `git diff` để chắc chắn không lẫn file rác (như `.DS_Store`) hoặc thay đổi ngoài ý muốn.

---

## 4. Quy tắc Commit, Push & Deploy mỗi khi có chỉnh sửa

GitHub Pages của dự án (`https://github.com/h0anle/alice.git`) được deploy tự động từ nhánh `main`.

1. **Khi hoàn tất mỗi chỉnh sửa (và đã chạy bước kiểm tra ở mục 3):**
   - Stage đúng các file đã sửa (tránh `git add .` nếu có `.DS_Store` hoặc file tạm chưa track):
     ```bash
     git add index.html "Sổ Chăm Sóc Alice.html"
     # cộng thêm các file khác nếu có chỉnh sửa: google-apps-script.gs docs/ AGENT.MD GEMINI.MD ...
     ```
   - Commit với thông điệp rõ ràng, súc tích theo phong cách lịch sử repo (tiếng Anh ngắn gọn mô tả thay đổi, ví dụ: `Default dashboard to 7 days and add per-chart range filters`):
     ```bash
     git commit -m "<mô tả ngắn gọn thay đổi>"
     ```
   - Push lên nhánh `main` để kích hoạt deploy GitHub Pages ngay lập tức:
     ```bash
     git push origin main
     ```
2. **Nếu có chỉnh sửa `google-apps-script.gs`:**
   - `git push` chỉ deploy frontend tĩnh lên GitHub Pages, **không** tự cập nhật Google Apps Script.
   - Sau khi push, phải báo rõ cho người dùng (hoặc thực hiện nếu có quyền) cập nhật code vào Apps Script Editor trên Google Sheet và chọn **Deploy -> Manage deployments -> Edit -> New version -> Deploy**.
