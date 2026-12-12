import {
    FETCH_TIMEOUT_MS,
    LANG_KEY,
    SHEET_URL_KEY,
    TAB_CONFIG,
    WRITE_TIMEOUT_MS
} from './config.js';
import { I18N } from './i18n-data.js';
import { entriesSignature } from './entries.js';
import { getCurrentLang, localizeUnit, setCurrentLang, t } from './i18n.js';
import {
    getGasPin,
    getGasUrl,
    getSheetUrl,
    isMedsEnabled,
    isSheetConnected,
    isSolidsEnabled,
    state
} from './store.js';
import { dom } from './dom.js';
import {
    saveCachedEntries,
    setDateTimeWithOffset,
    setDefaultDateTimeForTab,
    setLatestWeightKg,
    showToast,
    syncWeightDefault,
    updateHeaderSubtitle,
    updateLastEntryBanner,
    updateWeightInfo
} from './ui.js';
import { renderHistory } from './history.js';
import { renderDashboard } from './charts.js';

export function switchTab(tabKey) {
    state.currentTab = tabKey;
    const cfg = TAB_CONFIG[tabKey] || TAB_CONFIG.milk;
    const isDash = tabKey === 'dashboard';

    dom.metaThemeColor.setAttribute('content', cfg.metaColor);
    dom.appBody.className = `${cfg.bodyBg} text-slate-800 font-sans min-h-screen flex flex-col justify-between transition-colors duration-300`;

    dom.headerIcon.textContent = cfg.icon;
    dom.headerIcon.className = `w-10 h-10 shrink-0 rounded-xl ${cfg.headerBg} flex items-center justify-center text-xl shadow-sm border transition-colors duration-300`;
    dom.mainCard.className = `lg:col-span-5 lg:sticky lg:top-4 bg-white rounded-2xl p-4 sm:p-5 shadow-sm border-2 ${cfg.cardBorder} space-y-3.5 transition-colors duration-300`;
    dom.nowBtn.className = `text-[11px] font-extrabold ${cfg.nowBtnColor} whitespace-nowrap shrink-0 active:scale-95 transition`;

    dom.tabButtons.forEach(btn => {
        const isTarget = btn.dataset.tab === tabKey;
        const isHiddenTab = (btn.id === 'tabSolids' && !isSolidsEnabled()) || (btn.id === 'tabMeds' && !isMedsEnabled());
        const hiddenCls = isHiddenTab ? 'hidden ' : '';
        btn.className = `tab-btn ${hiddenCls}min-w-0 py-2 sm:py-2.5 px-0.5 sm:px-1 rounded-xl text-[10.5px] sm:text-xs leading-tight flex flex-col items-center justify-center gap-0.5 transition active:scale-95 `;
        btn.className += isTarget ? cfg.activeTabClass : 'font-bold text-slate-600 hover:bg-slate-100';
    });

    dom.loggingLayout.classList.toggle('hidden', isDash);
    dom.panelDashboard.classList.toggle('hidden', !isDash);
    dom.localModeBanner.classList.toggle('hidden', isSheetConnected() || isDash);

    if (!isDash) {
        dom.panelMilk.classList.toggle('hidden', tabKey !== 'milk');
        dom.panelSolids.classList.toggle('hidden', tabKey !== 'solids');
        dom.panelWeight.classList.toggle('hidden', tabKey !== 'weight');
        dom.panelPoop.classList.toggle('hidden', tabKey !== 'poop');
        dom.panelMeds.classList.toggle('hidden', tabKey !== 'meds');

        dom.timeFieldWrapper.classList.remove('hidden');
        dom.dateTimeGrid.classList.remove('grid-cols-1');
        dom.dateTimeGrid.classList.add('grid-cols-[1.25fr_1fr]');
        const timeLblKey = tabKey === 'weight' ? 'timeRecordedLabel' : 'timeLabel';
        dom.entryTimeLabel.dataset.i18n = timeLblKey;
        dom.entryTimeLabel.textContent = t(timeLblKey);

        dom.submitBtn.className = `w-full py-3.5 px-4 rounded-2xl ${cfg.btnClass} font-extrabold text-base shadow-md flex items-center justify-center gap-2 active:scale-[0.98] transition-all duration-300 cursor-pointer select-none`;
        dom.entryNotesInput.placeholder = t(cfg.notePlaceholderKey || 'milkNotePlaceholder');

        if (tabKey === 'weight') {
            state.hasManuallyEditedDateTime = false;
            setDefaultDateTimeForTab('weight');
            syncWeightDefault();
        } else if (!state.hasManuallyEditedDateTime) {
            setDefaultDateTimeForTab(tabKey);
        }
        updateLastEntryBanner();
    } else {
        requestAnimationFrame(() => renderDashboard());
    }
}

