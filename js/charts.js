(function (root) {
/**
 * Inline SVG data visualizations complying with Hallmark data-viz rules:
 * - Stacked horizontal bar for savings portfolio breakdown (never pie/donut/gauge).
 * - Grouped vertical bar chart with zero baseline, <=24px bars, 1px token gridlines,
 *   no mark shadows/gradients, and tabular numerals.
 */

function formatShortIDR(val) {
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(1)} M`;
  if (val >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)} jt`;
  if (val >= 1_000) return `Rp ${Math.round(val / 1_000)} rb`;
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

function renderPortfolioBar(accounts = [], hideBalances = false) {
  const buckets = {
    BRISKO: { label: 'BRISKO Tabungan', total: 0, fill: 'var(--color-accent)' },
    BRISTO: { label: 'BRISTO Deposito', total: 0, fill: 'var(--color-ink-2)' },
    BRISGO: { label: 'BRISGO Giro', total: 0, fill: 'var(--color-muted)' }
  };

  for (const acc of accounts) {
    if (acc.status === 'Aktif' && buckets[acc.product]) {
      buckets[acc.product].total += Number(acc.balance) || 0;
    }
  }

  const series = Object.values(buckets);
  const grandTotal = series.reduce((s, item) => s + item.total, 0);

  if (grandTotal <= 0) {
    return `<div class="chart-empty"><p>Belum ada simpanan aktif untuk ditampilkan.</p></div>`;
  }

  let cursorX = 0;
  const rects = series
    .filter((s) => s.total > 0)
    .map((s) => {
      const pct = (s.total / grandTotal) * 100;
      const x = cursorX;
      cursorX += pct;
      return `<rect x="${x.toFixed(2)}%" y="0" width="${pct.toFixed(2)}%" height="22" fill="${s.fill}" />`;
    })
    .join('');

  const summaryText = series
    .map((s) => `${s.label} ${Math.round((s.total / grandTotal) * 100)}%`)
    .join(', ');

  const legend = series
    .map((s) => {
      const pct = Math.round((s.total / grandTotal) * 100);
      const valText = hideBalances ? '••••••••' : formatShortIDR(s.total);
      return `
        <li class="chart-legend-item">
          <span class="chart-legend-name"><span class="swatch" style="background:${s.fill}"></span>${s.label}</span>
          <span class="chart-legend-val num">${valText} (${pct}%)</span>
        </li>
      `;
    })
    .join('');

  return `
    <div class="portfolio-viz">
      <svg class="stacked-bar-svg" width="100%" height="22" viewBox="0 0 400 22" preserveAspectRatio="none" role="img" aria-label="Proporsi simpanan: ${summaryText}">
        ${rects}
      </svg>
      <ul class="chart-legend">${legend}</ul>
    </div>
  `;
}

function renderCashflowChart(transactions = [], hideBalances = false) {
  if (!transactions.length) {
    return `<div class="chart-empty"><p>Belum ada transaksi untuk divisualisasikan.</p></div>`;
  }

  const byDate = new Map();
  for (const tx of transactions) {
    const key = tx.date;
    if (!byDate.has(key)) byDate.set(key, { date: key, credit: 0, debit: 0 });
    const entry = byDate.get(key);
    if (tx.type === 'credit') entry.credit += Number(tx.amount) || 0;
    else entry.debit += Number(tx.amount) || 0;
  }

  const days = Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-6);

  const maxVal = Math.max(1, ...days.flatMap((d) => [d.credit, d.debit]));
  const W = 540;
  const H = 190;
  const padL = 58;
  const padR = 16;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const gridLines = [0, 0.5, 1].map((ratio) => {
    const y = padT + plotH * (1 - ratio);
    const label = hideBalances ? '' : formatShortIDR(maxVal * ratio);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--color-rule)" stroke-width="1" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--color-muted)" font-size="11" class="num">${label}</text>
    `;
  }).join('');

  const slotW = plotW / days.length;
  const barW = Math.min(20, Math.max(10, Math.floor((slotW - 14) / 2)));

  const bars = days.map((d, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const hIn = (d.credit / maxVal) * plotH;
    const hOut = (d.debit / maxVal) * plotH;
    const yIn = padT + plotH - hIn;
    const yOut = padT + plotH - hOut;
    const shortDate = d.date.slice(5);
    return `
      <rect x="${(cx - barW - 2).toFixed(1)}" y="${yIn.toFixed(1)}" width="${barW}" height="${Math.max(0, hIn).toFixed(1)}" rx="2" fill="var(--color-accent)" />
      <rect x="${(cx + 2).toFixed(1)}" y="${yOut.toFixed(1)}" width="${barW}" height="${Math.max(0, hOut).toFixed(1)}" rx="2" fill="var(--color-muted)" />
      <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--color-ink-2)" font-size="11" class="num">${shortDate}</text>
    `;
  }).join('');

  const summary = days
    .map((d) => `${d.date}: masuk ${formatShortIDR(d.credit)}, keluar ${formatShortIDR(d.debit)}`)
    .join('; ');

  return `
    <div class="cashflow-viz">
      <div class="chart-inline-legend">
        <span><span class="swatch" style="background:var(--color-accent)"></span>Dana Masuk</span>
        <span><span class="swatch" style="background:var(--color-muted)"></span>Dana Keluar</span>
      </div>
      <svg class="cashflow-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Arus dana masuk dan keluar: ${summary}">
        ${gridLines}
        ${bars}
      </svg>
    </div>
  `;
}

const api = { renderPortfolioBar, renderCashflowChart };
root.BrismaCharts = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
