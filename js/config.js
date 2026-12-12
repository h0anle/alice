export const ALICE_BIRTH_DATE = '2026-09-04';
export const PARTIAL_START_DATE = '2026-09-05';
export const DEFAULT_LATEST_WEIGHT_KG = 5.52;
export const GAS_URL_PREFIX = 'https://script.google.com/';
export const POOP_DEFAULT_STATUS = 'Bình thường';
export const SOLID_DEFAULT_TYPE = 'Bột / Cháo';
export const MED_OTHER_TYPE = 'Thuốc khác';

export const AUTO_SYNC_INTERVAL_MS = 15000;
export const FETCH_TIMEOUT_MS = 12000;
export const WRITE_TIMEOUT_MS = 20000;

export const STORAGE_ENTRIES_KEY = 'alice_sheet_entries_cache_v1';
export const GAS_URL_KEY = 'alice_gas_url_v1';
export const GAS_PIN_KEY = 'alice_family_pin_v1';
export const SHEET_URL_KEY = 'alice_sheet_url_v1';
export const SOLIDS_ENABLED_KEY = 'alice_enable_solids_v1';
export const MEDS_ENABLED_KEY = 'alice_enable_meds_v1';
export const PRESET_MED_TYPES = ['Doliprane', 'Ibuprofen / Advil', 'Vitamin D', 'Men tiêu hóa', 'Siro ho', 'Kháng sinh', 'Oresol / SRO'];
export const LATEST_WEIGHT_KEY = 'alice_latest_weight_kg_v1';
export const HISTORY_DAYS_KEY = 'alice_history_days_v1';
export const LANG_KEY = 'alice_lang_v1';

// Chuẩn tăng trưởng WHO bé gái 0–24 tháng: [ageMonths, -2SD, -1SD, median(0SD), +1SD, +2SD]
export const WHO_GIRLS_WEIGHT = [
    [0, 2.4, 2.8, 3.2, 3.7, 4.2],
    [1, 3.2, 3.6, 4.2, 4.8, 5.5],
    [2, 3.9, 4.5, 5.1, 5.8, 6.6],
    [3, 4.5, 5.2, 5.8, 6.6, 7.5],
    [4, 5.0, 5.7, 6.4, 7.3, 8.2],
    [5, 5.4, 6.1, 6.9, 7.8, 8.8],
    [6, 5.7, 6.5, 7.3, 8.2, 9.3],
    [7, 6.0, 6.8, 7.6, 8.6, 9.8],
    [8, 6.3, 7.0, 7.9, 9.0, 10.2],
    [9, 6.5, 7.3, 8.2, 9.3, 10.5],
    [10, 6.7, 7.5, 8.5, 9.6, 10.9],
    [11, 6.9, 7.7, 8.7, 9.9, 11.2],
    [12, 7.0, 7.9, 8.9, 10.1, 11.5],
    [13, 7.2, 8.1, 9.2, 10.4, 11.8],
    [14, 7.4, 8.3, 9.4, 10.6, 12.1],
    [15, 7.6, 8.5, 9.6, 10.9, 12.4],
    [16, 7.7, 8.7, 9.8, 11.1, 12.6],
    [17, 7.9, 8.9, 10.0, 11.4, 12.9],
    [18, 8.1, 9.1, 10.2, 11.6, 13.2],
    [19, 8.2, 9.2, 10.4, 11.8, 13.5],
    [20, 8.4, 9.4, 10.6, 12.1, 13.7],
    [21, 8.6, 9.6, 10.9, 12.3, 14.0],
    [22, 8.7, 9.8, 11.1, 12.5, 14.3],
    [23, 8.9, 10.0, 11.3, 12.8, 14.6],
    [24, 9.0, 10.2, 11.5, 13.0, 14.8]
];

