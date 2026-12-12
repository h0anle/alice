import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAS_PATH = path.resolve(__dirname, '../google-apps-script.gs');
const gasSource = fs.readFileSync(GAS_PATH, 'utf8');

function createRangeStub(sheet, row, col, numRows, numCols) {
  return {
    setNumberFormat: () => {},
    setFontWeight: () => {},
    getValue: () => {
      const r = sheet._rows[row - 1] || [];
      return r[col - 1] !== undefined ? r[col - 1] : '';
    },
    getValues: () => {
      const out = [];
      for (let r = 0; r < numRows; r++) {
        const src = sheet._rows[row - 1 + r] || [];
        const rowOut = [];
        for (let c = 0; c < numCols; c++) {
          rowOut.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
        }
        out.push(rowOut);
      }
      return out;
    },
    setValues: (matrix) => {
      for (let r = 0; r < matrix.length; r++) {
        const idx = row - 1 + r;
        while (sheet._rows.length <= idx) sheet._rows.push([]);
        for (let c = 0; c < matrix[r].length; c++) {
          sheet._rows[idx][col - 1 + c] = matrix[r][c];
        }
      }
    },
    clearContent: () => {
      for (let r = 0; r < numRows; r++) {
        const idx = row - 1 + r;
        if (sheet._rows[idx]) {
          for (let c = 0; c < numCols; c++) {
            sheet._rows[idx][col - 1 + c] = '';
          }
        }
      }
    }
  };
}

function createSheetStub(name, initialRows = []) {
  const sheet = {
    _name: name,
    _rows: initialRows.map((r) => [...r]),
    _index: 1,
    getLastRow: () => sheet._rows.length,
    getIndex: () => sheet._index,
    setFrozenRows: () => {},
    clearContents: () => {
      sheet._rows = [];
    },
    insertRowBefore: (pos) => {
      sheet._rows.splice(pos - 1, 0, []);
    },
    deleteRow: (pos) => {
      sheet._rows.splice(pos - 1, 1);
    },
    getRange: (rowOrA1, col = 1, numRows = 1, numCols = 1) => {
      if (typeof rowOrA1 === 'string') {
        return createRangeStub(sheet, 1, 1, 1, 1);
      }
      return createRangeStub(sheet, rowOrA1, col, numRows, numCols);
    }
  };
  return sheet;
}

function createGasSandbox(initialEntriesRows = null) {
  const entriesRows = initialEntriesRows || [
    ['id', 'mode', 'date', 'time', 'amount', 'unit', 'category', 'title', 'notes', 'createdAt']
  ];
  const entriesSheet = createSheetStub('Entries', entriesRows);
  const summarySheet = createSheetStub('Summary', []);
  summarySheet._index = 1;
  entriesSheet._index = 2;

  const sheets = new Map([
    ['Entries', entriesSheet],
    ['Summary', summarySheet]
  ]);
  const cacheMap = new Map();
  const propsMap = new Map();
  let lockReleased = false;
  let lockWaited = false;

  const ss = {
    getName: () => 'Alice Test Sheet',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/test',
    getId: () => 'test-id',
    getSpreadsheetTimeZone: () => 'Europe/Paris',
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n, idx) => {
      const s = createSheetStub(n);
      s._index = idx === 0 ? 1 : sheets.size + 1;
      sheets.set(n, s);
      return s;
    },
    setActiveSheet: () => {},
    moveActiveSheet: () => {}
  };

  const sandbox = {
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Logger: { log: () => {} },
    Utilities: {
      formatDate: (d, _tz, fmt) => {
        const dt = d instanceof Date ? d : new Date(d);
        const y = dt.getUTCFullYear();
        const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const day = String(dt.getUTCDate()).padStart(2, '0');
        const hh = String(dt.getUTCHours()).padStart(2, '0');
        const mm = String(dt.getUTCMinutes()).padStart(2, '0');
        if (fmt === 'yyyy-MM-dd') return `${y}-${m}-${day}`;
        if (fmt === 'HH:mm') return `${hh}:${mm}`;
        if (fmt === 'yyyy-MM-dd HH:mm') return `${y}-${m}-${day} ${hh}:${mm}`;
        return dt.toISOString();
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() {
          return { text: txt, json: () => JSON.parse(txt) };
        }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
        put: (k, v) => cacheMap.set(k, v),
        remove: (k) => cacheMap.delete(k)
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsMap.has(k) ? propsMap.get(k) : null),
        setProperty: (k, v) => propsMap.set(k, v)
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          lockWaited = true;
          lockReleased = false;
        },
        releaseLock: () => {
          lockReleased = true;
        }
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      create: () => ss,
      flush: () => {}
    }
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(gasSource, ctx);

  return {
    ctx,
    entriesSheet,
    summarySheet,
    cacheMap,
    getLockState: () => ({ lockWaited, lockReleased }),
    evalExpr: (expr) => vm.runInContext(expr, ctx),
    call: (fnName, ...args) => vm.runInContext(fnName, ctx)(...args)
  };
}

