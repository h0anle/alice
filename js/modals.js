import {
    GAS_PIN_KEY,
    GAS_URL_KEY,
    GAS_URL_PREFIX,
    MEDS_ENABLED_KEY,
    MED_OTHER_TYPE,
    POOP_DEFAULT_STATUS,
    PRESET_MED_TYPES,
    SHEET_URL_KEY,
    SOLIDS_ENABLED_KEY,
    SOLID_DEFAULT_TYPE,
    TAB_CONFIG,
    WRITE_TIMEOUT_MS
} from './config.js';
import {
    buildValidatedEntry,
    generateEntryId,
    getEffectiveEntryTime,
    inferPoopStatus,
    padZero,
    parseMilkMl,
    parseWeightKg,
    shortDateLabel,
    sortEntriesNewest,
    todayStr
} from './entries.js';
import { formatEntryTitleForDisplay, t } from './i18n.js';
import {
    getGasPin,
    getGasUrl,
    isMedsEnabled,
    isSheetConnected,
    isSolidsEnabled,
    state
} from './store.js';
import { dom } from './dom.js';
import {
    attachStepper,
    highlightEditVolButton,
    saveCachedEntries,
    setLatestWeightKg,
    showToast,
    stepMilkVolume,
    stepWeightInputGrams
} from './ui.js';
import { renderHistory } from './history.js';
import { renderDashboard } from './charts.js';
import { beginOptimisticMutation, fetchEntries, postGasAction, syncModeUI } from './sync.js';

export function openDeleteModal(id) {
    const target = state.allEntries.find(e => e.id === id);
    if (!target) return;
    state.pendingDeleteId = id;
    const effTime = getEffectiveEntryTime(target);
    const timeTxt = effTime ? `${effTime} • ` : '';
    dom.deleteConfirmText.textContent = t('deleteConfirmMsg', {
        title: formatEntryTitleForDisplay(target),
        meta: `${timeTxt}${shortDateLabel(target.date)}`
    });
    dom.deleteModal.classList.remove('hidden');
    dom.deleteModal.classList.add('flex');
}

export function closeDeleteModal() {
    state.pendingDeleteId = null;
    dom.deleteModal.classList.add('hidden');
    dom.deleteModal.classList.remove('flex');
}

export function openEditModal(id) {
    const target = state.allEntries.find(e => e.id === id);
    if (!target) return;
    state.pendingEditItem = { ...target };
    const mode = target.mode || 'milk';
    const cfg = TAB_CONFIG[mode] || TAB_CONFIG.milk;

    dom.editModalTitle.textContent = t('editModalHeading', {
        icon: cfg.icon,
        label: t(cfg.badgeKey || 'tabMilk')
    });
    const nowD = new Date();
    const fallbackHHmm = `${padZero(nowD.getHours())}:${padZero(nowD.getMinutes())}`;
    dom.editDate.value = target.date || todayStr();
    dom.editTime.value = getEffectiveEntryTime(target) || fallbackHHmm;
    dom.editNotes.value = target.notes || '';

    dom.editTimeWrap.classList.remove('hidden');
    dom.editMilkField.classList.toggle('hidden', mode !== 'milk');
    dom.editSolidsField.classList.toggle('hidden', mode !== 'solids');
    dom.editWeightField.classList.toggle('hidden', mode !== 'weight');
    dom.editPoopField.classList.toggle('hidden', mode !== 'poop');
    dom.editMedsField.classList.toggle('hidden', mode !== 'meds');

    if (mode === 'milk') {
        const ml = parseMilkMl(target) || 120;
        dom.editMilkVolume.value = String(ml);
        highlightEditVolButton(ml);
    } else if (mode === 'solids') {
        const solidType = target.category || SOLID_DEFAULT_TYPE;
        const hasOpt = Array.from(dom.editSolidsType.options).some(o => o.value === solidType);
        dom.editSolidsType.value = hasOpt ? solidType : SOLID_DEFAULT_TYPE;
        dom.editSolidsAmount.value = target.amount !== '' && target.amount !== undefined ? String(target.amount) : '';
        const u = target.unit || 'g';
        const hasUnit = Array.from(dom.editSolidsUnit.options).some(o => o.value === u);
        dom.editSolidsUnit.value = hasUnit ? u : 'g';
    } else if (mode === 'weight') {
        const kg = parseWeightKg(target);
        dom.editBabyWeight.value = kg !== null ? String(kg) : '';
    } else if (mode === 'poop') {
        const st = inferPoopStatus(target);
        const hasSt = Array.from(dom.editPoopStatus.options).some(o => o.value === st);
        dom.editPoopStatus.value = hasSt ? st : POOP_DEFAULT_STATUS;
    } else if (mode === 'meds') {
        const medCat = target.category || 'Doliprane';
        const isPreset = PRESET_MED_TYPES.includes(medCat);
        dom.editMedType.value = isPreset ? medCat : MED_OTHER_TYPE;
        dom.editMedCustomNameWrap.classList.toggle('hidden', isPreset);
        dom.editMedCustomName.value = isPreset ? '' : medCat;
        dom.editMedAmount.value = target.amount !== '' && target.amount !== undefined ? String(target.amount) : '';
        const u = target.unit || 'ml';
        const hasUnit = Array.from(dom.editMedUnit.options).some(o => o.value === u);
        dom.editMedUnit.value = hasUnit ? u : 'ml';
    }

    dom.editModal.classList.remove('hidden');
    dom.editModal.classList.add('flex');
}

