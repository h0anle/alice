import {
    AUTO_SYNC_INTERVAL_MS,
    GAS_PIN_KEY,
    GAS_URL_KEY,
    GAS_URL_PREFIX,
    HISTORY_DAYS_KEY,
    LANG_KEY,
    MEDS_ENABLED_KEY,
    MED_OTHER_TYPE,
    SOLIDS_ENABLED_KEY
} from './config.js';
import { buildValidatedEntry } from './entries.js';
import { formatEntryTitleForDisplay, localizeUnit, setCurrentLang, t } from './i18n.js';
import { isSheetConnected, loadCachedEntries, state } from './store.js';
import { dom, initDom } from './dom.js';
import {
    attachStepper,
    closeLangMenu,
    highlightMedAmtButton,
    highlightSolidAmtButton,
    highlightVolumeButton,
    resetFormAfterSubmit,
    saveCachedEntries,
    setActiveButtonGroup,
    setDateTimeWithOffset,
    setDefaultDateTimeForTab,
    setLatestWeightKg,
    setMedUnit,
    showToast,
    stepMilkVolume,
    stepWeightGrams,
    updateHeaderSubtitle,
    updateLastEntryBanner,
    updateWeightInfo
} from './ui.js';
import { renderHistory } from './history.js';
import { initChartListeners, renderDashboard } from './charts.js';
import {
    applyLanguage,
    beginOptimisticMutation,
    fetchEntries,
    postGasAction,
    switchTab,
    syncModeUI
} from './sync.js';
import {
    closeDeleteModal,
    closeEditModal,
    closeSettingsModal,
    initModalListeners,
    openDeleteModal,
    openEditModal
} from './modals.js';

export function applyHashConfigIfPresent() {
    const rawHash = window.location.hash || '';
    if (!rawHash.includes('gas=')) return;
    try {
        const params = new URLSearchParams(rawHash.slice(1));
        const gas = (params.get('gas') || '').trim();
        const pin = (params.get('pin') || '').trim();
        const solids = params.get('solids');
        const meds = params.get('meds');
        if (gas && gas.startsWith(GAS_URL_PREFIX)) {
            localStorage.setItem(GAS_URL_KEY, gas);
            localStorage.setItem(GAS_PIN_KEY, pin);
            if (solids === '1' || solids === '0') {
                localStorage.setItem(SOLIDS_ENABLED_KEY, solids === '1' ? 'true' : 'false');
            }
            if (meds === '1' || meds === '0') {
                localStorage.setItem(MEDS_ENABLED_KEY, meds === '1' ? 'true' : 'false');
            }
            history.replaceState(null, '', window.location.pathname + window.location.search);
            showToast(t('hashConfigInstalled'), 'success');
        }
    } catch (e) {
        console.error('Lỗi đọc cấu hình từ link:', e);
    }
}

export function triggerResumeSync() {
    const now = Date.now();
    if (now - state.lastResumeSyncAt < 1500) return;
    state.lastResumeSyncAt = now;
    updateHeaderSubtitle();
    updateLastEntryBanner();
    if (!state.hasManuallyEditedDateTime && Date.now() - state.lastSubmitAt > 60000) {
        setDefaultDateTimeForTab(state.currentTab);
    }
    if (isSheetConnected() && !state.isSubmitting) {
        fetchEntries(false, { silent: true });
    }
}

