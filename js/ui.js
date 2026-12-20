import { LATEST_WEIGHT_KEY, STORAGE_ENTRIES_KEY, TAB_CONFIG } from './config.js';
import {
    computeLatestWeightFromEntries,
    escapeHtml,
    formatLocalDate,
    formatWeightKgG,
    formatWeightNumber,
    padZero,
    parseWeightKg,
    shortDateLabel,
    sortEntriesNewest
} from './entries.js';
import { formatAliceAge, localizeMedName, localizeUnit, stripLeadingEmoji, t } from './i18n.js';
import { getLatestWeightKg, state } from './store.js';
import { dom } from './dom.js';

export function setLatestWeightKg(kg) {
    const num = parseFloat(kg);
    if (Number.isFinite(num) && num > 0) {
        localStorage.setItem(LATEST_WEIGHT_KEY, String(num));
        updateHeaderSubtitle();
    }
}

export function updateHeaderSubtitle() {
    const ageText = formatAliceAge();
    const weightText = formatWeightKgG(getLatestWeightKg());
    dom.headerSubtitle.textContent = weightText ? `${ageText} - ${weightText}` : ageText;
}

export function showToast(msg, type = 'error') {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    dom.toastMessage.textContent = msg;
    if (type === 'success') {
        dom.toastIcon.textContent = '✅';
        dom.toastBox.className = 'mb-3 p-3 rounded-2xl bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all';
    } else {
        dom.toastIcon.textContent = '⚠️';
        dom.toastBox.className = 'mb-3 p-3 rounded-2xl bg-rose-100 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all';
    }
    state.toastTimer = setTimeout(() => {
        dom.toastBox.classList.add('hidden');
    }, 4000);
}

export function setActiveButtonGroup(buttons, isActive, activeClass, inactiveClass) {
    buttons.forEach(btn => {
        btn.className = isActive(btn) ? activeClass : inactiveClass;
    });
}

export function updateRangeButtonsUI(buttons, activeRange, baseCls) {
    buttons.forEach(b => {
        const stateCls = b.dataset.range === activeRange
            ? 'font-extrabold text-white bg-indigo-600 shadow-sm'
            : 'font-bold text-slate-600 bg-slate-100';
        b.className = `${baseCls} px-2 py-1 rounded-lg text-[11px] ${stateCls} transition`;
    });
}

export function setDateTimeWithOffset(offsetMinutes = 0) {
    const target = new Date(Date.now() + offsetMinutes * 60000);
    dom.entryDateInput.value = formatLocalDate(target);
    dom.entryTimeInput.value = `${padZero(target.getHours())}:${padZero(target.getMinutes())}`;
}

export function setDefaultDateTimeForTab(tabKey) {
    const offset = tabKey === 'milk' ? -30 : 0;
    setDateTimeWithOffset(offset);
}

