import { PARTIAL_START_DATE } from './config.js';
import {
    filterByDateRange,
    formatLocalDate,
    formatWeightKgG,
    shortDateLabel,
    todayStr
} from './entries.js';
import { t } from './i18n.js';
import {
    ageInMonthsAt,
    buildDailySeries,
    buildWeightSeries,
    computeMa7Map,
    interpolateWho,
    pearsonCorr
} from './analytics.js';
import { getLatestWeightKg, state } from './store.js';
import { dom } from './dom.js';
import { updateRangeButtonsUI } from './ui.js';

export function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
}

export function drawEmptyChartMessage(ctx, w, h, message) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(message, w / 2, h / 2);
}

export function drawDualAxisGrid(ctx, pad, cw, ch, { tickFont, leftLabel, rightLabel }) {
    ctx.font = tickFont;
    for (let i = 0; i <= 4; i++) {
        const ratio = i / 4;
        const y = pad.t + ch - ratio * ch;
        ctx.strokeStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(pad.l + cw, y);
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(leftLabel(ratio), pad.l - 5, y);

        ctx.textAlign = 'left';
        ctx.fillText(rightLabel(ratio), pad.l + cw + 5, y);
    }
}

export function drawLineSeries(ctx, points, { color, lineWidth = 2, dashed = null }) {
    if (!points.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash(dashed);
    ctx.beginPath();
    points.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();
}

export function getDashboardFilteredDays(daily) {
    return filterByDateRange(daily.filter(r => r.feeds > 0), state.dashRange);
}

export function renderDashboard() {
    const dailyAll = buildDailySeries(state.allEntries);
    const today = todayStr();

    // 7-day rolling average on full feeding days (exclude PARTIAL_START_DATE & today if partial)
    const { fullAll, ma7Map } = computeMa7Map(dailyAll, today);

    const rows = getDashboardFilteredDays(dailyAll);
    const fullRows = rows.filter(r => r.date !== PARTIAL_START_DATE && r.date !== today);
    const statBase = fullRows.length ? fullRows : rows;

    // KPIs
    if (statBase.length > 0) {
        const sumMl = statBase.reduce((s, r) => s + r.ml, 0);
        const sumFeeds = statBase.reduce((s, r) => s + r.feeds, 0);
        dom.dashKpiMl.textContent = `${Math.round(sumMl / statBase.length)} ml`;
        dom.dashKpiMlSub.textContent = t('dashAvgPerFeed', {
            avg: sumFeeds ? Math.round(sumMl / sumFeeds) : 0,
            days: statBase.length
        });
        dom.dashKpiFeeds.textContent = `${(sumFeeds / statBase.length).toFixed(1)} ${t('feedsUnit')}`;
    } else {
        dom.dashKpiMl.textContent = '—';
        dom.dashKpiMlSub.textContent = t('dashNoData');
        dom.dashKpiFeeds.textContent = '—';
    }

    const todayRow = dailyAll.find(r => r.date === today);
    dom.dashKpiToday.textContent = todayRow
        ? t('dashTodayWithData', { ml: todayRow.ml, feeds: todayRow.feeds })
        : t('dashTodayNone');

    const weightPts = buildWeightSeries(state.allEntries);
    if (weightPts.length > 0) {
        const firstW = weightPts[0];
        const lastW = weightPts[weightPts.length - 1];
        dom.dashKpiWeight.textContent = formatWeightKgG(lastW.kg);
        if (weightPts.length >= 2) {
            const daysSpan = Math.max(1, Math.round((new Date(lastW.date) - new Date(firstW.date)) / 86400000));
            const gainG = (lastW.kg - firstW.kg) * 1000;
            dom.dashKpiWeightSub.textContent = t('dashGainRate', {
                gain: Math.round(gainG),
                rate: (gainG / daysSpan).toFixed(1)
            });
        } else {
            dom.dashKpiWeightSub.textContent = t('dashMeasuredOn', { date: shortDateLabel(lastW.date) });
        }
    } else {
        const fallbackKg = getLatestWeightKg();
        dom.dashKpiWeight.textContent = formatWeightKgG(fallbackKg);
        dom.dashKpiWeightSub.textContent = t('dashNoSheetWeight');
    }

    state.lastDashState = { rows, ma7Map, today };
    drawDashMainChart(rows, ma7Map, today);
    drawDashWeightChart(weightPts, dailyAll, today);
    drawDashVelocityChart(weightPts, dailyAll, today);
    drawDashWeeklyChart(fullAll);
}

export function drawDashMainChart(rows, ma7Map, today) {
    const { ctx, w, h } = setupCanvas(dom.dashMainChart);
    ctx.clearRect(0, 0, w, h);

    if (!rows.length) {
        drawEmptyChartMessage(ctx, w, h, t('chart1Empty'));
        return;
    }

    const pad = { l: 34, r: 30, t: 16, b: 24 };
    const cw = w - pad.l - pad.r;
    const ch = h - pad.t - pad.b;
    const maxMl = Math.max(850, ...rows.map(r => r.ml)) + 50;
    const maxFeeds = Math.max(10, ...rows.map(r => r.feeds)) + 1;
    const tickFont = w < 380 ? '10px sans-serif' : '11px sans-serif';

    drawDualAxisGrid(ctx, pad, cw, ch, {
        tickFont,
        leftLabel: ratio => String(Math.round(ratio * maxMl)),
        rightLabel: ratio => `${Math.round(ratio * maxFeeds)}${t('feedAxisShort')}`
    });

    const stepX = cw / rows.length;
    const barW = Math.max(1.5, Math.min(18, stepX * 0.65));

    rows.forEach((r, i) => {
        const cx = pad.l + (i + 0.5) * stepX;
        const bh = (r.ml / maxMl) * ch;
        const isPartial = (r.date === PARTIAL_START_DATE || r.date === today);
        ctx.save();
        ctx.globalAlpha = isPartial ? 0.38 : (i === state.dashHoverIdx ? 1 : 0.85);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(cx - barW / 2, pad.t + ch - bh, barW, bh);
        if (i === state.dashHoverIdx) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(cx - barW / 2, pad.t + ch - bh, barW, bh);
        }
        ctx.restore();
    });

    // 7-day moving average line
    const maPoints = [];
    rows.forEach((r, i) => {
        const ma = ma7Map[r.date];
        if (ma == null) return;
        maPoints.push({
            x: pad.l + (i + 0.5) * stepX,
            y: pad.t + ch - (ma / maxMl) * ch
        });
    });
    drawLineSeries(ctx, maPoints, { color: '#2563EB', lineWidth: 2.2 });

    // Daily feed count line + dots
    const feedPoints = rows.map((r, i) => ({
        x: pad.l + (i + 0.5) * stepX,
        y: pad.t + ch - (r.feeds / maxFeeds) * ch
    }));
    drawLineSeries(ctx, feedPoints, { color: '#EC4899', lineWidth: 1.8 });

    feedPoints.forEach((pt, i) => {
        if (rows.length > 35 && i !== state.dashHoverIdx) return;
        ctx.fillStyle = '#EC4899';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, i === state.dashHoverIdx ? 4.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
    });

    const maxLabels = Math.max(3, Math.floor(cw / 52));
    const labelStep = Math.max(1, Math.ceil(rows.length / maxLabels));
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    rows.forEach((r, i) => {
        if (i % labelStep === 0 || i === rows.length - 1) {
            ctx.fillText(shortDateLabel(r.date), pad.l + (i + 0.5) * stepX, pad.t + ch + 7);
        }
    });
}

