import {
    DEFAULT_LATEST_WEIGHT_KG,
    GAS_PIN_KEY,
    GAS_URL_KEY,
    LATEST_WEIGHT_KEY,
    MEDS_ENABLED_KEY,
    POOP_DEFAULT_STATUS,
    SHEET_URL_KEY,
    SOLIDS_ENABLED_KEY,
    SOLID_DEFAULT_TYPE,
    STORAGE_ENTRIES_KEY
} from './config.js';
import { computeLatestWeightFromEntries, sortEntriesNewest } from './entries.js';

export const state = {
    currentTab: 'milk',
    selectedPoopStatus: POOP_DEFAULT_STATUS,
    weightInputDirty: false,
    selectedSolidType: SOLID_DEFAULT_TYPE,
    selectedSolidUnit: 'g',
    selectedMedType: 'Doliprane',
    selectedMedUnit: 'ml',
    hasManuallyEditedDateTime: false,
    lastSubmitAt: 0,
    isSubmitting: false,
    isRefreshing: false,
    activeFetchController: null,
    syncVersion: 0,
    lastResumeSyncAt: 0,
    toastTimer: null,
    pendingDeleteId: null,
    pendingEditItem: null,
    serverSupportsUpdate: false,
    dashRange: '7',
    chartRanges: {
        weight: 'all',
        velocity: 'all',
        weekly: 'all'
    },
    dashHoverIdx: -1,
    lastDashState: { rows: [], ma7Map: {}, today: '' },
    allEntries: []
};

export function getGasUrl() {
    return (localStorage.getItem(GAS_URL_KEY) || '').trim();
}

export function getGasPin() {
    return (localStorage.getItem(GAS_PIN_KEY) || '').trim();
}

export function isSheetConnected() {
    return Boolean(getGasUrl());
}

export function isSolidsEnabled() {
    return localStorage.getItem(SOLIDS_ENABLED_KEY) === 'true';
}

export function isMedsEnabled() {
    return localStorage.getItem(MEDS_ENABLED_KEY) === 'true';
}

export function getSheetUrl() {
    return (localStorage.getItem(SHEET_URL_KEY) || '').trim();
}

export function getLatestWeightKg() {
    const fromData = computeLatestWeightFromEntries(state.allEntries);
    if (fromData !== null) return fromData;
    const saved = parseFloat(localStorage.getItem(LATEST_WEIGHT_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_LATEST_WEIGHT_KG;
}

export function loadCachedEntries() {
    try {
        const raw = localStorage.getItem(STORAGE_ENTRIES_KEY);
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? sortEntriesNewest(parsed) : [];
    } catch {
        return [];
    }
}