export function updateLastEntryBanner() {
    if (state.currentTab === 'dashboard') return;
    const cfg = TAB_CONFIG[state.currentTab] || TAB_CONFIG.milk;
    dom.lastEntryBanner.className = `rounded-xl px-3 py-2 text-center text-xs sm:text-sm font-extrabold border transition-colors duration-300 ${cfg.bannerClass || ''}`;

    const latest = state.allEntries.find(e => e.mode === state.currentTab);
    if (!latest) {
        dom.lastEntryBanner.textContent = t('bannerNoData');
        return;
    }

    if (state.currentTab === 'weight') {
        const [y, m, d] = String(latest.date || '').split('-').map(Number);
        if (!y || !m || !d) {
            dom.lastEntryBanner.textContent = t('bannerNoData');
            return;
        }
        const now = new Date();
        const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const lastMid = new Date(y, m - 1, d);
        const diffDays = Math.round((todayMid - lastMid) / 86400000);
        dom.lastEntryBanner.textContent = diffDays <= 0
            ? t('bannerWeighedToday')
            : t('bannerDaysSinceWeight', { d: diffDays });
        return;
    }

    const labelKeys = {
        milk: 'sinceMilk',
        solids: 'sinceSolids',
        poop: 'sincePoop',
        meds: 'sinceMeds'
    };
    const baseLabel = t(labelKeys[state.currentTab] || 'sinceDefault');
    const label = (state.currentTab === 'meds' && latest.category)
        ? `${baseLabel} (${stripLeadingEmoji(localizeMedName(latest.category))})`
        : baseLabel;

    let lastDate = null;
    if (latest.date && latest.time) {
        const [y, m, d] = latest.date.split('-').map(Number);
        const [hh, mm] = latest.time.split(':').map(Number);
        if (y && m && d && !Number.isNaN(hh) && !Number.isNaN(mm)) {
            lastDate = new Date(y, m - 1, d, hh, mm, 0);
        }
    }
    if (!lastDate && latest.createdAt) {
        const parsed = new Date(latest.createdAt);
        if (!Number.isNaN(parsed.getTime())) lastDate = parsed;
    }
    if (!lastDate) {
        dom.lastEntryBanner.textContent = t('bannerNoData');
        return;
    }

    const diffMins = Math.floor((Date.now() - lastDate.getTime()) / 60000);
    if (diffMins < 0) {
        dom.lastEntryBanner.textContent = t('bannerLastAt', { time: latest.time || shortDateLabel(latest.date) });
    } else if (diffMins < 1) {
        dom.lastEntryBanner.textContent = t('bannerJustNow');
    } else if (diffMins < 60) {
        dom.lastEntryBanner.textContent = t('bannerMinsAgo', { m: diffMins, label });
    } else if (diffMins < 1440) {
        const h = Math.floor(diffMins / 60);
        const m = diffMins % 60;
        dom.lastEntryBanner.textContent = m > 0
            ? t('bannerHoursMinsAgo', { h, m, label })
            : t('bannerHoursAgo', { h, label });
    } else {
        const d = Math.floor(diffMins / 1440);
        const h = Math.floor((diffMins % 1440) / 60);
        dom.lastEntryBanner.textContent = h > 0
            ? t('bannerDaysHoursAgo', { d, h, label })
            : t('bannerDaysAgo', { d, label });
    }
}

export function saveCachedEntries(list) {
    state.allEntries = sortEntriesNewest(list || []);
    try {
        localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(state.allEntries));
    } catch (e) {
        console.warn('Cache write failed:', e);
    }
    const latestKg = computeLatestWeightFromEntries(state.allEntries);
    if (latestKg !== null) setLatestWeightKg(latestKg);
    else updateHeaderSubtitle();
    updateLastEntryBanner();
    if (state.currentTab === 'weight') {
        if (!state.weightInputDirty) syncWeightDefault();
        else updateWeightInfo();
    }
}

export function highlightVolumeButton(val) {
    setActiveButtonGroup(
        dom.volButtons,
        btn => btn.dataset.vol === String(val),
        'vol-btn py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm border border-amber-500 active:scale-95 transition',
        'vol-btn py-2 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs sm:text-sm border border-slate-200 active:scale-95 transition'
    );
}

export function attachStepper(btn, onStep) {
    let delayTimer = null;
    let repeatTimer = null;
    const stop = () => {
        clearTimeout(delayTimer);
        clearInterval(repeatTimer);
        delayTimer = null;
        repeatTimer = null;
    };
    btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        stop();
        onStep();
        delayTimer = setTimeout(() => {
            repeatTimer = setInterval(onStep, 90);
        }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => btn.addEventListener(ev, stop));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    // detail === 0: kích hoạt bằng bàn phím (Enter/Space); chuột/cảm ứng đã xử lý ở pointerdown
    btn.addEventListener('click', (e) => {
        if (e.detail === 0) onStep();
    });
}

export function stepMilkVolume(delta, inputEl = dom.milkVolumeInput, highlightFn = highlightVolumeButton) {
    const cur = parseInt(inputEl.value, 10);
    const base = Number.isFinite(cur) ? cur : 0;
    const next = Math.min(1000, Math.max(5, base + delta));
    inputEl.value = String(next);
    if (highlightFn) highlightFn(next);
}

export function getWeightInputGrams(inputEl = dom.babyWeightInput) {
    const v = parseFloat(inputEl.value);
    return Number.isFinite(v) ? Math.round(v * 1000) : null;
}

