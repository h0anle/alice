import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');
const COPY_PATH = path.join(ROOT, 'Sổ Chăm Sóc Alice.html');

const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
const copyHtml = fs.readFileSync(COPY_PATH, 'utf8');

function extractScripts(html) {
  const matches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  return matches.map((m) => m[1]);
}

function createMockElement(id = '') {
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    placeholder: '',
    href: '',
    checked: false,
    disabled: false,
    options: [],
    dataset: {},
    style: {},
    className: '',
    classList: {
      add: (...cls) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls) => cls.forEach((c) => classSet.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) classSet.delete(c);
          else classSet.add(c);
        } else if (force) {
          classSet.add(c);
        } else {
          classSet.delete(c);
        }
      },
      contains: (c) => classSet.has(c)
    },
    setAttribute: () => {},
    getAttribute: () => '',
    focus: () => {},
    closest: () => null,
    contains: () => false,
    querySelector: () => createMockElement(),
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 230 }),
    getContext: () => ({
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      stroke: () => {},
      fill: () => {},
      arc: () => {},
      fillText: () => {},
      save: () => {},
      restore: () => {},
      setLineDash: () => {}
    })
  };
  return el;
}

function createFrontendSandbox() {
  const store = new Map();
  const elementsById = new Map();
  const docListeners = new Map();
  const winListeners = new Map();

  const getEl = (id) => {
    if (!elementsById.has(id)) {
      elementsById.set(id, createMockElement(id));
    }
    return elementsById.get(id);
  };

  // Pre-seed select elements that check options
  ['editSolidsType', 'editSolidsUnit', 'editPoopStatus', 'editMedUnit'].forEach((id) => {
    getEl(id).options = [];
  });

  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    JSON,
    URLSearchParams,
    AbortController,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (cb) => cb(),
    fetch: async () => ({ json: async () => ({ ok: true, items: [] }) }),
    history: { replaceState: () => {} },
    navigator: { clipboard: { writeText: async () => {} } },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear()
    },
    document: {
      title: '',
      visibilityState: 'visible',
      documentElement: { lang: 'vi' },
      getElementById: getEl,
      querySelectorAll: () => [],
      addEventListener: (ev, fn) => {
        if (!docListeners.has(ev)) docListeners.set(ev, []);
        docListeners.get(ev).push(fn);
      }
    },
    window: {
      devicePixelRatio: 1,
      location: { origin: 'https://example.com', pathname: '/alice/', search: '', hash: '' },
      addEventListener: (ev, fn) => {
        if (!winListeners.has(ev)) winListeners.set(ev, []);
        winListeners.get(ev).push(fn);
      }
    }
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const scripts = extractScripts(indexHtml);
  // scripts[0] is tailwind.config, scripts[1] is main app script
  vm.runInContext(scripts[1], ctx);

  return {
    ctx,
    evalExpr: (expr) => vm.runInContext(expr, ctx),
    call: (fnName, ...args) => vm.runInContext(fnName, ctx)(...args)
  };
}

test('HTML files are byte-for-byte identical', () => {
  assert.equal(indexHtml, copyHtml, 'index.html and Sổ Chăm Sóc Alice.html must match exactly');
});

test('All inline <script> blocks have valid JavaScript syntax', () => {
  const scripts = extractScripts(indexHtml);
  assert.equal(scripts.length, 2, 'Expected Tailwind config script + main app script');
  for (const s of scripts) {
    assert.doesNotThrow(() => new Function(s));
  }
});

test('PWA manifest and icon paths preserve /alice/ prefix', () => {
  assert.match(indexHtml, /href="\/alice\/manifest\.webmanifest\?v=4"/);
  assert.match(indexHtml, /href="\/alice\/icons\/favicon-32\.png\?v=4"/);
  assert.match(indexHtml, /href="\/alice\/icons\/icon-192\.png\?v=4"/);
  assert.match(indexHtml, /href="\/alice\/icons\/apple-touch-icon\.png\?v=4"/);
});

test('I18N dictionaries have full vi/en/fr parity and cover all HTML i18n attributes', () => {
  const sb = createFrontendSandbox();
  const I18N = sb.evalExpr('I18N');

  const viKeys = Object.keys(I18N.vi).sort();
  const enKeys = Object.keys(I18N.en).sort();
  const frKeys = Object.keys(I18N.fr).sort();

  assert.deepEqual(enKeys, viKeys, 'I18N.en keys must match I18N.vi');
  assert.deepEqual(frKeys, viKeys, 'I18N.fr keys must match I18N.vi');

  const attrMatches = [
    ...indexHtml.matchAll(/data-i18n(?:-html|-placeholder)?="([^"]+)"/g)
  ].map((m) => m[1]);

  assert.ok(attrMatches.length > 0);
  for (const key of attrMatches) {
    assert.ok(Object.prototype.hasOwnProperty.call(I18N.vi, key), `Missing I18N key for attribute: ${key}`);
  }
});

