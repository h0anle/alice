import { POOP_DEFAULT_STATUS, SOLID_DEFAULT_TYPE, MED_OTHER_TYPE } from './config.js';

export function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function padZero(num) {
    return String(num).padStart(2, '0');
}

export function formatLocalDate(dateObj) {
    return `${dateObj.getFullYear()}-${padZero(dateObj.getMonth() + 1)}-${padZero(dateObj.getDate())}`;
}

export function generateEntryId() {
    return `e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayStr() {
    return formatLocalDate(new Date());
}

export function dateDaysAgoStr(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return formatLocalDate(d);
}

export function shortDateLabel(dateStr) {
    const p = String(dateStr || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}` : dateStr;
}

export function formatWeightNumber(kg) {
    const num = parseFloat(kg);
    if (!Number.isFinite(num) || num <= 0) return '';
    return num.toFixed(3).replace('.', ',');
}

export function formatWeightKgG(kg) {
    const formatted = formatWeightNumber(kg);
    return formatted ? `${formatted} kg` : '';
}

export function parseWeightKg(entry) {
    if (!entry || entry.mode !== 'weight') return null;
    if (entry.amount !== '' && entry.amount !== null && entry.amount !== undefined) {
        const n = Number(entry.amount);
        if (Number.isFinite(n) && n > 0) return n;
    }
    const title = String(entry.title || '');
    const mKgG = title.match(/(\d+)\s*kg\s*(\d+)/i);
    if (mKgG) return parseFloat(`${mKgG[1]}.${mKgG[2]}`);
    const mDec = title.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    if (mDec) return parseFloat(mDec[1].replace(',', '.'));
    return null;
}

export function parseMilkMl(entry) {
    if (!entry || entry.mode !== 'milk') return 0;
    if (entry.amount !== '' && entry.amount !== null && entry.amount !== undefined) {
        const n = Number(entry.amount);
        if (Number.isFinite(n) && n > 0) return n;
    }
    const m = String(entry.title || '').match(/(\d+)\s*ml/i);
    return m ? parseInt(m[1], 10) : 0;
}

export function inferPoopStatus(item) {
    if (item && item.category) return item.category;
    const title = String((item && item.title) || '');
    const m = title.match(/\(([^)]+)\)/);
    return m ? m[1].trim() : POOP_DEFAULT_STATUS;
}

export function getEffectiveEntryTime(item) {
    if (item && item.time && String(item.time).trim()) {
        return String(item.time).trim();
    }
    if (item && item.mode === 'weight' && item.createdAt) {
        const d = new Date(item.createdAt);
        if (!Number.isNaN(d.getTime())) {
            const localDate = formatLocalDate(d);
            const hh = d.getHours();
            const mm = d.getMinutes();
            if (localDate === item.date && !(hh === 0 && mm === 0)) {
                return `${padZero(hh)}:${padZero(mm)}`;
            }
        }
    }
    return '';
}

export function buildCreatedAtIso(dateVal, timeVal, fallbackIso) {
    if (dateVal && timeVal) {
        const [y, m, d] = String(dateVal).split('-').map(Number);
        const [hh, mm] = String(timeVal).split(':').map(Number);
        if (y && m && d && !Number.isNaN(hh) && !Number.isNaN(mm)) {
            return new Date(y, m - 1, d, hh, mm, 0).toISOString();
        }
    }
    return fallbackIso || new Date().toISOString();
}

export function sortEntriesNewest(list) {
    return [...list].sort((a, b) => {
        const da = a.date || '';
        const db = b.date || '';
        if (da !== db) return da < db ? 1 : -1;
        const ta = getEffectiveEntryTime(a) || '00:00';
        const tb = getEffectiveEntryTime(b) || '00:00';
        if (ta !== tb) return ta < tb ? 1 : -1;
        const ca = a.createdAt || '';
        const cb = b.createdAt || '';
        return ca < cb ? 1 : (ca > cb ? -1 : 0);
    });
}

