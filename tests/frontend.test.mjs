import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { I18N } from '../js/i18n-data.js';
import {
    buildCreatedAtIso,
    buildValidatedEntry,
    computeLatestWeightFromEntries,
    entriesSignature,
    escapeHtml,
    filterByDateRange,
    formatLocalDate,
    formatWeightKgG,
    formatWeightNumber,
    generateEntryId,
    getEffectiveEntryTime,
    inferPoopStatus,
    padZero,
    parseMilkMl,
    parseWeightKg,
    shortDateLabel,
    sortEntriesNewest,
    todayStr
} from '../js/entries.js';
import {
    formatAliceAge,
    formatEntryTitleForDisplay,
    setCurrentLang
} from '../js/i18n.js';
import {
    ageInMonthsAt,
    buildDailySeries,
    buildWeightSeries,
    computeMa7Map,
    interpolateWho,
    pearsonCorr
} from '../js/analytics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');
const JS_DIR = path.join(ROOT, 'js');
const DOM_PATH = path.join(JS_DIR, 'dom.js');

const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');

test('index.html loads versioned ES modules via importmap and preserves /alice/ PWA paths', () => {
    const entryMatch = indexHtml.match(/<script type="module" src="\.\/js\/app\.js\?v=([^"]+)"><\/script>/);
    assert.ok(entryMatch, 'index.html must load ./js/app.js with a ?v=<version> cache-busting query');
    const assetVersion = entryMatch[1];

    const importMapMatch = indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/);
    assert.ok(importMapMatch, 'index.html must declare an importmap to cache-bust all ES modules atomically');
    assert.ok(
        indexHtml.indexOf('<script type="importmap">') < indexHtml.indexOf('<script type="module"'),
        'importmap must appear before <script type="module">'
    );

    const importMap = JSON.parse(importMapMatch[1]);
    const jsFiles = fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).sort();
    const expectedImports = Object.fromEntries(
        jsFiles.map((f) => [`./js/${f}`, `./js/${f}?v=${assetVersion}`])
    );
    assert.deepEqual(importMap.imports, expectedImports, 'importmap must map every js/*.js module to the same ?v= version');

    assert.match(indexHtml, /href="\/alice\/manifest\.webmanifest\?v=4"/);
    assert.match(indexHtml, /href="\/alice\/icons\/favicon-32\.png\?v=4"/);
    assert.match(indexHtml, /href="\/alice\/icons\/icon-192\.png\?v=4"/);
    assert.match(indexHtml, /href="\/alice\/icons\/apple-touch-icon\.png\?v=4"/);

    const inlineScripts = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(inlineScripts.length, 1, 'Only Tailwind config inline script should remain in index.html');
    for (const s of inlineScripts) {
        assert.doesNotThrow(() => new Function(s));
    }

    const navMatch = indexHtml.match(/<nav id="mainNav"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, 'Missing #mainNav element');
    const tabOrder = [...navMatch[0].matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(tabOrder, ['milk', 'solids', 'poop', 'meds', 'weight', 'dashboard']);
});

test('ES module graph under js/ has valid imports and zero circular dependencies', () => {
    const files = fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).sort();
    assert.ok(files.includes('app.js'));

    const graph = new Map();
    for (const file of files) {
        const fullPath = path.join(JS_DIR, file);
        const src = fs.readFileSync(fullPath, 'utf8');
        const imports = [...src.matchAll(/^\s*import\s+[\s\S]*?\s+from\s+['"](\.[^'"]+)['"];?/gm)].map((m) => m[1]);
        const deps = imports.map((rel) => {
            const resolved = path.resolve(JS_DIR, rel);
            assert.ok(fs.existsSync(resolved), `Missing import target "${rel}" from ${file}`);
            return path.basename(resolved);
        });
        graph.set(file, deps);
    }

    const visiting = new Set();
    const visited = new Set();
    function dfs(node, trail) {
        if (visiting.has(node)) {
            assert.fail(`Circular dependency detected: ${[...trail, node].join(' -> ')}`);
        }
        if (visited.has(node)) return;
        visiting.add(node);
        for (const dep of graph.get(node) || []) {
            dfs(dep, [...trail, node]);
        }
        visiting.delete(node);
        visited.add(node);
    }

    for (const file of files) {
        dfs(file, []);
    }
});

