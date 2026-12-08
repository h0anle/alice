/**
 * Google Apps Script - Sổ Chăm Sóc Alice (Google Sheets Backend)
 * Lưu trữ & đồng bộ 2 chiều qua Google Sheet trên Google Drive (chia sẻ cho cả 2 Gmail bố mẹ).
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH:
 * 1. Tạo 1 Google Sheet mới trên Google Drive (đặt tên VD: "Sổ Chăm Sóc Alice - Data"),
 *    chia sẻ quyền Chỉnh sửa (Editor) cho Gmail của vợ/chồng.
 * 2. Trong Google Sheet đó, mở menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa code mặc định, dán toàn bộ code này vào -> đổi FAMILY_PIN bên dưới -> bấm Lưu.
 * 4. (Tùy chọn - chuyển dữ liệu cũ từ Google Calendar): Chọn hàm "migrateFromCalendar" ở thanh trên -> bấm Run 1 lần.
 * 5. (Nếu nâng cấp từ bản cũ): Chọn hàm "rebuildSummaryAndSort" -> bấm Run 1 lần để sắp xếp dữ liệu mới nhất lên đầu & tạo tab "Summary" cho trợ lý Gemini.
 * 6. Bấm Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 *    -> Copy URL Web app (https://script.google.com/macros/s/.../exec) dán vào mục ⚙️ trên web.
 */

const SPREADSHEET_ID = ''; // Để trống nếu tạo script từ trong Google Sheet (Extensions -> Apps Script)
const SHEET_NAME = 'Entries';
const SUMMARY_SHEET_NAME = 'Summary';
const FAMILY_PIN = '2026'; // <-- Đổi thành mã PIN bí mật của gia đình bạn
const LEGACY_CALENDAR_ID = 'f46ec61a25ae65819e8affdeee9a683a838ad35803194df0a713f082cc70c686@group.calendar.google.com';

const HEADERS = ['id', 'mode', 'date', 'time', 'amount', 'unit', 'category', 'title', 'notes', 'createdAt'];
const CACHE_KEY = 'alice_entries_snapshot_v1';
const CACHE_TTL_SEC = 15;

function getCachedSnapshot_() {
  try {
    var raw = CacheService.getScriptCache().get(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setCachedSnapshot_(snapshot) {
  try {
    var json = JSON.stringify(snapshot);
    if (json && json.length < 90000) {
      CacheService.getScriptCache().put(CACHE_KEY, json, CACHE_TTL_SEC);
    }
  } catch (err) {
    // Bỏ qua nếu vượt giới hạn cache hoặc không khả dụng
  }
}

function clearCachedSnapshot_() {
  try {
    CacheService.getScriptCache().remove(CACHE_KEY);
  } catch (err) {}
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyPin_(pin) {
  if (!FAMILY_PIN) return true;
  return String(pin || '').trim() === String(FAMILY_PIN).trim();
}

function getSpreadsheet_() {
  if (SPREADSHEET_ID) {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  var props = PropertiesService.getScriptProperties();
  var storedId = props.getProperty('ALICE_SPREADSHEET_ID');
  if (storedId) {
    return SpreadsheetApp.openById(storedId);
  }
  var created = SpreadsheetApp.create('Sổ Chăm Sóc Alice - Data');
  props.setProperty('ALICE_SPREADSHEET_ID', created.getId());
  return created;
}

function getEntriesSheet_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange('C:D').setNumberFormat('@');
  }
  return { ss: ss, sheet: sheet };
}

function formatDateCell_(val, tz) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val || '').replace(/^'/, '').trim();
}

function formatTimeCell_(val, tz) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  var s = String(val || '').replace(/^'/, '').trim();
  if (/^\d{1,2}:\d{2}:\d{2}$/.test(s)) {
    return s.slice(0, 5);
  }
  return s;
}

function parseWeightKgFromRow_(rowObj) {
  if (rowObj.mode !== 'weight') return null;
  if (rowObj.amount !== '' && rowObj.amount !== null && !isNaN(Number(rowObj.amount))) {
    var num = Number(rowObj.amount);
    if (num > 0) return num;
  }
  var title = String(rowObj.title || '').trim();
  var mKgG = title.match(/(\d+)\s*kg\s*(\d+)/i);
  if (mKgG) return parseFloat(mKgG[1] + '.' + mKgG[2]);
  var mDec = title.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
  if (mDec) return parseFloat(mDec[1].replace(',', '.'));
  return null;
}

function parseMilkMlRow_(rowObj) {
  if (!rowObj || rowObj.mode !== 'milk') return 0;
  if (rowObj.amount !== '' && rowObj.amount !== null && !isNaN(Number(rowObj.amount))) {
    var n = Number(rowObj.amount);
    if (n > 0) return n;
  }
  var m = String(rowObj.title || '').match(/(\d+)\s*ml/i);
  return m ? parseInt(m[1], 10) : 0;
}

function formatWeightComma_(kg) {
  var num = Number(kg);
  if (!isFinite(num) || num <= 0) return '';
  return num.toFixed(3).replace('.', ',') + ' kg';
}

function padRow8_(arr) {
  var out = arr.slice(0, 8);
  while (out.length < 8) out.push('');
  return out;
}

function getOrCreateSummarySheet_(ss) {
  var sheet = ss.getSheetByName(SUMMARY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SUMMARY_SHEET_NAME, 0);
  }
  if (sheet.getIndex() !== 1) {
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);
  }
  return sheet;
}