export function drawDashWeightChart(weightPts, dailyAll, today) {
    const { ctx, w, h } = setupCanvas(dom.dashWeightChart);
    ctx.clearRect(0, 0, w, h);

    const visiblePts = filterByDateRange(weightPts, state.chartRanges.weight);
    if (!visiblePts.length) {
        drawEmptyChartMessage(ctx, w, h, t('chart2Empty'));
        return;
    }

    const byDate = Object.fromEntries(dailyAll.map(r => [r.date, r]));
    const enriched = visiblePts.map(pt => {
        const ageMo = ageInMonthsAt(pt.date);
        const who = interpolateWho(ageMo);
        // 3-day average ml ending at weight date
        const d1 = new Date(pt.date + 'T00:00:00');
        const win = [];
        for (let k = 0; k < 3; k++) {
            const dt = new Date(d1.getTime() - k * 86400000);
            const ks = formatLocalDate(dt);
            if (byDate[ks] && byDate[ks].feeds > 0 && ks !== PARTIAL_START_DATE && ks !== today) {
                win.push(byDate[ks].ml);
            }
        }
        const avg3 = win.length ? (win.reduce((a, b) => a + b, 0) / win.length) : null;
        return { ...pt, ageMo, who, mlKg: avg3 ? avg3 / pt.kg : null };
    });

    const pad = { l: 34, r: 30, t: 18, b: 24 };
    const cw = w - pad.l - pad.r;
    const ch = h - pad.t - pad.b;

    const allKgVals = enriched.flatMap(p => [p.kg, p.who.sd_2, p.who.sd2]);
    const minKg = Math.max(2.0, Math.floor((Math.min(...allKgVals) - 0.3) * 2) / 2);
    const maxKg = Math.ceil((Math.max(...allKgVals) + 0.3) * 2) / 2;
    const minMk = 80, maxMk = 250;
    const tickFont = w < 380 ? '10px sans-serif' : '11px sans-serif';

    drawDualAxisGrid(ctx, pad, cw, ch, {
        tickFont,
        leftLabel: ratio => (minKg + ratio * (maxKg - minKg)).toFixed(1),
        rightLabel: ratio => String(Math.round(minMk + ratio * (maxMk - minMk)))
    });

    const t0 = new Date(enriched[0].date + 'T00:00:00').getTime();
    const t1 = new Date(enriched[enriched.length - 1].date + 'T00:00:00').getTime();
    const spanT = Math.max(86400000, t1 - t0);
    const xOf = (dateStr) => {
        if (enriched.length === 1) return pad.l + cw / 2;
        const t = new Date(dateStr + 'T00:00:00').getTime();
        return pad.l + ((t - t0) / spanT) * cw;
    };
    const yKgOf = (kg) => pad.t + ch - ((kg - minKg) / (maxKg - minKg)) * ch;

    // WHO -2SD to +2SD shaded band
    if (enriched.length >= 2) {
        ctx.save();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
        ctx.beginPath();
        enriched.forEach((p, i) => {
            const x = xOf(p.date), y = yKgOf(p.who.sd2);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        for (let i = enriched.length - 1; i >= 0; i--) {
            ctx.lineTo(xOf(enriched[i].date), yKgOf(enriched[i].who.sd_2));
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        drawLineSeries(
            ctx,
            enriched.map(p => ({ x: xOf(p.date), y: yKgOf(p.who.median) })),
            { color: '#64748B', lineWidth: 1.6, dashed: [5, 4] }
        );
    }

    // ml/kg/day line
    const mkPoints = enriched
        .filter(p => p.mlKg != null)
        .map(p => ({
            x: xOf(p.date),
            y: pad.t + ch - ((Math.min(maxMk, Math.max(minMk, p.mlKg)) - minMk) / (maxMk - minMk)) * ch
        }));
    drawLineSeries(ctx, mkPoints, { color: '#10B981', lineWidth: 1.8 });

    // Alice weight curve
    drawLineSeries(
        ctx,
        enriched.map(p => ({ x: xOf(p.date), y: yKgOf(p.kg) })),
        { color: '#EC4899', lineWidth: 2.6 }
    );

    let lastLabelX = -Infinity;
    const lastIdx = enriched.length - 1;
    const lastX = xOf(enriched[lastIdx].date);
    enriched.forEach((p, i) => {
        const x = xOf(p.date), y = yKgOf(p.kg);
        ctx.fillStyle = '#EC4899';
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();

        const isLast = i === lastIdx;
        const fitsGap = (x - lastLabelX >= 42) && (isLast || lastX - x >= 36);
        if (i === 0 || isLast || fitsGap) {
            lastLabelX = x;
            ctx.fillStyle = '#0F172A';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(p.kg.toFixed(2), x, y - 5);

            ctx.fillStyle = '#64748B';
            ctx.textBaseline = 'top';
            ctx.fillText(shortDateLabel(p.date), x, pad.t + ch + 7);
        }
    });
}

export function drawDashVelocityChart(weightPts, dailyAll, today) {
    const { ctx, w, h } = setupCanvas(dom.dashVelocityChart);
    ctx.clearRect(0, 0, w, h);

    const cleanPts = weightPts.filter(p => !p.clothed);
    const byDate = Object.fromEntries(dailyAll.map(r => [r.date, r]));
    const intervals = [];

    for (let i = 1; i < cleanPts.length; i++) {
        const a = cleanPts[i - 1], b = cleanPts[i];
        const d0 = new Date(a.date + 'T00:00:00');
        const d1 = new Date(b.date + 'T00:00:00');
        const daysN = Math.round((d1 - d0) / 86400000);
        if (daysN < 3) continue;
        const gPerDay = ((b.kg - a.kg) * 1000) / daysN;
        const midKg = (a.kg + b.kg) / 2;
        const feedRows = [];
        for (let k = 0; k < daysN; k++) {
            const dt = new Date(d0.getTime() + k * 86400000);
            const ks = formatLocalDate(dt);
            if (byDate[ks] && byDate[ks].feeds > 0 && ks !== PARTIAL_START_DATE && ks !== today) {
                feedRows.push(byDate[ks].ml);
            }
        }
        if (!feedRows.length) continue;
        const avgMl = feedRows.reduce((s, v) => s + v, 0) / feedRows.length;
        intervals.push({
            endDate: b.date,
            label: shortDateLabel(b.date),
            gPerDay,
            mlKg: avgMl / midKg
        });
    }

    const visibleIntervals = filterByDateRange(intervals, state.chartRanges.velocity, it => it.endDate);
    if (visibleIntervals.length < 2) {
        dom.dashCorrBadge.textContent = t('chart3NeedIntervals');
        drawEmptyChartMessage(ctx, w, h, t('chart3Empty'));
        return;
    }

    const r = pearsonCorr(visibleIntervals.map(x => x.mlKg), visibleIntervals.map(x => x.gPerDay));
    dom.dashCorrBadge.textContent = r !== null ? `r = ${r.toFixed(2)}` : '—';

    const pad = { l: 34, r: 30, t: 16, b: 24 };
    const cw = w - pad.l - pad.r;
    const ch = h - pad.t - pad.b;
    const maxG = Math.max(80, Math.ceil(Math.max(...visibleIntervals.map(x => x.gPerDay)) / 10) * 10);
    const maxMk = Math.max(240, Math.ceil(Math.max(...visibleIntervals.map(x => x.mlKg)) / 20) * 20);
    const tickFont = w < 380 ? '10px sans-serif' : '11px sans-serif';

    drawDualAxisGrid(ctx, pad, cw, ch, {
        tickFont,
        leftLabel: ratio => `${Math.round(ratio * maxG)}g`,
        rightLabel: ratio => String(Math.round(ratio * maxMk))
    });

    const stepX = cw / visibleIntervals.length;
    const bw = Math.max(6, Math.min(24, stepX * 0.6));
    let lastVelLabelX = -Infinity;
    const lastVelIdx = visibleIntervals.length - 1;
    const lastVelX = pad.l + (lastVelIdx + 0.5) * stepX;

    visibleIntervals.forEach((it, i) => {
        const cx = pad.l + (i + 0.5) * stepX;
        const bh = Math.max(0, (it.gPerDay / maxG) * ch);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
        ctx.fillRect(cx - bw / 2, pad.t + ch - bh, bw, bh);

        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(Math.round(it.gPerDay)), cx, pad.t + ch - bh - 3);

        const isLast = i === lastVelIdx;
        if (i === 0 || isLast || (cx - lastVelLabelX >= 36 && lastVelX - cx >= 34)) {
            lastVelLabelX = cx;
            ctx.fillStyle = '#64748B';
            ctx.textBaseline = 'top';
            ctx.fillText(it.label, cx, pad.t + ch + 7);
        }
    });

    const velPoints = visibleIntervals.map((it, i) => ({
        x: pad.l + (i + 0.5) * stepX,
        y: pad.t + ch - (it.mlKg / maxMk) * ch
    }));
    drawLineSeries(ctx, velPoints, { color: '#10B981', lineWidth: 2.2 });
    velPoints.forEach(pt => {
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
    });
}

export function drawDashWeeklyChart(fullAll) {
    const { ctx, w, h } = setupCanvas(dom.dashWeeklyChart);
    ctx.clearRect(0, 0, w, h);

    if (fullAll.length < 2) {
        drawEmptyChartMessage(ctx, w, h, t('chart4Empty'));
        return;
    }

    const weeks = [];
    for (let i = 0; i < fullAll.length; i += 7) {
        const chunk = fullAll.slice(i, i + 7);
        const sumMl = chunk.reduce((s, r) => s + r.ml, 0);
        const sumFeeds = chunk.reduce((s, r) => s + r.feeds, 0);
        weeks.push({
            label: `${t('weekPrefix')}${String(i / 7 + 1).padStart(2, '0')}`,
            endDate: chunk[chunk.length - 1].date,
            avgMl: sumMl / chunk.length,
            avgPerFeed: sumFeeds ? sumMl / sumFeeds : 0
        });
    }

    const visibleWeeks = filterByDateRange(weeks, state.chartRanges.weekly, wk => wk.endDate);
    if (!visibleWeeks.length) {
        drawEmptyChartMessage(ctx, w, h, t('chart4Empty'));
        return;
    }

    const pad = { l: 34, r: 30, t: 16, b: 24 };
    const cw = w - pad.l - pad.r;
    const ch = h - pad.t - pad.b;
    const maxObservedMl = Math.max(0, ...visibleWeeks.map(wk => wk.avgMl));
    const maxObservedPerFeed = Math.max(0, ...visibleWeeks.map(wk => wk.avgPerFeed));
    const maxMl = Math.max(800, Math.ceil(maxObservedMl / 50) * 50);
    const maxPerFeed = Math.max(160, Math.ceil(maxObservedPerFeed / 20) * 20);
    const tickFont = w < 380 ? '10px sans-serif' : '11px sans-serif';

    drawDualAxisGrid(ctx, pad, cw, ch, {
        tickFont,
        leftLabel: ratio => String(Math.round(ratio * maxMl)),
        rightLabel: ratio => String(Math.round(ratio * maxPerFeed))
    });

    const stepX = cw / visibleWeeks.length;
    const bw = Math.max(6, Math.min(24, stepX * 0.58));
    const wkStep = stepX < 26 ? 2 : 1;
    visibleWeeks.forEach((wk, i) => {
        const cx = pad.l + (i + 0.5) * stepX;
        const bh = (wk.avgMl / maxMl) * ch;
        ctx.fillStyle = 'rgba(245, 158, 11, 0.82)';
        ctx.fillRect(cx - bw / 2, pad.t + ch - bh, bw, bh);

        if (i % wkStep === 0 || i === visibleWeeks.length - 1) {
            ctx.fillStyle = '#64748B';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(wk.label, cx, pad.t + ch + 7);
        }
    });

    const wkPoints = visibleWeeks.map((wk, i) => ({
        x: pad.l + (i + 0.5) * stepX,
        y: pad.t + ch - (wk.avgPerFeed / maxPerFeed) * ch
    }));
    drawLineSeries(ctx, wkPoints, { color: '#2563EB', lineWidth: 2.2 });
    wkPoints.forEach(pt => {
        ctx.fillStyle = '#2563EB';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
    });
}

export function handleDashPointer(clientX) {
    const rect = dom.dashMainChart.getBoundingClientRect();
    const x = clientX - rect.left;
    const padL = 34, padR = 30;
    const cw = rect.width - padL - padR;
    const { rows, ma7Map, today } = state.lastDashState;

    if (!rows.length || x < padL || x > padL + cw) {
        state.dashHoverIdx = -1;
        dom.dashHoverReadout.textContent = t('hoverHint');
    } else {
        state.dashHoverIdx = Math.min(rows.length - 1, Math.max(0, Math.floor(((x - padL) / cw) * rows.length)));
        const r = rows[state.dashHoverIdx];
        const avgF = r.feeds ? Math.round(r.ml / r.feeds) : 0;
        dom.dashHoverReadout.innerHTML = t('hoverReadoutHtml', {
            date: shortDateLabel(r.date),
            ml: r.ml,
            feeds: r.feeds,
            avg: avgF
        });
    }
    drawDashMainChart(rows, ma7Map, today);
}

export function initChartListeners() {
    dom.dashMainChart.addEventListener('mousemove', (e) => handleDashPointer(e.clientX));
    dom.dashMainChart.addEventListener('touchstart', (e) => {
        if (e.touches[0]) handleDashPointer(e.touches[0].clientX);
    }, { passive: true });
    dom.dashMainChart.addEventListener('mouseleave', () => {
        state.dashHoverIdx = -1;
        dom.dashHoverReadout.textContent = t('hoverHint');
        drawDashMainChart(state.lastDashState.rows, state.lastDashState.ma7Map, state.lastDashState.today);
    });

    dom.dashRangeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.dashRange = btn.dataset.range;
            state.dashHoverIdx = -1;
            dom.dashHoverReadout.textContent = t('hoverHint');
            updateRangeButtonsUI(dom.dashRangeButtons, state.dashRange, 'dash-range-btn');
            renderDashboard();
        });
    });

    dom.chartRangeGroups.forEach(group => {
        const chartKey = group.dataset.chartRangeGroup;
        const buttons = group.querySelectorAll('.chart-range-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                state.chartRanges[chartKey] = btn.dataset.range;
                updateRangeButtonsUI(buttons, state.chartRanges[chartKey], 'chart-range-btn');
                renderDashboard();
            });
        });
    });
}