test('Every getElementById in js/dom.js matches an id in index.html', () => {
    const domSrc = fs.readFileSync(DOM_PATH, 'utf8');
    const referencedIds = [...domSrc.matchAll(/document\.getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
    assert.ok(referencedIds.length > 0);

    const htmlIds = new Set([...indexHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const id of referencedIds) {
        assert.ok(htmlIds.has(id), `DOM id "${id}" in js/dom.js not found in index.html`);
    }
});

test('I18N dictionaries have full vi/en/fr parity and cover all HTML i18n attributes', () => {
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
    assert.equal(escapeHtml(`<script>"a"&'b'</script>`), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;');
    assert.equal(padZero(4), '04');
    assert.equal(padZero(12), '12');
    assert.equal(shortDateLabel('2026-12-08'), '08/12');
    assert.equal(formatWeightNumber(5.65), '5,650');
    assert.equal(formatWeightNumber(0), '');
    assert.equal(formatWeightKgG(6.1234), '6,123 kg');

    setCurrentLang('vi');
    const age = formatAliceAge('2026-09-04');
    assert.equal(typeof age, 'string');
    assert.ok(age.length > 0);

    assert.equal(formatLocalDate(new Date(2026, 11, 8)), '2026-12-08');
    assert.match(generateEntryId(), /^e_\d+_[a-z0-9]+$/);
});

test('buildValidatedEntry validates inputs and constructs canonical entries', () => {
    const missingDt = buildValidatedEntry('milk', { date: '', time: '08:00', milkVolume: '120' });
    assert.equal(missingDt.ok, false);
    assert.equal(missingDt.errorKey, 'editErrDateTime');

    const badMilk = buildValidatedEntry('milk', { date: '2026-12-08', time: '08:00', milkVolume: '0' }, { errorPrefix: 'submit' });
    assert.equal(badMilk.ok, false);
    assert.equal(badMilk.errorKey, 'submitErrMilk');
    assert.equal(badMilk.focusField, 'milk');

    const okMilk = buildValidatedEntry('milk', { date: '2026-12-08', time: '08:00', milkVolume: '120', notes: '  warm  ' });
    assert.equal(okMilk.ok, true);
    assert.equal(okMilk.entry.amount, 120);
    assert.equal(okMilk.entry.unit, 'ml');
    assert.equal(okMilk.entry.title, '🍼 Sữa: 120 ml');
    assert.equal(okMilk.entry.notes, 'warm');

    const okMedNoDose = buildValidatedEntry('meds', {
        date: '2026-12-08', time: '09:00', medType: 'Thuốc khác', medCustomName: 'Gaviscon', medAmount: '', medUnit: 'ml'
    });
    assert.equal(okMedNoDose.ok, true);
    assert.equal(okMedNoDose.entry.title, '💊 Gaviscon');
    assert.equal(okMedNoDose.entry.unit, '');

    const badMedDose = buildValidatedEntry('meds', {
        date: '2026-12-08', time: '09:00', medType: 'Doliprane', medAmount: '-1', medUnit: 'ml'
    }, { errorPrefix: 'edit' });
    assert.equal(badMedDose.ok, false);
    assert.equal(badMedDose.errorKey, 'editErrMedDose');
    assert.equal(badMedDose.focusField, 'medAmount');
});

test('Entry parsing, sorting, and latest weight computation work accurately', () => {
    assert.equal(parseWeightKg({ mode: 'weight', amount: 5.8 }), 5.8);
    assert.equal(parseWeightKg({ mode: 'weight', amount: '', title: '⚖️ 5 kg 650' }), 5.65);
    assert.equal(parseWeightKg({ mode: 'weight', amount: '', title: '⚖️ Cân nặng: 6,12 kg' }), 6.12);
    assert.equal(parseWeightKg({ mode: 'milk', amount: 120 }), null);

    assert.equal(parseMilkMl({ mode: 'milk', amount: 150 }), 150);
    assert.equal(parseMilkMl({ mode: 'milk', amount: '', title: '🍼 Sữa: 110 ml' }), 110);
    assert.equal(parseMilkMl({ mode: 'poop' }), 0);

    assert.equal(inferPoopStatus({ category: 'Hơi lỏng' }), 'Hơi lỏng');
    assert.equal(inferPoopStatus({ title: '💩 Đi ngoài (Ít)' }), 'Ít');
    assert.equal(inferPoopStatus({ title: '💩 Đi ngoài' }), 'Bình thường');

    assert.equal(getEffectiveEntryTime({ time: '09:30' }), '09:30');
    assert.equal(
        getEffectiveEntryTime({ mode: 'weight', date: '2026-12-01', time: '', createdAt: new Date(2026, 11, 1, 8, 15, 0).toISOString() }),
        '08:15'
    );

    const iso = buildCreatedAtIso('2026-12-01', '08:15');
    assert.match(iso, /^\d{4}-\d{2}-\d{2}T/);

    const sorted = sortEntriesNewest([
        { id: '1', date: '2026-12-01', time: '08:00', createdAt: '2026-12-01T08:00:00Z' },
        { id: '2', date: '2026-12-02', time: '07:00', createdAt: '2026-12-02T07:00:00Z' },
        { id: '3', date: '2026-12-01', time: '12:00', createdAt: '2026-12-01T12:00:00Z' }
    ]);
    assert.deepEqual(sorted.map((x) => x.id), ['2', '3', '1']);

    const latestKg = computeLatestWeightFromEntries([
        { mode: 'weight', date: '2026-11-01', time: '08:00', amount: 5.1 },
        { mode: 'milk', date: '2026-12-01', time: '09:00', amount: 120 },
        { mode: 'weight', date: '2026-12-05', time: '08:00', amount: 5.95 }
    ]);
    assert.equal(latestKg, 5.95);
});

test('Analytics: series builders, WHO interpolation, Pearson correlation, and MA7 work', () => {
    const who0 = interpolateWho(0);
    assert.equal(who0.median, 3.2);
    const whoMid = interpolateWho(0.5);
    assert.equal(whoMid.median, 3.7);

    assert.equal(ageInMonthsAt('2026-09-04'), 0);

    const r = pearsonCorr([1, 2, 3], [2, 4, 6]);
    assert.ok(Math.abs(r - 1) < 1e-9);
    assert.equal(pearsonCorr([1], [2]), null);

    const today = todayStr();
    const old = '2020-01-01';
    const filtered = filterByDateRange([{ date: old }, { date: today }], '7');
    assert.deepEqual(filtered, [{ date: today }]);
    assert.equal(filterByDateRange([{ date: old }, { date: today }], 'all').length, 2);

    const sig = entriesSignature([{ id: 'a', date: '2026-12-01', time: '08:00', amount: 120, title: 'T', notes: 'N' }]);
    assert.equal(sig, '1|a:2026-12-01:08:00:120:T:N');

    const entries = [
        { mode: 'milk', date: '2026-12-01', amount: 120, notes: 'morning' },
        { mode: 'milk', date: '2026-12-01', amount: 130, notes: '' },
        { mode: 'solids', date: '2026-12-01', amount: 50, unit: 'g' },
        { mode: 'weight', date: '2026-12-01', amount: 6.05, title: '⚖️ 6.05 kg', notes: '' },
        { mode: 'weight', date: '2026-12-05', amount: 6.2, title: '⚖️ 6.20 kg', notes: 'quần áo' }
    ];
    const daily = buildDailySeries(entries);
    assert.equal(daily.length, 2);
    assert.equal(daily[0].ml, 250);
    assert.equal(daily[0].feeds, 2);
    assert.equal(daily[0].solidsG, 50);
    assert.equal(daily[0].notesCount, 1);
    assert.equal(daily[1].date, '2026-12-05');
    assert.equal(daily[1].feeds, 0);

    const weights = buildWeightSeries(entries);
    assert.equal(weights.length, 2);
    assert.equal(weights[0].clothed, false);
    assert.equal(weights[1].clothed, true);

    const maResult = computeMa7Map([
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
    const milkItem = { mode: 'milk', amount: 120, title: '🍼 Sữa: 120 ml' };
    const poopItem = { mode: 'poop', category: 'Hơi lỏng', title: '💩 Đi ngoài (Hơi lỏng)' };
    const medItem = { mode: 'meds', category: 'Doliprane', amount: 2.5, unit: 'ml', title: '💊 Doliprane: 2.5 ml' };

    setCurrentLang('vi');
    assert.equal(formatEntryTitleForDisplay(milkItem), '🍼 Sữa: 120 ml');

    setCurrentLang('en');
    assert.equal(formatEntryTitleForDisplay(milkItem), '🍼 Milk: 120 ml');
    assert.equal(formatEntryTitleForDisplay(poopItem), '💩 Diaper (Slightly loose)');
    assert.equal(formatEntryTitleForDisplay(medItem), '💊 Doliprane: 2.5 ml');

    setCurrentLang('fr');
    assert.equal(formatEntryTitleForDisplay(milkItem), '🍼 Lait : 120 ml');
    assert.equal(formatEntryTitleForDisplay(poopItem), '💩 Selles (Un peu liquide)');
});