export function syncModeUI() {
    const connected = isSheetConnected();
    const solidsOn = isSolidsEnabled();
    const medsOn = isMedsEnabled();

    dom.autoSyncDot.classList.toggle('hidden', !connected);
    dom.localModeBanner.classList.toggle('hidden', connected || state.currentTab === 'dashboard');
    dom.copyShareLinkBtn.classList.toggle('hidden', !connected);
    dom.clearSettingsBtn.classList.toggle('hidden', !connected);

    const sheetUrl = getSheetUrl();
    if (connected && sheetUrl) {
        dom.openSheetLink.href = sheetUrl;
        dom.openSheetLink.classList.remove('hidden');
    } else {
        dom.openSheetLink.classList.add('hidden');
    }

    dom.tabSolids.classList.toggle('hidden', !solidsOn);
    dom.tabMeds.classList.toggle('hidden', !medsOn);
    const visibleTabsCount = 4 + (solidsOn ? 1 : 0) + (medsOn ? 1 : 0);
    dom.mainNav.classList.toggle('grid-cols-4', visibleTabsCount === 4);
    dom.mainNav.classList.toggle('grid-cols-5', visibleTabsCount === 5);
    dom.mainNav.classList.toggle('grid-cols-6', visibleTabsCount === 6);
    if (!solidsOn && state.currentTab === 'solids') {
        switchTab('milk');
    } else if (!medsOn && state.currentTab === 'meds') {
        switchTab('milk');
    }

    updateHeaderSubtitle();
    if (!state.isSubmitting) {
        dom.submitBtnText.textContent = connected ? t('saveNow') : t('saveLocal');
    }
}

export function applyLanguage(lang, persist = true) {
    const activeLang = setCurrentLang(I18N[lang] ? lang : 'vi');
    if (persist) {
        localStorage.setItem(LANG_KEY, activeLang);
    }
    document.documentElement.lang = activeLang;
    document.title = t('pageTitle');
    dom.langBtnLabel.textContent = t('langBtnLabel');

    dom.langOptionButtons.forEach(btn => {
        const active = btn.dataset.lang === activeLang;
        btn.classList.toggle('bg-amber-50', active);
        btn.classList.toggle('text-amber-900', active);
        const chk = btn.querySelector('.lang-check');
        if (chk) chk.classList.toggle('hidden', !active);
    });

    document.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-html]').forEach(el => {
        el.innerHTML = t(el.dataset.i18nHtml);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        el.placeholder = t(el.dataset.i18nPlaceholder);
    });

    dom.solidsUnitLabel.textContent = localizeUnit(state.selectedSolidUnit);
    dom.medUnitLabel.textContent = localizeUnit(state.selectedMedUnit);
    const activeCfg = TAB_CONFIG[state.currentTab] || TAB_CONFIG.milk;
    if (activeCfg.notePlaceholderKey) {
        dom.entryNotesInput.placeholder = t(activeCfg.notePlaceholderKey);
    }
    dom.globalRefreshBtn.setAttribute('aria-label', t('refreshBtnLabel'));
    dom.globalRefreshBtn.title = t('refreshBtnLabel');

    if (!dom.confirmEditBtn.disabled) dom.confirmEditBtn.textContent = t('saveChangesBtn');
    if (!dom.confirmDeleteBtn.disabled) dom.confirmDeleteBtn.textContent = t('deleteBtn');
    if (!dom.saveSettingsBtn.disabled) dom.saveSettingsBtn.textContent = t('saveSettingsBtn');

    updateHeaderSubtitle();
    updateLastEntryBanner();
    updateWeightInfo();
    syncModeUI();
    renderHistory();
    if (state.currentTab === 'dashboard') {
        state.dashHoverIdx = -1;
        renderDashboard();
    }
    return getCurrentLang();
}

