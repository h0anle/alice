import { ALICE_BIRTH_DATE, PARTIAL_START_DATE, WHO_GIRLS_WEIGHT } from './config.js';
import { parseMilkMl, parseWeightKg, todayStr } from './entries.js';

export function interpolateWho(ageMonths) {
    const clamped = Math.max(0, Math.min(24, ageMonths));
    const i0 = Math.floor(clamped);
    const i1 = Math.min(24, i0 + 1);
    const t = clamped - i0;
    const a = WHO_GIRLS_WEIGHT[i0];
    const b = WHO_GIRLS_WEIGHT[i1];
    return {
        sd_2: a[1] + (b[1] - a[1]) * t,
        sd_1: a[2] + (b[2] - a[2]) * t,
        median: a[3] + (b[3] - a[3]) * t,
        sd1: a[4] + (b[4] - a[4]) * t,
        sd2: a[5] + (b[5] - a[5]) * t
    };
}

export function ageInMonthsAt(dateStr) {
    const d0 = new Date(ALICE_BIRTH_DATE + 'T00:00:00');
    const d1 = new Date(dateStr + 'T00:00:00');
    return Math.max(0, (d1 - d0) / (86400000 * 30.4375));
}

export function buildDailySeries(entries) {
    const map = new Map();
    (entries || []).forEach(e => {
        if (!e.date) return;
        if (!map.has(e.date)) {
            map.set(e.date, { date: e.date, ml: 0, feeds: 0, solidsG: 0, notesCount: 0 });
        }
        const row = map.get(e.date);
        if (e.mode === 'milk') {
            row.feeds += 1;
            row.ml += parseMilkMl(e);
        } else if (e.mode === 'solids' && e.unit === 'g' && Number(e.amount)) {
            row.solidsG += Number(e.amount);
        }
        if (e.notes) row.notesCount += 1;
    });
    return [...map.values()].sort((a, b) => a.date < b.date ? -1 : 1);
}

export function buildWeightSeries(entries) {
    const byDate = new Map();
    (entries || []).forEach(e => {
        if (e.mode !== 'weight' || !e.date) return;
        const kg = parseWeightKg(e);
        if (kg === null) return;
        const clothed = /quần áo/i.test(e.title || '') || /quần áo/i.test(e.notes || '');
        if (!byDate.has(e.date)) {
            byDate.set(e.date, { date: e.date, kg, clothed, title: e.title });
        }
    });
    return [...byDate.values()].sort((a, b) => a.date < b.date ? -1 : 1);
}

export function pearsonCorr(xs, ys) {
    if (xs.length < 2) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < xs.length; i++) {
        num += (xs[i] - mx) * (ys[i] - my);
        dx += (xs[i] - mx) ** 2;
        dy += (ys[i] - my) ** 2;
    }
    const den = Math.sqrt(dx * dy);
    return den ? num / den : null;
}

export function computeMa7Map(dailyAll, today = todayStr()) {
    const fullAll = dailyAll.filter(r => r.feeds > 0 && r.date !== PARTIAL_START_DATE && r.date !== today);
    const ma7Map = {};
    fullAll.forEach((r, idx) => {
        const win = fullAll.slice(Math.max(0, idx - 6), idx + 1);
        ma7Map[r.date] = win.reduce((s, x) => s + x.ml, 0) / win.length;
    });
    return { fullAll, ma7Map };
}