export function closeEditModal() {
    state.pendingEditItem = null;
    dom.editModal.classList.add('hidden');
    dom.editModal.classList.remove('flex');
}

export function showSettingsStatus(msg, isOk) {
    dom.settingsStatus.textContent = msg;
    dom.settingsStatus.className = isOk
        ? 'text-xs font-semibold rounded-xl px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200'
        : 'text-xs font-semibold rounded-xl px-3 py-2 bg-rose-50 text-rose-800 border border-rose-200';
    dom.settingsStatus.classList.remove('hidden');
}

export function openSettingsModal() {
    dom.gasUrlInput.value = getGasUrl();
    dom.familyPinInput.value = getGasPin();
    dom.solidsToggle.checked = isSolidsEnabled();
    dom.medsToggle.checked = isMedsEnabled();
    dom.settingsStatus.classList.add('hidden');
    syncModeUI();
    dom.settingsModal.classList.remove('hidden');
    dom.settingsModal.classList.add('flex');
}

export function closeSettingsModal() {
    dom.settingsModal.classList.add('hidden');
    dom.settingsModal.classList.remove('flex');
    dom.gasUrlInput.value = '';
    dom.familyPinInput.value = '';
}

export function initModalListeners() {
    dom.editVolButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const v = btn.dataset.editVol;
            dom.editMilkVolume.value = v;
            highlightEditVolButton(v);
        });
    });

    dom.editMilkVolume.addEventListener('input', () => highlightEditVolButton(dom.editMilkVolume.value));
    attachStepper(dom.editMilkMinusBtn, () => stepMilkVolume(-5, dom.editMilkVolume, highlightEditVolButton));
    attachStepper(dom.editMilkPlusBtn, () => stepMilkVolume(5, dom.editMilkVolume, highlightEditVolButton));
    attachStepper(dom.editWeightMinusBtn, () => stepWeightInputGrams(dom.editBabyWeight, -10));
    attachStepper(dom.editWeightPlusBtn, () => stepWeightInputGrams(dom.editBabyWeight, 10));
    dom.editMedType.addEventListener('change', () => {
        const isOther = dom.editMedType.value === MED_OTHER_TYPE;
        dom.editMedCustomNameWrap.classList.toggle('hidden', !isOther);
        if (isOther) dom.editMedCustomName.focus();
    });
    dom.closeEditBtn.addEventListener('click', closeEditModal);
    dom.cancelEditBtn.addEventListener('click', closeEditModal);
    dom.editModal.addEventListener('click', (e) => {
        if (e.target === dom.editModal) closeEditModal();
    });

    dom.confirmEditBtn.addEventListener('click', async () => {
        if (!state.pendingEditItem) return;
        const origItem = state.pendingEditItem;
        const mode = origItem.mode || 'milk';
        const validation = buildValidatedEntry(mode, {
            date: dom.editDate.value,
            time: dom.editTime.value,
            notes: dom.editNotes.value,
            milkVolume: dom.editMilkVolume.value,
            solidsAmount: dom.editSolidsAmount.value,
            solidsUnit: dom.editSolidsUnit.value,
            solidsType: dom.editSolidsType.value,
            weightKg: dom.editBabyWeight.value,
            poopStatus: dom.editPoopStatus.value,
            medType: dom.editMedType.value,
            medCustomName: dom.editMedCustomName.value,
            medAmount: dom.editMedAmount.value,
            medUnit: dom.editMedUnit.value
        }, { errorPrefix: 'edit', existingItem: origItem });

        if (!validation.ok) {
            const editFocusMap = {
                milk: dom.editMilkVolume,
                solids: dom.editSolidsAmount,
                weight: dom.editBabyWeight,
                medName: dom.editMedCustomName,
                medAmount: dom.editMedAmount
            };
            showToast(t(validation.errorKey));
            if (validation.focusField && editFocusMap[validation.focusField]) {
                editFocusMap[validation.focusField].focus();
            }
            return;
        }
        const updatedEntry = validation.entry;

        if (!isSheetConnected()) {
            const nextList = sortEntriesNewest(state.allEntries.map(e => (e.id === origItem.id ? updatedEntry : e)));
            saveCachedEntries(nextList);
            syncModeUI();
            closeEditModal();
            renderHistory();
            if (state.currentTab === 'dashboard') renderDashboard();
            showToast(t('updatedLocalToast'), 'success');
            return;
        }

        const prevEntries = beginOptimisticMutation();
        const optimisticList = sortEntriesNewest(prevEntries.map(e => (e.id === origItem.id ? updatedEntry : e)));
        saveCachedEntries(optimisticList);
        renderHistory();

        dom.confirmEditBtn.disabled = true;
        dom.confirmEditBtn.textContent = t('savingBtn');
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), WRITE_TIMEOUT_MS);

        try {
            let res;
            if (state.serverSupportsUpdate) {
                res = await postGasAction({ action: 'update', ...updatedEntry }, {
                    signal: controller.signal,
                    fallbackErrorKey: 'editErrUpdate'
                });
            } else {
                const replacement = {
                    ...updatedEntry,
                    id: generateEntryId()
                };
                await postGasAction({ action: 'add', ...replacement }, {
                    signal: controller.signal,
                    fallbackErrorKey: 'editErrAddFallback'
                });
                res = await postGasAction({ action: 'delete', id: origItem.id }, {
                    signal: controller.signal,
                    fallbackErrorKey: 'editErrDelFallback'
                });
            }

            state.syncVersion++;
            const finalItems = Array.isArray(res.items) ? res.items : optimisticList;
            saveCachedEntries(finalItems);
            if (res.latestWeightKg) {
                setLatestWeightKg(res.latestWeightKg);
            }
            syncModeUI();
            closeEditModal();
            renderHistory();
            if (state.currentTab === 'dashboard') renderDashboard();
            showToast(t('updatedSyncToast'), 'success');
        } catch (err) {
            saveCachedEntries(prevEntries);
            renderHistory();
            if (err && err.name === 'AbortError') {
                showToast(t('editErrTimeout'));
            } else {
                showToast(t('editErrGeneric', { err: err.message || err }));
            }
        } finally {
            clearTimeout(timeoutId);
            dom.confirmEditBtn.disabled = false;
            dom.confirmEditBtn.textContent = t('saveChangesBtn');
        }
    });

    dom.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    dom.deleteModal.addEventListener('click', (e) => {
        if (e.target === dom.deleteModal) closeDeleteModal();
    });

    dom.confirmDeleteBtn.addEventListener('click', async () => {
        if (!state.pendingDeleteId) return;
        const idToDelete = state.pendingDeleteId;

        if (!isSheetConnected()) {
            saveCachedEntries(state.allEntries.filter(e => e.id !== idToDelete));
            closeDeleteModal();
            renderHistory();
            if (state.currentTab === 'dashboard') renderDashboard();
            showToast(t('deletedLocalToast'), 'success');
            return;
        }

        dom.confirmDeleteBtn.disabled = true;
        dom.confirmDeleteBtn.textContent = t('deletingBtn');
        beginOptimisticMutation();
        try {
            const res = await postGasAction({ action: 'delete', id: idToDelete }, {
                fallbackErrorKey: 'deleteErrSheet'
            });
            state.syncVersion++;
            if (Array.isArray(res.items)) {
                saveCachedEntries(res.items);
            } else {
                saveCachedEntries(state.allEntries.filter(e => e.id !== idToDelete));
            }
            if (res.latestWeightKg) setLatestWeightKg(res.latestWeightKg);
            closeDeleteModal();
            renderHistory();
            if (state.currentTab === 'dashboard') renderDashboard();
            showToast(t('deletedSyncToast'), 'success');
        } catch (err) {
            if (err && err.name === 'AbortError') {
                showToast(t('deleteErrTimeout'));
            } else {
                showToast(t('deleteErrGeneric', { err: err.message || err }));
            }
        } finally {
            dom.confirmDeleteBtn.disabled = false;
            dom.confirmDeleteBtn.textContent = t('deleteBtn');
        }
    });

    dom.settingsBtn.addEventListener('click', openSettingsModal);
    dom.bannerOpenSettingsBtn.addEventListener('click', openSettingsModal);
    dom.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    dom.settingsModal.addEventListener('click', (e) => {
        if (e.target === dom.settingsModal) {
            closeSettingsModal();
        }
    });

    dom.solidsToggle.addEventListener('change', () => {
        localStorage.setItem(SOLIDS_ENABLED_KEY, dom.solidsToggle.checked ? 'true' : 'false');
        syncModeUI();
    });

    dom.medsToggle.addEventListener('change', () => {
        localStorage.setItem(MEDS_ENABLED_KEY, dom.medsToggle.checked ? 'true' : 'false');
        syncModeUI();
    });

    dom.saveSettingsBtn.addEventListener('click', async () => {
        const url = dom.gasUrlInput.value.trim();
        const pin = dom.familyPinInput.value.trim();
        if (!url || !url.startsWith(GAS_URL_PREFIX)) {
            showSettingsStatus(t('settingsErrInvalidUrl'), false);
            return;
        }
        dom.saveSettingsBtn.disabled = true;
        dom.saveSettingsBtn.textContent = t('settingsChecking');
        try {
            const q = new URLSearchParams({ action: 'ping', pin, _t: String(Date.now()) });
            const resp = await fetch(`${url}?${q.toString()}`, { cache: 'no-store' });
            const data = await resp.json();
            if (!data || !data.ok) {
                showSettingsStatus((data && data.error) || t('settingsErrConnect'), false);
                return;
            }
            if (data.supportsUpdate) state.serverSupportsUpdate = true;
            localStorage.setItem(GAS_URL_KEY, url);
            localStorage.setItem(GAS_PIN_KEY, pin);
            if (data.sheetUrl) localStorage.setItem(SHEET_URL_KEY, data.sheetUrl);
            if (data.latestWeightKg) setLatestWeightKg(data.latestWeightKg);
            syncModeUI();
            showSettingsStatus(t('settingsConnected', {
                name: data.sheetName || 'Google Sheet',
                count: data.count || 0
            }), true);
            fetchEntries(false);
        } catch {
            showSettingsStatus(t('settingsErrDeploy'), false);
        } finally {
            dom.saveSettingsBtn.disabled = false;
            dom.saveSettingsBtn.textContent = t('saveSettingsBtn');
        }
    });

    dom.copyShareLinkBtn.addEventListener('click', async () => {
        const url = getGasUrl();
        const pin = getGasPin();
        if (!url) return;
        const shareParams = new URLSearchParams({
            gas: url,
            pin,
            solids: isSolidsEnabled() ? '1' : '0',
            meds: isMedsEnabled() ? '1' : '0'
        });
        const shareUrl = `${window.location.origin}${window.location.pathname}#${shareParams.toString()}`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            showSettingsStatus(t('shareCopied'), true);
        } catch {
            prompt(t('sharePrompt'), shareUrl);
        }
    });

    dom.clearSettingsBtn.addEventListener('click', () => {
        localStorage.removeItem(GAS_URL_KEY);
        localStorage.removeItem(GAS_PIN_KEY);
        localStorage.removeItem(SHEET_URL_KEY);
        dom.gasUrlInput.value = '';
        dom.familyPinInput.value = '';
        syncModeUI();
        renderHistory();
        showSettingsStatus(t('disconnectedLocal'), true);
    });
}