export const TAB_CONFIG = {
    milk: {
        icon: '🍼',
        metaColor: '#F59E0B',
        bodyBg: 'bg-amber-50/80',
        headerBg: 'bg-amber-400 border-amber-300',
        cardBorder: 'border-amber-200',
        bannerClass: 'bg-amber-50 border-amber-200/80 text-amber-900',
        nowBtnColor: 'text-amber-600',
        btnClass: 'bg-amber-400 hover:bg-amber-500 text-slate-950 shadow-amber-200/80',
        activeTabClass: 'font-extrabold bg-amber-400 text-slate-950 shadow-sm',
        notePlaceholderKey: 'milkNotePlaceholder',
        badgeKey: 'tabMilk',
        badgeBg: 'bg-amber-100 text-amber-900',
        rowBg: 'bg-amber-100/75 border-amber-300/80'
    },
    solids: {
        icon: '🥣',
        metaColor: '#10B981',
        bodyBg: 'bg-emerald-50/80',
        headerBg: 'bg-emerald-500 border-emerald-400',
        cardBorder: 'border-emerald-200',
        bannerClass: 'bg-emerald-50 border-emerald-200/80 text-emerald-900',
        nowBtnColor: 'text-emerald-700',
        btnClass: 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-200/80',
        activeTabClass: 'font-extrabold bg-emerald-500 text-white shadow-sm',
        notePlaceholderKey: 'solidsNotePlaceholder',
        badgeKey: 'tabSolids',
        badgeBg: 'bg-emerald-100 text-emerald-900',
        rowBg: 'bg-emerald-100/75 border-emerald-300/80'
    },
    weight: {
        icon: '⚖️',
        metaColor: '#EC4899',
        bodyBg: 'bg-pink-50/80',
        headerBg: 'bg-pink-400 border-pink-300',
        cardBorder: 'border-pink-200',
        bannerClass: 'bg-pink-50 border-pink-200/80 text-pink-900',
        nowBtnColor: 'text-pink-600',
        btnClass: 'bg-pink-500 hover:bg-pink-600 text-white shadow-pink-200/80',
        activeTabClass: 'font-extrabold bg-pink-500 text-white shadow-sm',
        notePlaceholderKey: 'weightNotePlaceholder',
        badgeKey: 'tabWeight',
        badgeBg: 'bg-pink-100 text-pink-900',
        rowBg: 'bg-pink-100/75 border-pink-300/80'
    },
    poop: {
        icon: '💩',
        metaColor: '#78350F',
        bodyBg: 'bg-stone-100',
        headerBg: 'bg-amber-800 border-amber-700',
        cardBorder: 'border-amber-800/25',
        bannerClass: 'bg-amber-900/10 border-amber-800/20 text-amber-950',
        nowBtnColor: 'text-amber-800',
        btnClass: 'bg-amber-900 hover:bg-amber-950 text-white shadow-stone-300',
        activeTabClass: 'font-extrabold bg-amber-900 text-white shadow-sm',
        notePlaceholderKey: 'poopNotePlaceholder',
        badgeKey: 'tabPoop',
        badgeBg: 'bg-amber-900/15 text-amber-950',
        rowBg: 'bg-amber-900/[0.11] border-amber-900/25'
    },
    meds: {
        icon: '💊',
        metaColor: '#0EA5E9',
        bodyBg: 'bg-sky-50/80',
        headerBg: 'bg-sky-500 border-sky-400',
        cardBorder: 'border-sky-200',
        bannerClass: 'bg-sky-50 border-sky-200/80 text-sky-900',
        nowBtnColor: 'text-sky-600',
        btnClass: 'bg-sky-500 hover:bg-sky-600 text-white shadow-sky-200/80',
        activeTabClass: 'font-extrabold bg-sky-500 text-white shadow-sm',
        notePlaceholderKey: 'medsNotePlaceholder',
        badgeKey: 'tabMeds',
        badgeBg: 'bg-sky-100 text-sky-900',
        rowBg: 'bg-sky-100/75 border-sky-300/80'
    },
    dashboard: {
        icon: '📊',
        metaColor: '#4F46E5',
        bodyBg: 'bg-slate-100',
        headerBg: 'bg-indigo-600 border-indigo-500',
        cardBorder: 'border-indigo-200',
        nowBtnColor: 'text-indigo-600',
        btnClass: 'bg-indigo-600 text-white',
        activeTabClass: 'font-extrabold bg-indigo-600 text-white shadow-sm',
        notePlaceholderKey: 'milkNotePlaceholder',
        badgeKey: 'tabDashboard',
        badgeBg: 'bg-indigo-100 text-indigo-900'
    }
};