function buildSummaryRows_(items, tz, todayOverride, yesterdayOverride, updatedAtOverride) {
  var now = new Date();
  var todayStr = todayOverride || Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var yesterdayStr = yesterdayOverride || Utilities.formatDate(new Date(now.getTime() - 86400000), tz, 'yyyy-MM-dd');
  var updatedAtStr = updatedAtOverride || (Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm') + ' (' + tz + ')');

  var dayMap = {};
  var weights = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it.date) continue;
    if (!dayMap[it.date]) {
      dayMap[it.date] = { date: it.date, milkMl: 0, feeds: 0, lastFeedTime: '', poops: 0, solidsG: 0, medsList: [], weightKg: '', notesList: [] };
    }
    var d = dayMap[it.date];
    if (it.mode === 'milk') {
      d.feeds += 1;
      d.milkMl += parseMilkMlRow_(it);
      if (!d.lastFeedTime && it.time) d.lastFeedTime = it.time;
    } else if (it.mode === 'poop') {
      d.poops += 1;
    } else if (it.mode === 'solids' && it.unit === 'g' && Number(it.amount)) {
      d.solidsG += Number(it.amount);
    } else if (it.mode === 'meds') {
      var medLabel = it.category || String(it.title || '').replace(/^💊\s*/, '');
      var medDose = (it.amount !== '' && it.amount !== null && it.amount !== undefined)
        ? (' ' + it.amount + (it.unit ? (' ' + it.unit) : ''))
        : '';
      var medTime = it.time ? ('@' + it.time) : '';
      d.medsList.push(medLabel + medDose + (medTime ? (' (' + medTime + ')') : ''));
    } else if (it.mode === 'weight') {
      var wKg = parseWeightKgFromRow_(it);
      if (wKg !== null) {
        if (!d.weightKg) d.weightKg = wKg;
        weights.push({ date: it.date, time: it.time || '', kg: wKg, notes: it.notes || '' });
      }
    }
    if (it.notes) d.notesList.push(it.notes);
  }

  var allDates = Object.keys(dayMap).sort(function (a, b) { return a < b ? 1 : -1; });
  var fullFeedingDays = [];
  for (var j = 0; j < allDates.length; j++) {
    var dtKey = allDates[j];
    var dayObj = dayMap[dtKey];
    if (dayObj.feeds > 0 && dtKey !== todayStr && dtKey !== '2026-09-05') {
      fullFeedingDays.push(dayObj);
    }
  }

  function avgWindowLabel_(maxDays) {
    var subset = maxDays ? fullFeedingDays.slice(0, maxDays) : fullFeedingDays;
    if (!subset.length) return 'No data';
    var sumMl = 0;
    var sumFeeds = 0;
    for (var k = 0; k < subset.length; k++) {
      sumMl += subset[k].milkMl;
      sumFeeds += subset[k].feeds;
    }
    var avgMl = Math.round(sumMl / subset.length);
    var avgFeeds = (sumFeeds / subset.length).toFixed(1);
    var avgPerFeed = sumFeeds ? Math.round(sumMl / sumFeeds) : 0;
    return avgMl + ' ml/day | ' + avgFeeds + ' feeds/day | ' + avgPerFeed + ' ml/feed (' + subset.length + ' full days)';
  }

  function dayLine_(dayRec) {
    if (!dayRec) return 'No entries yet';
    var lastPart = dayRec.lastFeedTime ? (' | Last feed: ' + dayRec.lastFeedTime) : '';
    var solidsPart = dayRec.solidsG > 0 ? (' | Solids: ' + dayRec.solidsG + ' g') : '';
    var medsPart = (dayRec.medsList && dayRec.medsList.length) ? (' | Meds: ' + dayRec.medsList.join(', ')) : '';
    return 'Milk: ' + dayRec.milkMl + ' ml (' + dayRec.feeds + ' feeds)' + lastPart + ' | Poops: ' + dayRec.poops + solidsPart + medsPart;
  }

  var latestWeightLabel = weights.length
    ? (formatWeightComma_(weights[0].kg) + ' (' + weights[0].date + (weights[0].time ? (' ' + weights[0].time) : '') + ')')
    : 'N/A';

  var rows = [];
  var boldRows = [];

  rows.push(padRow8_(['ALICE CARE SUMMARY (AUTO-UPDATED)', 'Value / Details']));
  boldRows.push(rows.length);
  rows.push(padRow8_(['Updated At', updatedAtStr]));
  rows.push(padRow8_(['Baby', 'Alice (Girl) | Birthdate: 2026-09-04']));
  rows.push(padRow8_(['Latest Weight', latestWeightLabel]));
  rows.push(padRow8_(['Today (' + todayStr + ')', dayLine_(dayMap[todayStr])]));
  rows.push(padRow8_(['Yesterday (' + yesterdayStr + ')', dayLine_(dayMap[yesterdayStr])]));
  rows.push(padRow8_(['7-Day Avg (full days)', avgWindowLabel_(7)]));
  rows.push(padRow8_(['14-Day Avg (full days)', avgWindowLabel_(14)]));
  rows.push(padRow8_(['30-Day Avg (full days)', avgWindowLabel_(30)]));
  rows.push(padRow8_(['All-Time Avg (full days)', avgWindowLabel_(0)]));

  rows.push(padRow8_([]));
  rows.push(padRow8_(['LAST 14 DAYS DAILY TOTALS']));
  boldRows.push(rows.length);
  rows.push(padRow8_(['date', 'milk_ml', 'feeds', 'avg_ml_per_feed', 'poops', 'solids_g', 'weight_kg', 'notes']));
  boldRows.push(rows.length);

  var recent14 = allDates.slice(0, 14);
  for (var m = 0; m < recent14.length; m++) {
    var rec = dayMap[recent14[m]];
    var avgPf = rec.feeds ? Math.round(rec.milkMl / rec.feeds) : 0;
    rows.push(padRow8_([
      rec.date,
      rec.milkMl,
      rec.feeds,
      avgPf,
      rec.poops,
      rec.solidsG || '',
      rec.weightKg !== '' ? rec.weightKg : '',
      rec.notesList.join('; ')
    ]));
  }

  rows.push(padRow8_([]));
  rows.push(padRow8_(['ALL WEIGHT MILESTONES (NEWEST FIRST)']));
  boldRows.push(rows.length);
  rows.push(padRow8_(['date', 'time', 'weight_kg', 'formatted', 'notes']));
  boldRows.push(rows.length);

  for (var w = 0; w < weights.length; w++) {
    rows.push(padRow8_([
      weights[w].date,
      weights[w].time,
      weights[w].kg,
      formatWeightComma_(weights[w].kg),
      weights[w].notes
    ]));
  }

  rows.push(padRow8_([]));
  rows.push(padRow8_(['LATEST 60 ENTRIES (NEWEST FIRST)']));
  boldRows.push(rows.length);
  rows.push(padRow8_(['date', 'time', 'mode', 'amount', 'unit', 'category', 'title', 'notes']));
  boldRows.push(rows.length);

  var latest60 = items.slice(0, 60);
  for (var e = 0; e < latest60.length; e++) {
    var ent = latest60[e];
    rows.push(padRow8_([
      ent.date,
      ent.time,
      ent.mode,
      ent.amount,
      ent.unit,
      ent.category,
      ent.title,
      ent.notes
    ]));
  }

  return { rows: rows, boldRows: boldRows };
}

