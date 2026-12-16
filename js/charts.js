// Gráfica de línea en SVG, sin librerías. Toca un punto para ver su valor.
import { toDate } from './logic.js';
import { fmt, shortDate } from './ui.js';

export function lineChart(el, points, { unit = '', color = '#f2f2ee' } = {}) {
  if (!points.length) { el.innerHTML = '<p class="empty">Sin datos en este periodo.</p>'; return; }
  const W = Math.max(280, el.clientWidth), H = 200, L = 40, R = 10, T = 10, B = 24;
  const xs = points.map(p => toDate(p.date).getTime()), ys = points.map(p => p.value);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const gap = (hi - lo || Math.max(hi * 0.1, 1)) * 0.15;
  lo = Math.max(0, lo - gap); hi += gap;
  const x0 = xs[0], x1 = xs.at(-1);
  const x = t => x1 === x0 ? (L + W - R) / 2 : L + (t - x0) / (x1 - x0) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const pts = points.map((p, i) => [x(xs[i]), y(p.value)]);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const grid = [0, 0.5, 1].map(f => {
    const v = lo + (hi - lo) * f;
    return `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, hi - lo < 10 ? 1 : 0)}</text>`;
  }).join('');
  el.innerHTML = `<p class="readout" aria-live="polite"></p>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfica de evolución">
      ${grid}
      <text x="${L}" y="${H - 6}">${shortDate(points[0].date)}</text>
      ${points.length > 1 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end">${shortDate(points.at(-1).date)}</text>` : ''}
      <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${points.length < 60 ? pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${color}"/>`).join('') : ''}
      <circle class="cursor" r="6" fill="${color}" stroke="#141518" stroke-width="3"/>
    </svg>`;
  const svg = el.querySelector('svg'), cursor = el.querySelector('.cursor'), out = el.querySelector('.readout');
  const pick = i => {
    cursor.setAttribute('cx', pts[i][0]); cursor.setAttribute('cy', pts[i][1]);
    out.innerHTML = `<b>${fmt(points[i].value, 1)}</b> ${unit} <span>${shortDate(points[i].date)}</span>`;
  };
  const move = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(p[0] - px) < Math.abs(pts[best][0] - px)) best = i; });
    pick(best);
  };
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') move(e); });
  pick(points.length - 1);
}