test('Formatting, escaping, and date helpers work accurately', () => {
  const sb = createFrontendSandbox();

  assert.equal(sb.call('escapeHtml', `<script>"a"&'b'</script>`), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;');
  assert.equal(sb.call('padZero', 4), '04');
  assert.equal(sb.call('padZero', 12), '12');
  assert.equal(sb.call('shortDateLabel', '2026-12-08'), '08/12');
  assert.equal(sb.call('formatWeightNumber', 5.65), '5,650');
  assert.equal(sb.call('formatWeightNumber', 0), '');
  assert.equal(sb.call('formatWeightKgG', 6.1234), '6,123 kg');

  const age = sb.call('formatAliceAge', '2026-09-04');
  assert.equal(typeof age, 'string');
  assert.ok(age.length > 0);

  assert.equal(sb.call('formatLocalDate', new Date(2026, 11, 8)), '2026-12-08');
  assert.match(sb.call('generateEntryId'), /^e_\d+_[a-z0-9]+$/);
});

test('buildValidatedEntry validates inputs and constructs canonical entries', () => {
  const sb = createFrontendSandbox();

  const missingDt = sb.call('buildValidatedEntry', 'milk', { date: '', time: '08:00', milkVolume: '120' });
  assert.equal(missingDt.ok, false);
  assert.equal(missingDt.errorKey, 'editErrDateTime');

  const badMilk = sb.call('buildValidatedEntry', 'milk', { date: '2026-12-08', time: '08:00', milkVolume: '0' }, { errorPrefix: 'submit' });
  assert.equal(badMilk.ok, false);
  assert.equal(badMilk.errorKey, 'submitErrMilk');
  assert.equal(badMilk.focusField, 'milk');

  const okMilk = sb.call('buildValidatedEntry', 'milk', { date: '2026-12-08', time: '08:00', milkVolume: '120', notes: '  warm  ' });
  assert.equal(okMilk.ok, true);
  assert.equal(okMilk.entry.amount, 120);
  assert.equal(okMilk.entry.unit, 'ml');
  assert.equal(okMilk.entry.title, '🍼 Sữa: 120 ml');
  assert.equal(okMilk.entry.notes, 'warm');

  const okMedNoDose = sb.call('buildValidatedEntry', 'meds', {
    date: '2026-12-08', time: '09:00', medType: 'Thuốc khác', medCustomName: 'Gaviscon', medAmount: '', medUnit: 'ml'
  });
  assert.equal(okMedNoDose.ok, true);
  assert.equal(okMedNoDose.entry.title, '💊 Gaviscon');
  assert.equal(okMedNoDose.entry.unit, '');

  const badMedDose = sb.call('buildValidatedEntry', 'meds', {
    date: '2026-12-08', time: '09:00', medType: 'Doliprane', medAmount: '-1', medUnit: 'ml'
  }, { errorPrefix: 'edit' });
  assert.equal(badMedDose.ok, false);
  assert.equal(badMedDose.errorKey, 'editErrMedDose');
  assert.equal(badMedDose.focusField, 'medAmount');
});

test('Entry parsing, sorting, and latest weight computation work accurately', () => {
  const sb = createFrontendSandbox();

  assert.equal(sb.call('parseWeightKg', { mode: 'weight', amount: 5.8 }), 5.8);
  assert.equal(sb.call('parseWeightKg', { mode: 'weight', amount: '', title: '⚖️ 5 kg 650' }), 5.65);
  assert.equal(sb.call('parseWeightKg', { mode: 'weight', amount: '', title: '⚖️ Cân nặng: 6,12 kg' }), 6.12);
  assert.equal(sb.call('parseWeightKg', { mode: 'milk', amount: 120 }), null);

  assert.equal(sb.call('parseMilkMl', { mode: 'milk', amount: 150 }), 150);
  assert.equal(sb.call('parseMilkMl', { mode: 'milk', amount: '', title: '🍼 Sữa: 110 ml' }), 110);
  assert.equal(sb.call('parseMilkMl', { mode: 'poop' }), 0);

  assert.equal(sb.call('inferPoopStatus', { category: 'Hơi lỏng' }), 'Hơi lỏng');
  assert.equal(sb.call('inferPoopStatus', { title: '💩 Đi ngoài (Ít)' }), 'Ít');
  assert.equal(sb.call('inferPoopStatus', { title: '💩 Đi ngoài' }), 'Bình thường');

  assert.equal(sb.call('getEffectiveEntryTime', { time: '09:30' }), '09:30');
  assert.equal(
    sb.call('getEffectiveEntryTime', { mode: 'weight', date: '2026-12-01', time: '', createdAt: new Date(2026, 11, 1, 8, 15, 0).toISOString() }),
    '08:15'
  );

  const iso = sb.call('buildCreatedAtIso', '2026-12-01', '08:15');
  assert.match(iso, /^\d{4}-\d{2}-\d{2}T/);

  const sorted = sb.call('sortEntriesNewest', [
    { id: '1', date: '2026-12-01', time: '08:00', createdAt: '2026-12-01T08:00:00Z' },
    { id: '2', date: '2026-12-02', time: '07:00', createdAt: '2026-12-02T07:00:00Z' },
    { id: '3', date: '2026-12-01', time: '12:00', createdAt: '2026-12-01T12:00:00Z' }
  ]);
  assert.deepEqual([...sorted.map((x) => x.id)], ['2', '3', '1']);

  const latestKg = sb.call('computeLatestWeightFromEntries', [
    { mode: 'weight', date: '2026-11-01', time: '08:00', amount: 5.1 },
    { mode: 'milk', date: '2026-12-01', time: '09:00', amount: 120 },
    { mode: 'weight', date: '2026-12-05', time: '08:00', amount: 5.95 }
  ]);
  assert.equal(latestKg, 5.95);
});

test('WHO interpolation, date range filtering, Pearson correlation, and signature work', () => {
  const sb = createFrontendSandbox();

  const who0 = sb.call('interpolateWho', 0);
  assert.equal(who0.median, 3.2);
  const whoMid = sb.call('interpolateWho', 0.5);
  assert.equal(whoMid.median, 3.7);

  const ageMo = sb.call('ageInMonthsAt', '2026-09-04');
  assert.equal(ageMo, 0);

  const r = sb.call('pearsonCorr', [1, 2, 3], [2, 4, 6]);
  assert.ok(Math.abs(r - 1) < 1e-9);
  assert.equal(sb.call('pearsonCorr', [1], [2]), null);

  const today = sb.call('todayStr');
  const old = '2020-01-01';
  const filtered = sb.call('filterByDateRange', [{ date: old }, { date: today }], '7');
  assert.deepEqual([...filtered].map((x) => ({ ...x })), [{ date: today }]);
  assert.equal(sb.call('filterByDateRange', [{ date: old }, { date: today }], 'all').length, 2);

  const sig = sb.call('entriesSignature', [{ id: 'a', date: '2026-12-01', time: '08:00', amount: 120, title: 'T', notes: 'N' }]);
  assert.equal(sig, '1|a:2026-12-01:08:00:120:T:N');

  const maResult = sb.call('computeMa7Map', [
    { date: '2026-09-05', ml: 300, feeds: 4 },
    { date: '2026-12-01', ml: 600, feeds: 6 },
    { date: '2026-12-02', ml: 700, feeds: 6 },
    { date: '2026-12-08', ml: 200, feeds: 2 }
  ], '2026-12-08');
  assert.equal(maResult.fullAll.length, 2);
  assert.equal(maResult.ma7Map['2026-12-01'], 600);
  assert.equal(maResult.ma7Map['2026-12-02'], 650);
  assert.equal(maResult.ma7Map['2026-09-05'], undefined);
  assert.equal(maResult.ma7Map['2026-12-08'], undefined);
});

test('Entry titles localize across vi, en, and fr', () => {
  const sb = createFrontendSandbox();
  const milkItem = { mode: 'milk', amount: 120, title: '🍼 Sữa: 120 ml' };
  const poopItem = { mode: 'poop', category: 'Hơi lỏng', title: '💩 Đi ngoài (Hơi lỏng)' };
  const medItem = { mode: 'meds', category: 'Doliprane', amount: 2.5, unit: 'ml', title: '💊 Doliprane: 2.5 ml' };

  sb.call('applyLanguage', 'vi', false);
  assert.equal(sb.call('formatEntryTitleForDisplay', milkItem), '🍼 Sữa: 120 ml');

  sb.call('applyLanguage', 'en', false);
  assert.equal(sb.call('formatEntryTitleForDisplay', milkItem), '🍼 Milk: 120 ml');
  assert.equal(sb.call('formatEntryTitleForDisplay', poopItem), '💩 Diaper (Slightly loose)');
  assert.equal(sb.call('formatEntryTitleForDisplay', medItem), '💊 Doliprane: 2.5 ml');

  sb.call('applyLanguage', 'fr', false);
  assert.equal(sb.call('formatEntryTitleForDisplay', milkItem), '🍼 Lait : 120 ml');
  assert.equal(sb.call('formatEntryTitleForDisplay', poopItem), '💩 Selles (Un peu liquide)');
});