function initFormListeners() {
    dom.tabButtons.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    dom.nowBtn.addEventListener('click', () => {
        state.hasManuallyEditedDateTime = true;
        setDateTimeWithOffset(0);
    });

    [dom.entryDateInput, dom.entryTimeInput].forEach(el => {
        el.addEventListener('input', () => { state.hasManuallyEditedDateTime = true; });
        el.addEventListener('change', () => { state.hasManuallyEditedDateTime = true; });
    });

    dom.volButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.vol;
            dom.milkVolumeInput.value = val;
            highlightVolumeButton(val);
        });
    });
    dom.milkVolumeInput.addEventListener('input', () => highlightVolumeButton(dom.milkVolumeInput.value));

    attachStepper(dom.milkMinusBtn, () => stepMilkVolume(-5));
    attachStepper(dom.milkPlusBtn, () => stepMilkVolume(5));

    attachStepper(dom.weightMinusBtn, () => stepWeightGrams(-10));
    attachStepper(dom.weightPlusBtn, () => stepWeightGrams(10));
    dom.weightAddButtons.forEach(btn => {
        btn.addEventListener('click', () => stepWeightGrams(parseInt(btn.dataset.weightAdd, 10) || 0));
    });
    dom.babyWeightInput.addEventListener('input', () => {
        state.weightInputDirty = true;
        updateWeightInfo();
    });

    dom.solidTypeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.selectedSolidType = btn.dataset.solidType;
            setActiveButtonGroup(
                dom.solidTypeButtons,
                b => b === btn,
                'solid-type-btn py-2 px-2.5 rounded-xl bg-emerald-500/15 border-2 border-emerald-600 text-emerald-950 font-bold text-xs sm:text-sm active:scale-95 transition',
                'solid-type-btn py-2 px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm active:scale-95 transition'
            );
        });
    });

    dom.solidUnitButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.selectedSolidUnit = btn.dataset.unit;
            dom.solidsUnitLabel.textContent = localizeUnit(state.selectedSolidUnit);
            setActiveButtonGroup(
                dom.solidUnitButtons,
                b => b.dataset.unit === state.selectedSolidUnit,
                'solid-unit-btn px-2 py-0.5 rounded-md bg-emerald-600 text-white',
                'solid-unit-btn px-2 py-0.5 rounded-md text-slate-600'
            );
        });
    });

    dom.solidAmtButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.solidAmt;
            dom.solidsAmountInput.value = val;
            highlightSolidAmtButton(val);
        });
    });
    dom.solidsAmountInput.addEventListener('input', () => highlightSolidAmtButton(dom.solidsAmountInput.value));

    dom.poopButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.selectedPoopStatus = btn.dataset.poop;
            setActiveButtonGroup(
                dom.poopButtons,
                b => b === btn,
                'poop-btn py-2.5 px-1 rounded-xl bg-amber-900/10 border-2 border-amber-800 text-amber-950 font-bold text-[12px] sm:text-sm leading-tight active:scale-95 transition',
                'poop-btn py-2.5 px-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[12px] sm:text-sm leading-tight active:scale-95 transition'
            );
        });
    });

    dom.medTypeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.selectedMedType = btn.dataset.medType;
            setActiveButtonGroup(
                dom.medTypeButtons,
                b => b === btn,
                'med-type-btn py-2 px-2.5 rounded-xl bg-sky-500/15 border-2 border-sky-600 text-sky-950 font-bold text-xs sm:text-sm active:scale-95 transition',
                'med-type-btn py-2 px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm active:scale-95 transition'
            );
            const isOther = state.selectedMedType === MED_OTHER_TYPE;
            dom.medCustomNameWrap.classList.toggle('hidden', !isOther);
            if (isOther) {
                dom.medCustomNameInput.focus();
            }
            if (btn.dataset.medUnit) {
                setMedUnit(btn.dataset.medUnit);
            }
        });
    });

    dom.medUnitButtons.forEach(btn => {
        btn.addEventListener('click', () => setMedUnit(btn.dataset.unit));
    });

    dom.medAmtButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.medAmt;
            dom.medAmountInput.value = val;
            highlightMedAmtButton(val);
        });
    });
    dom.medAmountInput.addEventListener('input', () => highlightMedAmtButton(dom.medAmountInput.value));

    dom.submitBtn.addEventListener('click', async () => {
        const validation = buildValidatedEntry(state.currentTab, {
            date: dom.entryDateInput.value,
            time: dom.entryTimeInput.value,
            notes: dom.entryNotesInput.value,
            milkVolume: dom.milkVolumeInput.value,
            solidsAmount: dom.solidsAmountInput.value,
            solidsUnit: state.selectedSolidUnit,
            solidsType: state.selectedSolidType,
            weightKg: dom.babyWeightInput.value,
            poopStatus: state.selectedPoopStatus,
            medType: state.selectedMedType,
            medCustomName: dom.medCustomNameInput.value,
            medAmount: dom.medAmountInput.value,
            medUnit: state.selectedMedUnit
        }, { errorPrefix: 'submit' });

        if (!validation.ok) {
            const submitFocusMap = {
                milk: dom.milkVolumeInput,
                solids: dom.solidsAmountInput,
                weight: dom.babyWeightInput,
                medName: dom.medCustomNameInput,
                medAmount: dom.medAmountInput
            };
            showToast(t(validation.errorKey));
            if (validation.focusField && submitFocusMap[validation.focusField]) {
                submitFocusMap[validation.focusField].focus();
            }
            return;
        }

        if (state.isSubmitting) return;
        const entry = validation.entry;

        if (!isSheetConnected()) {
            saveCachedEntries([entry, ...state.allEntries]);
            resetFormAfterSubmit(entry.mode);
            renderHistory();
            showToast(t('submitSavedLocal', { title: formatEntryTitleForDisplay(entry) }), 'success');
            return;
        }

        const prevEntries = beginOptimisticMutation();

        state.isSubmitting = true;
        dom.submitBtnText.textContent = t('savingSync');
        dom.submitBtn.classList.add('opacity-80', 'pointer-events-none');
        saveCachedEntries([entry, ...prevEntries]);
        renderHistory();

        try {
            const res = await postGasAction({ action: 'add', ...entry }, {
                fallbackErrorKey: 'submitErrSheet'
            });

            state.syncVersion++;
            resetFormAfterSubmit(entry.mode);

            if (Array.isArray(res.items)) {
                saveCachedEntries(res.items);
            } else {
                saveCachedEntries([entry, ...prevEntries]);
            }
            if (res.latestWeightKg) setLatestWeightKg(res.latestWeightKg);
            renderHistory();
            showToast(t('submitSavedSync', { title: formatEntryTitleForDisplay(entry) }), 'success');
        } catch (err) {
            saveCachedEntries(prevEntries);
            renderHistory();
            if (err && err.name === 'AbortError') {
                showToast(t('submitErrTimeout'));
            } else {
                showToast(t('submitErrGeneric', { err: err.message || err }));
            }
        } finally {
            state.isSubmitting = false;
            dom.submitBtn.classList.remove('opacity-80', 'pointer-events-none');
            syncModeUI();
        }
    });

    dom.historyDaysSelect.addEventListener('change', () => {
        localStorage.setItem(HISTORY_DAYS_KEY, dom.historyDaysSelect.value);
        renderHistory();
    });

    dom.historyList.addEventListener('click', (e) => {
        const editBtn = e.target.closest('.edit-entry-btn');
        if (editBtn) {
            openEditModal(editBtn.dataset.editId);
            return;
        }
        const delBtn = e.target.closest('.delete-entry-btn');
        if (delBtn) {
            openDeleteModal(delBtn.dataset.deleteId);
        }
    });

    dom.globalRefreshBtn.addEventListener('click', () => {
        updateHeaderSubtitle();
        updateLastEntryBanner();
        fetchEntries(true, { force: true, silent: false });
    });

    dom.langMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = dom.langMenu.classList.contains('hidden');
        dom.langMenu.classList.toggle('hidden', !willOpen);
        dom.langMenuBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    dom.langOptionButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            applyLanguage(btn.dataset.lang, true);
            closeLangMenu();
        });
    });

    document.addEventListener('click', (e) => {
        if (!dom.langMenuWrap.contains(e.target)) {
            closeLangMenu();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        closeLangMenu();
        if (!dom.editModal.classList.contains('hidden') && !dom.confirmEditBtn.disabled) {
            closeEditModal();
        }
        if (!dom.deleteModal.classList.contains('hidden') && !dom.confirmDeleteBtn.disabled) {
            closeDeleteModal();
        }
        if (!dom.settingsModal.classList.contains('hidden')) {
            closeSettingsModal();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            triggerResumeSync();
        }
    });

    window.addEventListener('focus', triggerResumeSync);
    window.addEventListener('pageshow', (e) => {
        if (e.persisted) triggerResumeSync();
    });
    window.addEventListener('online', triggerResumeSync);
    window.addEventListener('resize', () => {
        if (state.currentTab === 'dashboard') renderDashboard();
    });
}

export function initApp() {
    initDom();
    initFormListeners();
    initChartListeners();
    initModalListeners();

    const savedLang = localStorage.getItem(LANG_KEY);
    const activeLang = setCurrentLang(savedLang || 'vi');
    applyHashConfigIfPresent();
    state.allEntries = loadCachedEntries();

    const savedDays = localStorage.getItem(HISTORY_DAYS_KEY);
    if (savedDays && ['2', '7', '14', '30'].includes(savedDays)) {
        dom.historyDaysSelect.value = savedDays;
    }

    dom.milkVolumeInput.value = '120';
    highlightVolumeButton('120');
    dom.solidsAmountInput.value = '50';
    highlightSolidAmtButton('50');

    switchTab('milk');
    applyLanguage(activeLang, false);
    setInterval(updateLastEntryBanner, 60000);
    setInterval(() => {
        if (document.visibilityState === 'visible' && isSheetConnected() && !state.isSubmitting && !state.isRefreshing) {
            fetchEntries(false, { silent: true });
        }
    }, AUTO_SYNC_INTERVAL_MS);

    if (isSheetConnected()) {
        fetchEntries(false, { silent: false });
    }
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