function updateSummarySheet_(ss, items, tz) {
  try {
    var sheet = getOrCreateSummarySheet_(ss);
    var built = buildSummaryRows_(items || [], tz);
    sheet.clearContents();
    if (built.rows.length > 0) {
      var range = sheet.getRange(1, 1, built.rows.length, 8);
      range.setNumberFormat('@');
      range.setValues(built.rows);
      for (var b = 0; b < built.boldRows.length; b++) {
        sheet.getRange(built.boldRows[b], 1, 1, 8).setFontWeight('bold');
      }
    }
  } catch (err) {
    Logger.log('Summary update skipped: ' + err);
  }
}

function readAllEntries_(sheet, tz) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { items: [], latestWeightKg: null };
  }
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  var items = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var id = String(r[0] || '').trim();
    var mode = String(r[1] || '').trim();
    var dateStr = formatDateCell_(r[2], tz);
    if (!id && !mode && !dateStr) continue;

    var amtRaw = r[4];
    var amount = (amtRaw === '' || amtRaw === null || isNaN(Number(amtRaw))) ? '' : Number(amtRaw);
    items.push({
      id: id || ('row_' + (i + 2)),
      mode: mode || 'milk',
      date: dateStr,
      time: formatTimeCell_(r[3], tz),
      amount: amount,
      unit: String(r[5] || '').trim(),
      category: String(r[6] || '').trim(),
      title: String(r[7] || '').trim(),
      notes: String(r[8] || '').trim(),
      createdAt: (r[9] instanceof Date) ? r[9].toISOString() : String(r[9] || '').trim()
    });
  }

  items.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    var ta = a.time || '00:00';
    var tb = b.time || '00:00';
    if (ta !== tb) return ta < tb ? 1 : -1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return 0;
  });

  var latestWeightKg = null;
  for (var j = 0; j < items.length; j++) {
    var kg = parseWeightKgFromRow_(items[j]);
    if (kg !== null) {
      latestWeightKg = kg;
      break;
    }
  }

  return { items: items, latestWeightKg: latestWeightKg };
}

