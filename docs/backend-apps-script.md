# Cấu trúc Backend (`google-apps-script.gs`)

Backend chạy dưới dạng Google Apps Script Web App gắn với Google Sheet của gia đình (thực thi dưới quyền `Execute as: Me`, truy cập `Anyone`, xác thực bằng `FAMILY_PIN`).

## 1. Cấu hình & Cấu trúc Google Sheet

- **Hằng số cấu hình:**
  - `SPREADSHEET_ID`: Để trống khi script gắn trực tiếp với Google Sheet hiện tại (`getActiveSpreadsheet()`), hoặc tự tạo sheet mới và lưu ID vào `PropertiesService`.
  - `SHEET_NAME = 'Entries'`
  - `SUMMARY_SHEET_NAME = 'Summary'`
  - `FAMILY_PIN`: Mã PIN gia đình kiểm tra qua `verifyPin_(pin)`.
  - `HEADERS`: `['id', 'mode', 'date', 'time', 'amount', 'unit', 'category', 'title', 'notes', 'createdAt']` (10 cột).
  - `CACHE_KEY = 'alice_entries_snapshot_v1'`, `CACHE_TTL_SEC = 15`.
  - `DEFAULT_TIMEZONE = 'Europe/Paris'`, `ALICE_BIRTH_DATE = '2026-09-04'`, `PARTIAL_START_DATE = '2026-09-05'`, `SUMMARY_COLS = 8`.

- **Tab `Entries`:**
  - Hàng 1: `HEADERS` (đóng băng hàng 1).
  - Cột `C` (`date`) và `D` (`time`) đặt định dạng text `'@'` để Google Sheets không tự chuyển thành đối tượng Date/Serial gây lệch định dạng.
  - Dữ liệu mới được chèn vào hàng 2 (`insertRowBefore(2)`), toàn bộ bản ghi đọc ra được sắp xếp giảm dần theo `date`, `time`, `createdAt`.

- **Tab `Summary` (Tab #1):**
  - Luôn được giữ ở vị trí đầu tiên (`moveActiveSheet(1)`) và tự động cập nhật sau mỗi thao tác `add`, `update`, `delete` qua `updateSummarySheet_()`.
  - Tổng hợp sẵn cho trợ lý Gemini: thông tin bé, cân nặng mới nhất, hôm nay/hôm qua, TB 7/14/30/tất cả ngày đầy đủ, bảng 14 ngày gần nhất, toàn bộ mốc cân nặng, và 60 bản ghi mới nhất.

## 2. HTTP Endpoints

### `doGet(e)`
- Tham số query: `pin`, `action`, `days`.
- Dùng `getCachedSnapshot_()` (CacheService 15s) để giảm số lần đọc Sheet khi 2 thiết bị auto-poll mỗi 15s.
- `action === 'ping'`: Trả về `{ ok: true, supportsUpdate: true, sheetName, sheetUrl, count, latestWeightKg }`.
- Mặc định (`list`): Lọc theo `days` (`filterByDays_`) và trả về `{ ok: true, supportsUpdate: true, items, latestWeightKg, sheetUrl, serverTime }`.

### `doPost(e)`
- Dùng `LockService.getScriptLock().waitLock(15000)` để tránh xung đột ghi đồng thời từ 2 thiết bị.
- Đọc JSON từ `e.postData.contents`, xác thực `pin`, và điều phối qua 3 handler tách biệt (đều gọi `refreshSnapshotAndSummary_()` để đọc lại dữ liệu, cập nhật tab `Summary` và làm mới `CacheService`):
  - `handleAddAction_()` (`action === 'add'`, mặc định): Chuẩn hóa qua `normalizeAmount_()` & `entryToRow_()`, chèn dòng mới vào hàng 2.
  - `handleUpdateAction_()` (`action === 'update'`): Tìm hàng qua `findRowIndexById_()`, cập nhật toàn bộ 10 cột.
  - `handleDeleteAction_()` (`action === 'delete'`): Tìm hàng qua `findRowIndexById_()`, gọi `deleteRow`.

## 3. Hàm chạy thủ công trong Apps Script Editor

- `migrateFromCalendar()`: Nhập dữ liệu cũ từ `LEGACY_CALENDAR_ID` (Google Calendar) sang tab `Entries` (bỏ qua ID đã tồn tại).
- `rebuildSummaryAndSort()`: Sắp xếp lại toàn bộ tab `Entries` theo thứ tự mới nhất lên đầu, đồng thời tạo/cập nhật lại tab `Summary` và xóa cache.