export function computeLatestWeightFromEntries(entries) {
    const sorted = sortEntriesNewest(entries || []);
    for (const e of sorted) {
        const kg = parseWeightKg(e);
        if (kg !== null) return kg;
    }
    return null;
}

export function buildValidatedEntry(mode, fields, options = {}) {
    const {
        errorPrefix = 'submit',
        existingItem = null,
        id = (existingItem && existingItem.id) || generateEntryId()
    } = options;
    const dateVal = String(fields.date || '').trim();
    const timeVal = String(fields.time || '').trim();
    const notesVal = String(fields.notes || '').trim();

    if (!dateVal || !timeVal) {
        return { ok: false, errorKey: 'editErrDateTime', focusField: null };
    }

    let amount = '';
    let unit = '';
    let category = '';
    let title = '';

    if (mode === 'milk') {
        amount = parseInt(fields.milkVolume, 10);
        if (!amount || amount <= 0) {
            return { ok: false, errorKey: `${errorPrefix}ErrMilk`, focusField: 'milk' };
        }
        unit = 'ml';
        title = `🍼 Sữa: ${amount} ml`;
    } else if (mode === 'solids') {
        amount = parseFloat(fields.solidsAmount);
        if (!amount || amount <= 0) {
            return { ok: false, errorKey: `${errorPrefix}ErrSolids`, focusField: 'solids' };
        }
        unit = fields.solidsUnit || 'g';
        category = fields.solidsType || SOLID_DEFAULT_TYPE;
        title = `🥣 ${category}: ${amount} ${unit}`;
    } else if (mode === 'weight') {
        amount = parseFloat(fields.weightKg);
        if (!amount || amount <= 0) {
            return { ok: false, errorKey: `${errorPrefix}ErrWeight`, focusField: 'weight' };
        }
        unit = 'kg';
        title = `⚖️ Cân nặng: ${formatWeightNumber(amount)} kg`;
    } else if (mode === 'poop') {
        category = fields.poopStatus || POOP_DEFAULT_STATUS;
        title = category !== POOP_DEFAULT_STATUS ? `💩 Đi ngoài (${category})` : '💩 Đi ngoài';
    } else if (mode === 'meds') {
        const medName = fields.medType === MED_OTHER_TYPE
            ? String(fields.medCustomName || '').trim()
            : String(fields.medType || '').trim();
        if (!medName) {
            return { ok: false, errorKey: `${errorPrefix}ErrMedName`, focusField: 'medName' };
        }
        const rawAmt = String(fields.medAmount ?? '').trim();
        if (rawAmt !== '') {
            amount = parseFloat(rawAmt);
            if (!Number.isFinite(amount) || amount <= 0) {
                return { ok: false, errorKey: `${errorPrefix}ErrMedDose`, focusField: 'medAmount' };
            }
            unit = fields.medUnit || 'ml';
            title = `💊 ${medName}: ${amount} ${unit}`;
        } else {
            amount = '';
            unit = '';
            title = `💊 ${medName}`;
        }
        category = medName;
    }

    const createdAt = mode === 'weight'
        ? buildCreatedAtIso(dateVal, timeVal, existingItem && existingItem.createdAt)
        : ((existingItem && existingItem.createdAt) || new Date().toISOString());

    return {
        ok: true,
        entry: {
            id,
            mode,
            date: dateVal,
            time: timeVal,
            amount,
            unit,
            category,
            title,
            notes: notesVal,
            createdAt
        }
    };
}

export function entriesSignature(list) {
    if (!Array.isArray(list) || list.length === 0) return '0';
    return `${list.length}|${list.map(e => `${e.id}:${e.date}:${e.time || ''}:${e.amount ?? ''}:${e.title || ''}:${e.notes || ''}`).join(';')}`;
}

export function filterByDateRange(items, rangeKey, getDate = (item) => item.date) {
    if (rangeKey === 'all') return items;
    const n = parseInt(rangeKey, 10);
    if (!Number.isFinite(n) || n <= 0) return items;
    const cutoff = dateDaysAgoStr(n - 1);
    return items.filter(item => getDate(item) >= cutoff);
}