function filterByDays_(items, daysParam, tz) {
  if (!daysParam || daysParam === 'all') return items;
  var days = parseInt(daysParam, 10);
  if (!days || days <= 0) return items;
  var cutoffDate = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  var cutoffStr = Utilities.formatDate(cutoffDate, tz, 'yyyy-MM-dd');
  return items.filter(function (it) { return it.date >= cutoffStr; });
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!verifyPin_(params.pin)) {
      return jsonResponse_({ ok: false, error: 'Sai mã PIN gia đình.' });
    }
    var snapshot = getCachedSnapshot_();
    var tz;
    if (!snapshot) {
      var ctx = getEntriesSheet_();
      tz = ctx.ss.getSpreadsheetTimeZone() || 'Europe/Paris';
      var parsed = readAllEntries_(ctx.sheet, tz);
      snapshot = {
        items: parsed.items,
        latestWeightKg: parsed.latestWeightKg,
        sheetName: ctx.ss.getName(),
        sheetUrl: ctx.ss.getUrl(),
        tz: tz
      };
      setCachedSnapshot_(snapshot);
    } else {
      tz = snapshot.tz || 'Europe/Paris';
    }

    if (params.action === 'ping') {
      return jsonResponse_({
        ok: true,
        supportsUpdate: true,
        sheetName: snapshot.sheetName,
        sheetUrl: snapshot.sheetUrl,
        count: snapshot.items.length,
        latestWeightKg: snapshot.latestWeightKg
      });
    }

    var filtered = filterByDays_(snapshot.items, params.days || 'all', tz);
    return jsonResponse_({
      ok: true,
      supportsUpdate: true,
      items: filtered,
      latestWeightKg: snapshot.latestWeightKg,
      sheetUrl: snapshot.sheetUrl,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    if (!verifyPin_(data.pin)) {
      return jsonResponse_({ ok: false, error: 'Sai mã PIN gia đình.' });
    }

    var ctx = getEntriesSheet_();
    var tz = ctx.ss.getSpreadsheetTimeZone() || 'Europe/Paris';
    var action = data.action || 'add';

    if (action === 'delete') {
      var targetId = String(data.id || '').trim();
      if (!targetId) {
        return jsonResponse_({ ok: false, error: 'Thiếu ID mục cần xóa.' });
      }
      var lastRow = ctx.sheet.getLastRow();
      var deleted = false;
      if (lastRow > 1) {
        var ids = ctx.sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === targetId) {
            ctx.sheet.deleteRow(i + 2);
            SpreadsheetApp.flush();
            deleted = true;
            break;
          }
        }
      }
      var afterDel = readAllEntries_(ctx.sheet, tz);
      updateSummarySheet_(ctx.ss, afterDel.items, tz);
      setCachedSnapshot_({
        items: afterDel.items,
        latestWeightKg: afterDel.latestWeightKg,
        sheetName: ctx.ss.getName(),
        sheetUrl: ctx.ss.getUrl(),
        tz: tz
      });
      return jsonResponse_({
        ok: true,
        supportsUpdate: true,
        deletedId: targetId,
        alreadyDeleted: !deleted,
        items: afterDel.items,
        latestWeightKg: afterDel.latestWeightKg,
        sheetUrl: ctx.ss.getUrl()
      });
    }

    if (action === 'update') {
      var updId = String(data.id || '').trim();
      var updMode = String(data.mode || 'milk').trim();
      var updDate = String(data.date || '').trim();
      var updTime = String(data.time || '').trim();
      var updTitle = String(data.title || '').trim();
      if (!updId || !updDate || !updTitle) {
        return jsonResponse_({ ok: false, error: 'Thiếu ID, ngày hoặc tiêu đề cần cập nhật.' });
      }

      var lastRowUpd = ctx.sheet.getLastRow();
      var targetRowIdx = -1;
      var existingCreatedAt = '';
      if (lastRowUpd > 1) {
        var rowIds = ctx.sheet.getRange(2, 1, lastRowUpd - 1, 1).getValues();
        for (var u = 0; u < rowIds.length; u++) {
          if (String(rowIds[u][0] || '').trim() === updId) {
            targetRowIdx = u + 2;
            existingCreatedAt = ctx.sheet.getRange(targetRowIdx, 10).getValue();
            break;
          }
        }
      }
      if (targetRowIdx === -1) {
        return jsonResponse_({ ok: false, error: 'Không tìm thấy mục cần chỉnh sửa trên Google Sheet.' });
      }

      var updAmount = (data.amount === '' || data.amount === null || data.amount === undefined) ? '' : Number(data.amount);
      if (isNaN(updAmount)) updAmount = '';
      var updUnit = String(data.unit || '').trim();
      var updCategory = String(data.category || '').trim();
      var updNotes = String(data.notes || '').trim();
      var updCreatedAt = (updMode === 'weight' && data.createdAt)
        ? String(data.createdAt).trim()
        : ((existingCreatedAt instanceof Date)
            ? existingCreatedAt.toISOString()
            : (String(existingCreatedAt || '').trim() || String(data.createdAt || new Date().toISOString())));

      ctx.sheet.getRange(targetRowIdx, 3, 1, 2).setNumberFormat('@');
      ctx.sheet.getRange(targetRowIdx, 1, 1, HEADERS.length).setValues([[
        updId, updMode, updDate, updTime, updAmount, updUnit, updCategory, updTitle, updNotes, updCreatedAt
      ]]);
      SpreadsheetApp.flush();

      var afterUpd = readAllEntries_(ctx.sheet, tz);
      updateSummarySheet_(ctx.ss, afterUpd.items, tz);
      setCachedSnapshot_({
        items: afterUpd.items,
        latestWeightKg: afterUpd.latestWeightKg,
        sheetName: ctx.ss.getName(),
        sheetUrl: ctx.ss.getUrl(),
        tz: tz
      });
      return jsonResponse_({
        ok: true,
        updated: true,
        supportsUpdate: true,
        item: {
          id: updId,
          mode: updMode,
          date: updDate,
          time: updTime,
          amount: updAmount,
          unit: updUnit,
          category: updCategory,
          title: updTitle,
          notes: updNotes,
          createdAt: updCreatedAt
        },
        items: afterUpd.items,
        latestWeightKg: afterUpd.latestWeightKg,
        sheetUrl: ctx.ss.getUrl()
      });
    }

    // action === 'add'
    var mode = String(data.mode || 'milk').trim();
    var dateStr = String(data.date || '').trim();
    var timeStr = String(data.time || '').trim();
    var title = String(data.title || '').trim();
    if (!dateStr || !title) {
      return jsonResponse_({ ok: false, error: 'Thiếu ngày hoặc tiêu đề sự kiện.' });
    }

    var id = String(data.id || '').trim() || ('e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
    var amount = (data.amount === '' || data.amount === null || data.amount === undefined) ? '' : Number(data.amount);
    if (isNaN(amount)) amount = '';
    var unit = String(data.unit || '').trim();
    var category = String(data.category || '').trim();
    var notes = String(data.notes || '').trim();
    var createdAt = String(data.createdAt || new Date().toISOString());

    if (ctx.sheet.getLastRow() > 1) {
      ctx.sheet.insertRowBefore(2);
    }
    var rowRange = ctx.sheet.getRange(2, 1, 1, HEADERS.length);
    ctx.sheet.getRange(2, 3, 1, 2).setNumberFormat('@');
    rowRange.setValues([[id, mode, dateStr, timeStr, amount, unit, category, title, notes, createdAt]]);
    SpreadsheetApp.flush();

    var afterAdd = readAllEntries_(ctx.sheet, tz);
    updateSummarySheet_(ctx.ss, afterAdd.items, tz);
    setCachedSnapshot_({
      items: afterAdd.items,
      latestWeightKg: afterAdd.latestWeightKg,
      sheetName: ctx.ss.getName(),
      sheetUrl: ctx.ss.getUrl(),
      tz: tz
    });
    return jsonResponse_({
      ok: true,
      supportsUpdate: true,
      item: {
        id: id,
        mode: mode,
        date: dateStr,
        time: timeStr,
        amount: amount,
        unit: unit,
        category: category,
        title: title,
        notes: notes,
        createdAt: createdAt
      },
      items: afterAdd.items,
      latestWeightKg: afterAdd.latestWeightKg,
      sheetUrl: ctx.ss.getUrl()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Chạy thủ công 1 lần từ trình soạn thảo Apps Script để nhập toàn bộ dữ liệu cũ
 * từ Google Calendar "Alice" sang Google Sheet.
 */
function migrateFromCalendar() {
  var cal = CalendarApp.getCalendarById(LEGACY_CALENDAR_ID);
  if (!cal) {
    throw new Error('Không tìm thấy lịch Google Calendar Alice.');
  }

  var ctx = getEntriesSheet_();
  var tz = ctx.ss.getSpreadsheetTimeZone() || 'Europe/Paris';
  var existing = readAllEntries_(ctx.sheet, tz).items;
  var existingIds = {};
  for (var i = 0; i < existing.length; i++) {
    existingIds[existing[i].id] = true;
  }

  var from = new Date('2026-09-01T00:00:00Z');
  var to = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  var events = cal.getEvents(from, to);

  var newRows = [];
  for (var j = 0; j < events.length; j++) {
    var ev = events[j];
    var eid = String(ev.getId() || '').split('@')[0];
    if (!eid || existingIds[eid]) continue;

    var title = String(ev.getTitle() || '').trim();
    var desc = String(ev.getDescription() || '').trim();
    var start = ev.getStartTime();
    var dateStr = Utilities.formatDate(start, tz, 'yyyy-MM-dd');
    var timeStr = ev.isAllDayEvent() ? '' : Utilities.formatDate(start, tz, 'HH:mm');

    var mode = 'milk';
    var amount = '';
    var unit = '';
    var category = '';

    if (title.indexOf('💩') === 0) {
      mode = 'poop';
      var mStatus = title.match(/\(([^)]+)\)/);
      category = mStatus ? mStatus[1].trim() : 'Bình thường';
    } else if (title.indexOf('⚖️') === 0 || title.toLowerCase().indexOf('kg') !== -1) {
      mode = 'weight';
      timeStr = '';
      var mKgG = title.match(/(\d+)\s*kg\s*(\d+)/i);
      var mDec = title.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
      if (mKgG) {
        amount = parseFloat(mKgG[1] + '.' + mKgG[2]);
      } else if (mDec) {
        amount = parseFloat(mDec[1].replace(',', '.'));
      }
      unit = 'kg';
    } else {
      mode = 'milk';
      var mMl = title.match(/(\d+)\s*ml/i);
      if (mMl) {
        amount = parseInt(mMl[1], 10);
        unit = 'ml';
      } else if (title.indexOf('Ti mẹ') !== -1) {
        category = 'Ti mẹ';
      }
    }

    var createdIso = ev.getDateCreated ? ev.getDateCreated().toISOString() : start.toISOString();
    newRows.push([eid, mode, dateStr, timeStr, amount, unit, category, title, desc, createdIso]);
    existingIds[eid] = true;
  }

  if (newRows.length > 0) {
    var startRow = ctx.sheet.getLastRow() + 1;
    ctx.sheet.getRange(startRow, 3, newRows.length, 2).setNumberFormat('@');
    ctx.sheet.getRange(startRow, 1, newRows.length, HEADERS.length).setValues(newRows);
  }

  clearCachedSnapshot_();
  Logger.log('Đã đồng bộ ' + newRows.length + ' sự kiện từ Calendar sang Sheet: ' + ctx.ss.getUrl());
  return { imported: newRows.length, sheetUrl: ctx.ss.getUrl() };
}

/**
 * Chạy thủ công 1 lần từ trình soạn thảo Apps Script để:
 * 1. Sắp xếp lại toàn bộ tab "Entries" theo thứ tự mới nhất lên trên (Hàng 2 trở xuống).
 * 2. Tạo/cập nhật tab "Summary" ở vị trí đầu tiên (Tab #1) để Gemini đọc ngay số liệu mới nhất.
 */
function rebuildSummaryAndSort() {
  var ctx = getEntriesSheet_();
  var tz = ctx.ss.getSpreadsheetTimeZone() || 'Europe/Paris';
  var parsed = readAllEntries_(ctx.sheet, tz);
  var lastRow = ctx.sheet.getLastRow();
  if (lastRow > 1) {
    ctx.sheet.getRange(2, 1, lastRow - 1, HEADERS.length).clearContent();
  }
  if (parsed.items.length > 0) {
    var rowsToWrite = parsed.items.map(function (it) {
      return [it.id, it.mode, it.date, it.time, it.amount, it.unit, it.category, it.title, it.notes, it.createdAt];
    });
    ctx.sheet.getRange(2, 3, rowsToWrite.length, 2).setNumberFormat('@');
    ctx.sheet.getRange(2, 1, rowsToWrite.length, HEADERS.length).setValues(rowsToWrite);
  }
  updateSummarySheet_(ctx.ss, parsed.items, tz);
  SpreadsheetApp.flush();
  clearCachedSnapshot_();
  Logger.log('Đã sắp xếp ' + parsed.items.length + ' bản ghi mới nhất lên đầu & cập nhật tab ' + SUMMARY_SHEET_NAME);
  return { sortedEntries: parsed.items.length, summarySheet: SUMMARY_SHEET_NAME };
}
