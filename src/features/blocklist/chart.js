// Block-Analyse als SVG-Diagramm.
import { blockTime } from './blocklist-state.js';
import { DOM } from '../../shared/dom.js';
import { html } from '../../shared/html.js';
import { state } from '../../shared/state.js';
import { t } from '../../shared/i18n.js';

// SVG Chart Generation
export function generateBlocklistChart() {
    const container = DOM.chartContainer;
    if (!container) return;
    
    const monthlyCounts = {};
    let hasDates = false;
    
    state.blockedUsers.forEach(user => {
        if (blockTime(user)) {
            const date = new Date(blockTime(user));
            if (!isNaN(date.getTime())) {
                const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                monthlyCounts[key] = (monthlyCounts[key] || 0) + 1;
                hasDates = true;
            }
        }
    });
    
    if (!hasDates) {
        container.innerHTML = html`<div class="info-text-small" style="color: var(--text-muted); text-align: center; width: 100%;">${t('bl_chart.keine_zeitlichen_daten')}</div>`;
        return;
    }
    
    const sortedKeys = Object.keys(monthlyCounts).sort();
    const chartKeys = sortedKeys.slice(-10); // Keep last 10 months
    
    const data = chartKeys.map(key => ({
        label: key.split('-')[1] + '/' + key.split('-')[0].slice(-2), // MM/YY
        fullLabel: key,
        value: monthlyCounts[key]
    }));
    
    const maxVal = Math.max(...data.map(d => d.value), 0);
    if (maxVal === 0) {
        container.innerHTML = html`<div class="info-text-small" style="color: var(--text-muted); text-align: center; width: 100%;">${t('bl_chart.zu_wenig_daten')}</div>`;
        return;
    }
    
    const width = container.clientWidth || 380;
    const height = 160;
    const paddingLeft = 30;
    const paddingRight = 15;
    const paddingTop = 20;
    const paddingBottom = 25;
    
    const chartW = width - paddingLeft - paddingRight;
    const chartH = height - paddingTop - paddingBottom;
    
    const barWidth = Math.min(25, (chartW / data.length) * 0.6);
    const gap = (chartW / data.length) - barWidth;
    
    // Draw Y axes ticks
    const yTicks = Math.min(4, maxVal); // keine doppelten Achsenwerte bei kleinen Zahlen
    let yTickElements = '';
    for (let i = 0; i <= yTicks; i++) {
        const val = Math.round((maxVal / yTicks) * i);
        const y = paddingTop + chartH - (chartH / yTicks) * i;
        yTickElements = html`${yTickElements}${html`
            <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" class="chart-grid-line" />
            <text x="${paddingLeft - 8}" y="${y + 3}" text-anchor="end" class="chart-label">${val}</text>
        `}`;
    }
    
    // Draw bars & X labels
    let barsHtml = '';
    data.forEach((d, idx) => {
        const barH = (d.value / maxVal) * chartH;
        const x = paddingLeft + idx * (barWidth + gap) + gap / 2;
        const y = paddingTop + chartH - barH;
        
        barsHtml = html`${barsHtml}${html`
            <g class="chart-bar-group" data-value="${d.value}" data-label="${d.fullLabel}">
                <rect x="${x}" y="${y}" width="${barWidth}" height="${barH}" rx="3" class="chart-bar" />
                <text x="${x + barWidth / 2}" y="${height - paddingBottom + 12}" text-anchor="middle" class="chart-label">${d.label}</text>
            </g>
        `}`;
    });
    
    const svgHtml = html`
        <svg width="100%" height="100%" viewBox="0 0 ${width} ${height}" style="overflow: visible;">
            <defs>
                <linearGradient id="barGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="var(--primary)" stop-opacity="1" />
                    <stop offset="100%" stop-color="var(--primary-glow)" stop-opacity="0.3" />
                </linearGradient>
            </defs>
            
            <!-- Grid Lines & Y ticks -->
            ${yTickElements}
            
            <!-- X Axis Line -->
            <line x1="${paddingLeft}" y1="${paddingTop + chartH}" x2="${width - paddingRight}" y2="${paddingTop + chartH}" class="chart-axis-line" />
            
            <!-- Bars & X Labels -->
            ${barsHtml}
        </svg>
        <div id="chart-tooltip" class="chart-tooltip hidden"></div>
    `;
    
    container.innerHTML = svgHtml;
    
    const tooltip = container.querySelector('#chart-tooltip');
    const barGroups = container.querySelectorAll('.chart-bar-group');
    
    barGroups.forEach(group => {
        group.addEventListener('mouseenter', (e) => {
            const val = group.getAttribute('data-value');
            const dateLabel = group.getAttribute('data-label');
            const rect = group.querySelector('rect');
            
            tooltip.innerHTML = html`<strong>${t('bl_chart.blocks', { count: val })}</strong><br>${dateLabel}`;
            tooltip.classList.remove('hidden');
            
            const containerRect = container.getBoundingClientRect();
            const rectBounds = rect.getBoundingClientRect();
            
            const tooltipX = rectBounds.left - containerRect.left + rectBounds.width / 2;
            const tooltipY = rectBounds.top - containerRect.top - 40;
            
            tooltip.style.left = `${tooltipX}px`;
            tooltip.style.top = `${tooltipY}px`;
            tooltip.style.transform = 'translateX(-50%)';
        });
        
        group.addEventListener('mouseleave', () => {
            tooltip.classList.add('hidden');
        });
    });
}