export function beginOptimisticMutation() {
    const prevEntries = state.allEntries.slice();
    state.syncVersion++;
    if (state.activeFetchController) {
        state.activeFetchController.abort();
    }
    return prevEntries;
}

export async function postGasAction(payload, { signal, timeoutMs = WRITE_TIMEOUT_MS, fallbackErrorKey = 'submitErrSheet' } = {}) {
    const ownController = signal ? null : new AbortController();
    const activeSignal = signal || ownController.signal;
    const timeoutId = ownController ? setTimeout(() => ownController.abort(), timeoutMs) : null;
    try {
        const resp = await fetch(getGasUrl(), {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            signal: activeSignal,
            body: JSON.stringify({
                pin: getGasPin(),
                ...payload
            })
        });
        const res = await resp.json();
        if (!res || !res.ok) {
            throw new Error((res && res.error) || t(fallbackErrorKey));
        }
        return res;
    } finally {
        if (timeoutId !== null) clearTimeout(timeoutId);
    }
}

export async function fetchEntries(showFeedback = false, options = {}) {
    const { force = false, silent = false } = options;
    const url = getGasUrl();
    if (!url) {
        renderHistory();
        if (state.currentTab === 'dashboard') renderDashboard();
        return;
    }
    if (state.isSubmitting && !force) return;
    if (state.isRefreshing) {
        if (!force) return;
        if (state.activeFetchController) {
            state.activeFetchController.abort();
        }
    }

    const controller = new AbortController();
    state.activeFetchController = controller;
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const reqVersion = state.syncVersion;
    const prevSig = entriesSignature(state.allEntries);

    state.isRefreshing = true;
    if (!silent) {
        dom.globalRefreshIcon.classList.add('animate-spin');
        dom.globalRefreshBtn.classList.add('opacity-75');
    }

    try {
        const q = new URLSearchParams({
            action: 'list',
            days: 'all',
            pin: getGasPin(),
            _t: String(Date.now())
        });
        const resp = await fetch(`${url}?${q.toString()}`, {
            cache: 'no-store',
            signal: controller.signal
        });
        const data = await resp.json();
        if (!data || !data.ok) {
            throw new Error((data && data.error) || t('fetchErrLoad'));
        }
        if (data.supportsUpdate) state.serverSupportsUpdate = true;
        if (reqVersion !== state.syncVersion) {
            return;
        }
        if (data.sheetUrl) {
            localStorage.setItem(SHEET_URL_KEY, data.sheetUrl);
        }
        const nextItems = data.items || [];
        const changed = entriesSignature(nextItems) !== prevSig;
        if (data.latestWeightKg) {
            setLatestWeightKg(data.latestWeightKg);
        }
        if (changed || !silent) {
            saveCachedEntries(nextItems);
            syncModeUI();
            renderHistory();
            if (state.currentTab === 'dashboard') renderDashboard();
        } else {
            updateLastEntryBanner();
        }
        if (showFeedback) {
            showToast(t('syncLoadedToast', { count: nextItems.length }), 'success');
        }
    } catch (err) {
        if (showFeedback && state.activeFetchController === controller) {
            if (err && err.name === 'AbortError') {
                showToast(t('fetchErrTimeout'));
            } else {
                showToast(t('fetchErrGeneric', { err: err.message || err }));
            }
        }
    } finally {
        clearTimeout(timeoutId);
        if (state.activeFetchController === controller) {
            state.activeFetchController = null;
            state.isRefreshing = false;
            dom.globalRefreshIcon.classList.remove('animate-spin');
            dom.globalRefreshBtn.classList.remove('opacity-75');
        }
    }
}
