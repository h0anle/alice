/**
 * Google Apps Script - Sổ Chăm Sóc Alice
 * Tự động ghi sự kiện vào đúng lịch "Alice" và tự gắn màu:
 *   - Uống sữa (milk)  -> Vàng (Banana / YELLOW / colorId 5)
 *   - Cân nặng (weight)-> Hồng (Flamingo / PALE_RED / colorId 4)
 *   - Đi ngoài (poop)  -> Nâu-Xám (Graphite / GRAY / colorId 8)
 *
 * HƯỚNG DẪN CÀI ĐẶT:
 * 1. Đổi FAMILY_PIN bên dưới thành mã PIN riêng của gia đình bạn (ví dụ '2026').
 * 2. Dán toàn bộ code này vào https://script.google.com (New project).
 * 3. Bấm Deploy -> New deployment -> Type: Web app
 *    - Execute as: Me (tài khoản Google của bạn)
 *    - Who has access: Anyone
 * 4. Copy URL Web app (dạng https://script.google.com/macros/s/.../exec)
 *    rồi dán vào mục Cài đặt (⚙️) trên trang https://h0anle.github.io/alice/
 */

const ALICE_CALENDAR_ID = 'f46ec61a25ae65819e8affdeee9a683a838ad35803194df0a713f082cc70c686@group.calendar.google.com';
const FAMILY_PIN = '2026'; // <-- Hãy đổi thành mã PIN bí mật của gia đình bạn

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyPin_(pin) {
  if (!FAMILY_PIN) return true;
  return String(pin || '').trim() === String(FAMILY_PIN).trim();
}

function getColorForMode_(mode) {
  if (mode === 'milk') return CalendarApp.EventColor.YELLOW;      // colorId "5" (Vàng)
  if (mode === 'weight') return CalendarApp.EventColor.PALE_RED;  // colorId "4" (Hồng)
  if (mode === 'poop') return CalendarApp.EventColor.GRAY;        // colorId "8" (Graphite)
  return CalendarApp.EventColor.PALE_RED;
}

function getRecentEvents_(cal, limit) {
  var now = new Date();
  var from = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000);
  var to = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  var events = cal.getEvents(from, to);
  var tz = cal.getTimeZone();

  var list = events.map(function (ev) {
    var title = ev.getTitle() || '';
    var mode = 'milk';
    if (title.indexOf('💩') === 0) {
      mode = 'poop';
    } else if (title.indexOf('⚖️') === 0 || title.toLowerCase().indexOf('kg') !== -1) {
      mode = 'weight';
    }
    var start = ev.getStartTime();
    return {
      id: ev.getId(),
      mode: mode,
      title: title,
      date: Utilities.formatDate(start, tz, 'yyyy-MM-dd'),
      time: ev.isAllDayEvent() ? '' : Utilities.formatDate(start, tz, 'HH:mm'),
      notes: ev.getDescription() || '',
      sortMs: start.getTime()
    };
  });

  list.sort(function (a, b) { return b.sortMs - a.sortMs; });
  return list.slice(0, limit || 8);
}

function getLatestWeightKg_(cal) {
  var now = new Date();
  var from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  var to = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  var events = cal.getEvents(from, to);
  var bestMs = -1;
  var bestKg = null;

  for (var i = 0; i < events.length; i++) {
    var title = (events[i].getTitle() || '').trim();
    var mKgG = title.match(/(\d+)\s*kg\s*(\d+)/i);
    var mDec = title.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    var kg = null;
    if (mKgG) {
      kg = parseFloat(mKgG[1] + '.' + mKgG[2]);
    } else if (mDec) {
      kg = parseFloat(mDec[1].replace(',', '.'));
    }
    if (kg && !isNaN(kg)) {
      var ms = events[i].getStartTime().getTime();
      if (ms >= bestMs) {
        bestMs = ms;
        bestKg = kg;
      }
    }
  }
  return bestKg;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!verifyPin_(params.pin)) {
      return jsonResponse_({ ok: false, error: 'Sai mã PIN gia đình.' });
    }
    var cal = CalendarApp.getCalendarById(ALICE_CALENDAR_ID);
    if (!cal) {
      return jsonResponse_({ ok: false, error: 'Không tìm thấy lịch Alice.' });
    }
    if (params.action === 'ping') {
      return jsonResponse_({ ok: true, calendar: cal.getName(), latestWeightKg: getLatestWeightKg_(cal) });
    }
    var limit = Math.min(20, Math.max(1, parseInt(params.limit || '8', 10) || 8));
    return jsonResponse_({
      ok: true,
      items: getRecentEvents_(cal, limit),
      latestWeightKg: getLatestWeightKg_(cal)
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    if (!verifyPin_(data.pin)) {
      return jsonResponse_({ ok: false, error: 'Sai mã PIN gia đình.' });
    }

    var cal = CalendarApp.getCalendarById(ALICE_CALENDAR_ID);
    if (!cal) {
      return jsonResponse_({ ok: false, error: 'Không tìm thấy lịch Alice.' });
    }

    var mode = data.mode || 'milk';
    var title = String(data.title || '').trim();
    if (!title) {
      return jsonResponse_({ ok: false, error: 'Thiếu tiêu đề sự kiện.' });
    }

    var options = {};
    if (data.notes && String(data.notes).trim()) {
      options.description = String(data.notes).trim();
    }

    var ev;
    if (data.allDay || mode === 'weight') {
      var tz = cal.getTimeZone();
      var dayDate = Utilities.parseDate(data.date, tz, 'yyyy-MM-dd');
      ev = cal.createAllDayEvent(title, dayDate, options);
    } else {
      var start = new Date(data.startIso);
      var end = new Date(data.endIso);
      ev = cal.createEvent(title, start, end, options);
    }

    ev.setColor(getColorForMode_(mode));

    return jsonResponse_({
      ok: true,
      id: ev.getId(),
      title: ev.getTitle(),
      items: getRecentEvents_(cal, 8),
      latestWeightKg: getLatestWeightKg_(cal)
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
