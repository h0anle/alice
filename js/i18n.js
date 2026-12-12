import { ALICE_BIRTH_DATE, POOP_DEFAULT_STATUS, SOLID_DEFAULT_TYPE } from './config.js';
import { I18N } from './i18n-data.js';
import { formatWeightNumber, inferPoopStatus, parseMilkMl, parseWeightKg } from './entries.js';

let currentLang = 'vi';

export function getCurrentLang() {
    return currentLang;
}

export function setCurrentLang(lang) {
    currentLang = I18N[lang] ? lang : 'vi';
    return currentLang;
}

export function t(key, params = {}) {
    const dict = I18N[currentLang] || I18N.vi;
    let str = dict[key] !== undefined ? dict[key] : (I18N.vi[key] !== undefined ? I18N.vi[key] : key);
    Object.entries(params).forEach(([k, v]) => {
        str = str.replaceAll(`{${k}}`, String(v));
    });
    return str;
}

export function localizeSolidType(raw) {
    const map = {
        'Bột / Cháo': 'solidTypePorridge',
        'Rau củ / Quả': 'solidTypeVeggies',
        'Đạm / Thịt cá': 'solidTypeProtein',
        'Bánh / Phụ': 'solidTypeSnack'
    };
    const k = map[raw];
    return k ? t(k) : String(raw || '');
}

export function localizeMedName(raw) {
    const map = {
        'Doliprane': 'medTypeDoliprane',
        'Ibuprofen / Advil': 'medTypeIbuprofen',
        'Vitamin D': 'medTypeVitD',
        'Men tiêu hóa': 'medTypeProbiotic',
        'Siro ho': 'medTypeCough',
        'Kháng sinh': 'medTypeAntibiotic',
        'Oresol / SRO': 'medTypeOrs',
        'Thuốc khác': 'medTypeOther'
    };
    const k = map[raw];
    return k ? t(k) : String(raw || '');
}

export function localizeUnit(raw) {
    const map = {
        'muỗng': 'unitSpoon',
        'giọt': 'unitDrop',
        'gói': 'unitSachet',
        'liều': 'unitDose'
    };
    const k = map[raw];
    return k ? t(k) : String(raw || '');
}

export function localizePoopStatus(raw) {
    const map = {
        'Ít': 'poopLight',
        'Bình thường': 'poopNormal',
        'Hơi lỏng': 'poopLoose',
        'Táo bón / Đặc': 'poopConstipated',
        'Nhiều': 'poopHeavy'
    };
    const k = map[raw];
    return k ? t(k) : String(raw || '');
}

export function stripLeadingEmoji(str) {
    return String(str || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
}

export function formatAliceAge(birthDateStr = ALICE_BIRTH_DATE) {
    const [by, bm, bd] = birthDateStr.split('-').map(Number);
    const now = new Date();
    let years = now.getFullYear() - by;
    let months = (now.getMonth() + 1) - bm;
    let days = now.getDate() - bd;

    if (days < 0) {
        const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
        days += prevMonthDays;
        months -= 1;
    }
    if (months < 0) {
        months += 12;
        years -= 1;
    }
    if (years < 0) return `0 ${t('ageDays')}`;

    const parts = [];
    if (years > 0) parts.push(`${years} ${years === 1 ? t('ageYear') : t('ageYears')}`);
    if (months > 0) parts.push(`${months} ${months === 1 ? t('ageMonth') : t('ageMonths')}`);
    if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? t('ageDay') : t('ageDays')}`);
    return parts.join(' ');
}

export function formatEntryTitleForDisplay(item) {
    if (!item) return '';
    const mode = item.mode || 'milk';
    if (mode === 'weight') {
        const kg = parseWeightKg(item);
        if (kg !== null) return t('titleWeight', { amount: formatWeightNumber(kg) });
        return String(item.title || '');
    }
    if (currentLang === 'vi') return String(item.title || '');
    if (mode === 'milk') {
        const ml = parseMilkMl(item);
        if (ml > 0) return t('titleMilk', { amount: ml });
        if (/ti mẹ/i.test(String(item.title || '')) || item.category === 'Ti mẹ') {
            return t('titleBreastfed');
        }
        return String(item.title || '');
    }
    if (mode === 'solids') {
        const typeLabel = stripLeadingEmoji(localizeSolidType(item.category || SOLID_DEFAULT_TYPE));
        const unitLabel = localizeUnit(item.unit || 'g');
        const amt = item.amount !== '' && item.amount !== undefined ? item.amount : '';
        return amt !== '' ? `🥣 ${typeLabel}: ${amt} ${unitLabel}` : `🥣 ${typeLabel}`;
    }
    if (mode === 'poop') {
        const st = inferPoopStatus(item);
        if (!st || st === POOP_DEFAULT_STATUS) return t('titlePoopNormal');
        const localizedSt = stripLeadingEmoji(localizePoopStatus(st));
        return t('titlePoopWithStatus', { status: localizedSt });
    }
    if (mode === 'meds') {
        const medLabel = stripLeadingEmoji(localizeMedName(item.category || 'Doliprane'));
        const unitLabel = localizeUnit(item.unit || '');
        const amt = item.amount !== '' && item.amount !== undefined ? item.amount : '';
        if (amt !== '' && unitLabel) return `💊 ${medLabel}: ${amt} ${unitLabel}`;
        if (amt !== '') return `💊 ${medLabel}: ${amt}`;
        return `💊 ${medLabel}`;
    }
    return String(item.title || '');
}