export function getLatestWeightEntry() {
    return state.allEntries.find(e => e.mode === 'weight' && parseWeightKg(e) !== null) || null;
}

export function getWeightBaselineKg() {
    const latest = getLatestWeightEntry();
    return latest ? parseWeightKg(latest) : getLatestWeightKg();
}

export function updateWeightInfo() {
    if (!dom.weightInfo) return;
    const latest = getLatestWeightEntry();
    if (!latest) {
        dom.weightInfo.textContent = t('weightNoPrevious');
        return;
    }
    const baseKg = parseWeightKg(latest);
    let html = escapeHtml(t('weightLastMeasured', {
        kg: formatWeightNumber(baseKg),
        date: shortDateLabel(latest.date)
    }));
    const cur = getWeightInputGrams();
    if (cur !== null) {
        const diff = cur - Math.round(baseKg * 1000);
        if (diff !== 0) {
            const sign = diff > 0 ? '+' : '−';
            html += ` • <strong class="text-pink-600">${sign}${Math.abs(diff)} g</strong>`;
        }
    }
    dom.weightInfo.innerHTML = html;
}

export function syncWeightDefault() {
    dom.babyWeightInput.value = getWeightBaselineKg().toFixed(3);
    state.weightInputDirty = false;
    updateWeightInfo();
}

export function stepWeightInputGrams(inputEl, deltaG) {
    const cur = getWeightInputGrams(inputEl);
    const baseG = cur !== null ? cur : Math.round(getWeightBaselineKg() * 1000);
    const next = Math.min(30000, Math.max(1000, baseG + deltaG));
    inputEl.value = (next / 1000).toFixed(3);
}

export function stepWeightGrams(deltaG) {
    stepWeightInputGrams(dom.babyWeightInput, deltaG);
    state.weightInputDirty = true;
    updateWeightInfo();
}

export function highlightSolidAmtButton(val) {
    setActiveButtonGroup(
        dom.solidAmtButtons,
        btn => btn.dataset.solidAmt === String(val),
        'solid-amt-btn py-2 rounded-xl bg-emerald-500 text-white font-extrabold text-xs sm:text-sm border border-emerald-600 active:scale-95 transition',
        'solid-amt-btn py-2 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs sm:text-sm border border-slate-200 active:scale-95 transition'
    );
}

export function setMedUnit(unit) {
    state.selectedMedUnit = unit;
    dom.medUnitLabel.textContent = localizeUnit(state.selectedMedUnit);
    setActiveButtonGroup(
        dom.medUnitButtons,
        b => b.dataset.unit === state.selectedMedUnit,
        'med-unit-btn px-2 py-0.5 rounded-md bg-sky-600 text-white',
        'med-unit-btn px-2 py-0.5 rounded-md text-slate-600'
    );
}

export function highlightMedAmtButton(val) {
    setActiveButtonGroup(
        dom.medAmtButtons,
        btn => btn.dataset.medAmt === String(val),
        'med-amt-btn py-2 rounded-xl bg-sky-500 text-white font-extrabold text-xs sm:text-sm border border-sky-600 active:scale-95 transition',
        'med-amt-btn py-2 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs sm:text-sm border border-slate-200 active:scale-95 transition'
    );
}

export function highlightEditVolButton(val) {
    setActiveButtonGroup(
        dom.editVolButtons,
        btn => btn.dataset.editVol === String(val),
        'edit-vol-btn py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs border border-amber-500 active:scale-95 transition',
        'edit-vol-btn py-1.5 rounded-xl bg-slate-100 text-slate-700 font-extrabold text-xs border border-slate-200 active:scale-95 transition'
    );
}

export function resetFormAfterSubmit(mode) {
    state.lastSubmitAt = Date.now();
    state.hasManuallyEditedDateTime = false;
    dom.entryNotesInput.value = '';
    if (mode === 'meds') {
        dom.medAmountInput.value = '';
        highlightMedAmtButton('');
        dom.medCustomNameInput.value = '';
    }
    if (mode === 'weight') {
        state.weightInputDirty = false;
    }
}

export function closeLangMenu() {
    dom.langMenu.classList.add('hidden');
    dom.langMenuBtn.setAttribute('aria-expanded', 'false');
}