test('GAS syntax is valid and helper functions behave properly', () => {
  assert.doesNotThrow(() => new Function(gasSource));
  const sb = createGasSandbox();

  assert.equal(sb.call('verifyPin_', '2026'), true);
  assert.equal(sb.call('verifyPin_', ' 2026 '), true);
  assert.equal(sb.call('verifyPin_', '0000'), false);

  assert.equal(sb.call('formatDateCell_', "'2026-12-08", 'Europe/Paris'), '2026-12-08');
  assert.equal(sb.call('formatDateCell_', new Date('2026-12-08T10:00:00Z'), 'UTC'), '2026-12-08');

  assert.equal(sb.call('formatTimeCell_', '08:30:00', 'UTC'), '08:30');
  assert.equal(sb.call('formatTimeCell_', new Date('2026-12-08T08:45:00Z'), 'UTC'), '08:45');

  assert.equal(sb.call('parseWeightKgFromRow_', { mode: 'weight', amount: 5.75 }), 5.75);
  assert.equal(sb.call('parseWeightKgFromRow_', { mode: 'weight', amount: '', title: '5 kg 650' }), 5.65);
  assert.equal(sb.call('parseWeightKgFromRow_', { mode: 'milk', amount: 120 }), null);

  assert.equal(sb.call('parseMilkMlRow_', { mode: 'milk', amount: 140 }), 140);
  assert.equal(sb.call('parseMilkMlRow_', { mode: 'milk', amount: '', title: '🍼 Sữa: 95 ml' }), 95);
  assert.equal(sb.call('formatWeightComma_', 5.65), '5,650 kg');

  assert.equal(sb.call('normalizeAmount_', ''), '');
  assert.equal(sb.call('normalizeAmount_', null), '');
  assert.equal(sb.call('normalizeAmount_', 'abc'), '');
  assert.equal(sb.call('normalizeAmount_', '120'), 120);
  assert.equal(sb.call('normalizeAmount_', 5.65), 5.65);

  const row = sb.call('entryToRow_', {
    id: 'e1', mode: 'milk', date: '2026-12-08', time: '09:00',
    amount: 120, unit: 'ml', category: '', title: '🍼 Sữa: 120 ml', notes: 'n', createdAt: 'iso'
  });
  assert.deepEqual([...row], ['e1', 'milk', '2026-12-08', '09:00', 120, 'ml', '', '🍼 Sữa: 120 ml', 'n', 'iso']);
});

test('findRowIndexById_ locates rows or returns -1', () => {
  const sb = createGasSandbox([
    ['id', 'mode', 'date', 'time', 'amount', 'unit', 'category', 'title', 'notes', 'createdAt'],
    ['e1', 'milk', '2026-12-08', '09:00', 120, 'ml', '', '🍼 Sữa: 120 ml', '', 'iso1'],
    ['e2', 'poop', '2026-12-08', '10:00', '', '', 'Ít', '💩 Đi ngoài (Ít)', '', 'iso2']
  ]);
  assert.equal(sb.call('findRowIndexById_', sb.entriesSheet, 'e1'), 2);
  assert.equal(sb.call('findRowIndexById_', sb.entriesSheet, 'e2'), 3);
  assert.equal(sb.call('findRowIndexById_', sb.entriesSheet, 'missing'), -1);
});

