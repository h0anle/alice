# Cấu trúc Frontend (`index.html` & `js/*.js`)

Giao diện HTML và Tailwind CSS nằm trong `index.html`, còn toàn bộ logic JavaScript được tách thành 13 ES modules thuần trình duyệt dưới thư mục `js/` và nạp qua `<script type="importmap">` + `<script type="module" src="./js/app.js?v=5"></script>` để đồng bộ cache-busting toàn bộ đồ thị module trên GitHub Pages.

## 1. Cấu trúc giao diện HTML

- **Header (`<header>`):**
  - Tiêu đề ứng dụng và `#headerSubtitle` hiển thị tuổi chính xác của Alice + cân nặng mới nhất (định dạng `X,XXX kg`).
  - Nút làm mới dùng chung (`#globalRefreshBtn`), menu chọn ngôn ngữ (`#langMenuWrap`: `vi`, `en`, `fr`) và nút Cài đặt (`#settingsBtn`, có `#autoSyncDot` báo trạng thái đã nối Google Sheet).
- **Thanh điều hướng Tab (`#mainNav`):**
  - 4, 5 hoặc 6 tab tùy trạng thái bật Ăn dặm (`SOLIDS_ENABLED_KEY`) và Uống thuốc (`MEDS_ENABLED_KEY`):
    - `milk` (`🍼 Uống sữa`)
    - `solids` (`🥣 Ăn dặm`, ẩn mặc định nếu chưa bật trong Cài đặt)
    - `poop` (`💩 Đi ngoài`)
    - `meds` (`💊 Uống thuốc`, ẩn mặc định nếu chưa bật trong Cài đặt)
    - `weight` (`⚖️ Cân nặng`)
    - `dashboard` (`📊 Tổng quan`)
- **Layout nhập liệu & Lịch sử (`#loggingLayout`, grid 12 cột trên desktop):**
  - `#mainCard` (`lg:col-span-5`, sticky trên desktop):
    - `#localModeBanner` (nhắc kết nối Google Sheet khi dùng cục bộ)
    - `#lastEntryBanner` (thời gian từ lần ăn/cân/đi ngoài/uống thuốc gần nhất)
    - Chọn ngày (`#entryDate`), giờ (`#entryTime`), nút `Bây giờ` (`#nowBtn`)
    - Panel riêng theo tab: `#panelMilk`, `#panelSolids`, `#panelWeight`, `#panelPoop`, `#panelMeds`
    - Ghi chú (`#entryNotes`) và nút lưu (`#submitBtn`)
  - `#historySection` (`lg:col-span-7`):
    - Bộ lọc số ngày (`#historyDaysSelect`: `2`, `7`, `14`, `30`, mặc định `2`)
    - Danh sách nhóm theo ngày (`#historyList`), mỗi dòng có nút Sửa (`✏️`) và Xóa (`🗑️`).
- **Tab Tổng quan (`#panelDashboard`):**
  - 3 KPI cards xếp 1 hàng: TB sữa/ngày (`#dashKpiMl`), TB số cữ/ngày (`#dashKpiFeeds`), Cân nặng mới nhất (`#dashKpiWeight`).
  - Lưới biểu đồ (`grid-cols-1 lg:grid-cols-2`), mỗi biểu đồ có thanh lọc thời gian riêng (`7 ngày`, `14 ngày`, `30 ngày`, `90 ngày`, `Tất cả`) đặt ngay bên trong card:
    1. `#dashMainChart`: Lượng sữa (ml) & Số lần ăn mỗi ngày + đường TB 7 ngày (`ma7Map`) + chạm/di chuột xem chi tiết (`#dashHoverReadout`). Dùng `#dashRangeGroup` đặt trong card — **mặc định `7 ngày`** (đồng thời cập nhật 2 KPI sữa).
    2. `#dashWeightChart`: Cân nặng Alice vs Chuẩn WHO bé gái (0–24 tháng) & `ml/kg/ngày`. Có bộ lọc riêng `[data-chart-range-group="weight"]` — **mặc định `Tất cả` (`all`)**.
    3. `#dashVelocityChart`: Tốc độ tăng cân (g/ngày) & Mức ăn (`ml/kg/ngày`) + hệ số tương quan Pearson (`#dashCorrBadge`). Có bộ lọc riêng `[data-chart-range-group="velocity"]` — **mặc định `Tất cả` (`all`)**.
    4. `#dashWeeklyChart`: Diễn biến theo tuần (TB ml/ngày & TB ml/cữ). Có bộ lọc riêng `[data-chart-range-group="weekly"]` — **mặc định `Tất cả` (`all`)**.
- **Các Modal:**
  - `#deleteModal`: Xác nhận xóa bản ghi.
  - `#editModal`: Chỉnh sửa ngày, giờ, giá trị, ghi chú của bản ghi đã lưu.
  - `#settingsModal`: Bật/tắt Ăn dặm và Uống thuốc, cấu hình URL Web App & PIN, mở Google Sheet, sao chép link cài nhanh (`#gas=...&pin=...`), ngắt kết nối.

## 2. Hằng số, Dữ liệu chuẩn & `localStorage`

