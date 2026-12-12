import { TAB_CONFIG } from './config.js';
import {
    dateDaysAgoStr,
    escapeHtml,
    getEffectiveEntryTime,
    parseMilkMl,
    shortDateLabel,
    todayStr
} from './entries.js';
import { formatEntryTitleForDisplay, t } from './i18n.js';
import { state } from './store.js';
import { dom } from './dom.js';

export function formatDayHeading(dateStr) {
    const today = todayStr();
    const yesterday = dateDaysAgoStr(1);
    const shortD = shortDateLabel(dateStr);
    if (dateStr === today) return t('todayHeading', { date: shortD });
    if (dateStr === yesterday) return t('yesterdayHeading', { date: shortD });
    return t('dateHeading', { date: shortD });
}

export function renderHistory() {
    const daysWindow = parseInt(dom.historyDaysSelect.value || '2', 10) || 2;
    const cutoff = dateDaysAgoStr(daysWindow - 1);
    const visible = state.allEntries.filter(it => (it.date || '') >= cutoff);

    if (visible.length === 0) {
        dom.historyList.innerHTML = `
            <div class="bg-white/70 border border-slate-200/70 rounded-xl p-4 text-center text-xs text-slate-400">
                ${escapeHtml(t('noHistoryInDays', { days: daysWindow }))}
            </div>`;
        return;
    }

    const groups = new Map();
    visible.forEach(item => {
        const k = item.date || t('otherGroup');
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(item);
    });

    const htmlParts = [];
    groups.forEach((items, dateStr) => {
        let dayMilkMl = 0;
        let dayMilkCount = 0;
        let daySolidsG = 0;
        let dayMedsCount = 0;
        let dayPoopCount = 0;
        items.forEach(it => {
            if (it.mode === 'milk') {
                dayMilkCount += 1;
                dayMilkMl += parseMilkMl(it);
            } else if (it.mode === 'solids' && it.unit === 'g' && Number(it.amount)) {
                daySolidsG += Number(it.amount);
            } else if (it.mode === 'meds') {
                dayMedsCount += 1;
            } else if (it.mode === 'poop') {
                dayPoopCount += 1;
            }
        });

        const summaryParts = [];
        if (dayMilkCount > 0) summaryParts.push(`🍼 ${dayMilkMl} ml • ${dayMilkCount} ${t('feedsUnit')}`);
        if (daySolidsG > 0) summaryParts.push(`🥣 ${daySolidsG} g`);
        if (dayPoopCount > 0) summaryParts.push(`💩 ${dayPoopCount} ${t('poopUnit')}`);
        if (dayMedsCount > 0) summaryParts.push(`💊 ${dayMedsCount} ${t('medsUnit')}`);

        const cardsHtml = items.map(item => {
            const cfg = TAB_CONFIG[item.mode] || TAB_CONFIG.milk;
            const effTime = getEffectiveEntryTime(item);
            const timeBadgeHtml = effTime
                ? `<span class="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-sm sm:text-[15px] font-extrabold text-slate-900 tabular-nums tracking-tight leading-none">${escapeHtml(effTime)}</span>`
                : `<span class="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-white/80 border border-slate-200/80 text-xs font-bold text-slate-500 whitespace-nowrap">${escapeHtml(t('allDay'))}</span>`;
            const notesLineHtml = item.notes ? `<div class="text-xs text-slate-600 mt-0.5 truncate">📝 ${escapeHtml(item.notes)}</div>` : '';
            const displayTitle = formatEntryTitleForDisplay(item);
            const rowTheme = cfg.rowBg || 'bg-white border-slate-200/80';

            return `
                <div class="${rowTheme} rounded-xl px-3 sm:px-3.5 py-2.5 border grid grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3 shadow-sm">
                    <div class="min-w-0">
                        <div class="font-bold text-[13px] sm:text-sm text-slate-900 leading-snug break-words">${escapeHtml(displayTitle)}</div>
                        ${notesLineHtml}
                    </div>
                    <div class="flex items-center justify-center shrink-0">
                        ${timeBadgeHtml}
                    </div>
                    <div class="flex items-center justify-end gap-1 shrink-0">
                        <button type="button" data-edit-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('editEntryBtnLabel'))}" title="${escapeHtml(t('editEntryBtnTitle'))}"
                            class="edit-entry-btn w-8 h-8 rounded-lg bg-white/85 hover:bg-white text-slate-600 hover:text-amber-700 border border-slate-200/90 flex items-center justify-center text-sm active:scale-95 transition">
                            ✏️
                        </button>
                        <button type="button" data-delete-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('deleteEntryBtnLabel'))}" title="${escapeHtml(t('deleteEntryBtnTitle'))}"
                            class="delete-entry-btn w-8 h-8 rounded-lg bg-white/85 hover:bg-white text-slate-500 hover:text-rose-600 border border-slate-200/90 flex items-center justify-center text-sm active:scale-95 transition">
                            🗑️
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        htmlParts.push(`
            <div class="space-y-1.5">
                <div class="pt-1 pb-0.5 text-center space-y-1">
                    <div class="text-xs font-bold text-slate-500">${escapeHtml(formatDayHeading(dateStr))}</div>
                    ${summaryParts.length ? `<div class="inline-flex items-center justify-center max-w-full text-center leading-snug text-sm sm:text-base font-extrabold px-3.5 py-1 rounded-2xl bg-white border border-amber-300 text-slate-900 shadow-sm">${escapeHtml(summaryParts.join(' • '))}</div>` : ''}
                </div>
                <div class="space-y-1.5">${cardsHtml}</div>
            </div>
        `);
    });

    dom.historyList.innerHTML = htmlParts.join('');
}