test('buildSummaryRows_ aggregates milk, poops, solids, meds, and weights accurately', () => {
  const sb = createGasSandbox();
  const items = [
    { id: '4', mode: 'weight', date: '2026-12-07', time: '09:00', amount: 6.1, unit: 'kg', category: '', title: '⚖️ Cân nặng: 6,100 kg', notes: '' },
    { id: '3', mode: 'meds', date: '2026-12-07', time: '08:30', amount: 2.5, unit: 'ml', category: 'Doliprane', title: '💊 Doliprane: 2.5 ml', notes: 'fever' },
    { id: '2', mode: 'poop', date: '2026-12-07', time: '08:15', amount: '', unit: '', category: 'Bình thường', title: '💩 Đi ngoài', notes: '' },
    { id: '1', mode: 'milk', date: '2026-12-07', time: '08:00', amount: 120, unit: 'ml', category: '', title: '🍼 Sữa: 120 ml', notes: '' }
  ];

  const built = sb.call('buildSummaryRows_', items, 'UTC', '2026-12-08', '2026-12-07', '2026-12-08 10:00 (UTC)');
  assert.ok(built.rows.length > 10);
  const flatText = built.rows.map((r) => r.join(' | ')).join('\n');
  assert.match(flatText, /6,100 kg/);
  assert.match(flatText, /Milk: 120 ml \(1 feeds\)/);
  assert.match(flatText, /Poops: 1/);
  assert.match(flatText, /Doliprane 2\.5 ml/);
});

test('doGet returns ping and list responses and validates PIN', () => {
  const sb = createGasSandbox([
    ['id', 'mode', 'date', 'time', 'amount', 'unit', 'category', 'title', 'notes', 'createdAt'],
    ['e1', 'milk', '2026-12-08', '09:00', 120, 'ml', '', '🍼 Sữa: 120 ml', '', '2026-12-08T09:00:00Z'],
    ['e2', 'weight', '2026-12-07', '08:00', 6.05, 'kg', '', '⚖️ Cân nặng: 6,050 kg', '', '2026-12-07T08:00:00Z']
  ]);

  const badPinRes = sb.call('doGet', { parameter: { pin: 'wrong' } }).json();
  assert.equal(badPinRes.ok, false);

  const pingRes = sb.call('doGet', { parameter: { action: 'ping', pin: '2026' } }).json();
  assert.equal(pingRes.ok, true);
  assert.equal(pingRes.supportsUpdate, true);
  assert.equal(pingRes.count, 2);
  assert.equal(pingRes.latestWeightKg, 6.05);
  assert.ok(sb.cacheMap.size > 0, 'Snapshot should be cached after doGet');

  const listRes = sb.call('doGet', { parameter: { action: 'list', days: 'all', pin: '2026' } }).json();
  assert.equal(listRes.ok, true);
  assert.equal(listRes.items.length, 2);
  assert.equal(listRes.items[0].id, 'e1');
});

test('doPost supports add, update, and delete while updating Summary, cache, and lock', () => {
  const sb = createGasSandbox();

  // Invalid PIN
  const badRes = sb.call('doPost', { postData: { contents: JSON.stringify({ action: 'add', pin: '9999' }) } }).json();
  assert.equal(badRes.ok, false);
  assert.equal(sb.getLockState().lockReleased, true);

  // Add entry
  const addPayload = {
    action: 'add',
    pin: '2026',
    id: 'item_1',
    mode: 'milk',
    date: '2026-12-08',
    time: '10:00',
    amount: 130,
    unit: 'ml',
    category: '',
    title: '🍼 Sữa: 130 ml',
    notes: 'good',
    createdAt: '2026-12-08T10:00:00Z'
  };
  const addRes = sb.call('doPost', { postData: { contents: JSON.stringify(addPayload) } }).json();
  assert.equal(addRes.ok, true);
  assert.equal(addRes.items.length, 1);
  assert.equal(addRes.items[0].amount, 130);
  assert.ok(sb.summarySheet.getLastRow() > 0, 'Summary sheet should be populated');
  assert.equal(sb.getLockState().lockReleased, true);

  // Update entry
  const updatePayload = {
    ...addPayload,
    action: 'update',
    amount: 150,
    title: '🍼 Sữa: 150 ml',
    notes: 'updated'
  };
  const updRes = sb.call('doPost', { postData: { contents: JSON.stringify(updatePayload) } }).json();
  assert.equal(updRes.ok, true);
  assert.equal(updRes.updated, true);
  assert.equal(updRes.items[0].amount, 150);
  assert.equal(updRes.items[0].notes, 'updated');

  // Delete entry
  const delRes = sb.call('doPost', { postData: { contents: JSON.stringify({ action: 'delete', pin: '2026', id: 'item_1' }) } }).json();
  assert.equal(delRes.ok, true);
  assert.equal(delRes.deletedId, 'item_1');
  assert.equal(delRes.alreadyDeleted, false);
  assert.equal(delRes.items.length, 0);
});