- `ALICE_BIRTH_DATE = '2026-09-04'`, `DEFAULT_LATEST_WEIGHT_KG = 5.52`.
- `I18N`: Từ điển đa ngôn ngữ `vi`, `en`, `fr`, truy cập qua hàm `t(key, params)`.
- `WHO_GIRLS_WEIGHT`: Bảng chuẩn tăng trưởng bé gái 0–24 tháng (`[ageMonths, -2SD, -1SD, median, +1SD, +2SD]`), nội suy tuyến tính qua `interpolateWho(ageMonths)`.
- `TAB_CONFIG`: Cấu hình màu sắc, icon, theme theo từng tab (`milk`, `solids`, `weight`, `poop`, `meds`, `dashboard`).
- Các key `localStorage`:
  - `alice_sheet_entries_cache_v1` (`STORAGE_ENTRIES_KEY`): Cache mảng bản ghi.
  - `alice_gas_url_v1` (`GAS_URL_KEY`): URL Web App Apps Script.
  - `alice_family_pin_v1` (`GAS_PIN_KEY`): Mã PIN gia đình.
  - `alice_sheet_url_v1` (`SHEET_URL_KEY`): Link Google Sheet trả về từ backend.
  - `alice_enable_solids_v1` (`SOLIDS_ENABLED_KEY`): `'true'` / `'false'`.
  - `alice_enable_meds_v1` (`MEDS_ENABLED_KEY`): `'true'` / `'false'`.
  - `alice_latest_weight_kg_v1` (`LATEST_WEIGHT_KEY`): Cân nặng mới nhất (kg).
  - `alice_history_days_v1` (`HISTORY_DAYS_KEY`): Số ngày hiển thị lịch sử.
  - `alice_lang_v1` (`LANG_KEY`): `'vi' | 'en' | 'fr'`.

## 3. Phân rã module trong `js/`

Đồ thị phụ thuộc hoàn toàn một chiều (acyclic DAG, từ trên xuống dưới):

1. **`js/config.js`:** Hằng số (`ALICE_BIRTH_DATE`, `PARTIAL_START_DATE`, `GAS_URL_PREFIX`, `POOP_DEFAULT_STATUS`, `SOLID_DEFAULT_TYPE`, `MED_OTHER_TYPE`, timeouts), `localStorage` keys, `PRESET_MED_TYPES`, `WHO_GIRLS_WEIGHT`, `TAB_CONFIG`.
2. **`js/i18n-data.js`:** Từ điển đa ngôn ngữ `I18N` (`vi`, `en`, `fr`).
3. **`js/entries.js`:** Pure helpers (`escapeHtml`, `padZero`, `formatLocalDate`, `generateEntryId`, `todayStr`, `dateDaysAgoStr`, `shortDateLabel`, `formatWeightNumber`, `formatWeightKgG`, `parseWeightKg`, `parseMilkMl`, `inferPoopStatus`, `getEffectiveEntryTime`, `buildCreatedAtIso`, `sortEntriesNewest`, `computeLatestWeightFromEntries`, `buildValidatedEntry`, `entriesSignature`, `filterByDateRange`).
4. **`js/i18n.js`:** Trạng thái `currentLang` và các hàm dịch/bản địa hóa (`t`, `localizeSolidType`, `localizeMedName`, `localizeUnit`, `localizePoopStatus`, `formatAliceAge`, `formatEntryTitleForDisplay`).
5. **`js/analytics.js`:** Pure analytics (`interpolateWho`, `ageInMonthsAt`, `buildDailySeries`, `buildWeightSeries`, `pearsonCorr`, `computeMa7Map`).
6. **`js/store.js`:** Object `state` tập trung (`currentTab`, `dashRange`, `chartRanges`, `lastDashState`, `allEntries`, `syncVersion`, `isSubmitting`, `isRefreshing`, ...) và các hàm đọc `localStorage` (`getGasUrl`, `getGasPin`, `isSheetConnected`, `isSolidsEnabled`, `isMedsEnabled`, `getSheetUrl`, `getLatestWeightKg`, `loadCachedEntries`).
7. **`js/dom.js`:** Khởi tạo và lưu trữ tập trung toàn bộ tham chiếu DOM (`dom`, `initDom()`).
8. **`js/ui.js`:** Helper cập nhật UI nhập liệu & phản hồi (`setLatestWeightKg`, `updateHeaderSubtitle`, `showToast`, `setActiveButtonGroup`, `updateRangeButtonsUI`, `updateLastEntryBanner`, `saveCachedEntries`, `attachStepper`, `stepMilkVolume`, `stepWeightInputGrams`, `stepWeightGrams`, `resetFormAfterSubmit`).
9. **`js/history.js`:** `formatDayHeading` và `renderHistory` (nhóm theo ngày, tổng kết sữa/ăn dặm/đi ngoài/thuốc trong ngày).
10. **`js/charts.js`:** `setupCanvas`, `drawEmptyChartMessage`, `drawDualAxisGrid`, `drawLineSeries`, `renderDashboard`, `drawDashMainChart`, `drawDashWeightChart`, `drawDashVelocityChart`, `drawDashWeeklyChart`, `handleDashPointer`, `initChartListeners`.
11. **`js/sync.js`:** `switchTab`, `syncModeUI`, `applyLanguage`, `beginOptimisticMutation`, `postGasAction`, `fetchEntries`.
12. **`js/modals.js`:** `openDeleteModal`, `openEditModal`, `openSettingsModal`, `initModalListeners` (dùng chung `buildValidatedEntry` và `postGasAction`).
13. **`js/app.js`:** `applyHashConfigIfPresent`, `triggerResumeSync`, `initFormListeners` (kể cả phím `Escape` đóng modal), `initApp()` và lắng nghe `DOMContentLoaded`.
