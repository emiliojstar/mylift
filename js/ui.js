import { MUSCLES, toDate, isoDate, daysBetween } from './logic.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const fmt = (n, dec = 2) => n.toLocaleString('es-ES', { maximumFractionDigits: dec, useGrouping: 'min2' });
export const signed = n => (n > 0.04 ? '+' : n < -0.04 ? '−' : '±') + fmt(Math.abs(n), 1);
export const shortDate = iso => {
  const opts = { day: 'numeric', month: 'short' };
  if (iso.slice(0, 4) !== isoDate().slice(0, 4)) opts.year = 'numeric';
  return toDate(iso).toLocaleDateString('es-ES', opts);
};
export const ago = iso => {
  const d = daysBetween(iso, isoDate());
  if (d === 0) return 'hoy';
  if (d === 1) return 'ayer';
  if (d > 1 && d < 7) return `hace ${d} días`;
  return shortDate(iso);
};
export const setText = s => (s.weight ? `${fmt(s.weight)}×${s.reps}` : `${s.reps} reps`) + (s.drop ? ' ↓' : '');
export const muscleColor = m => (MUSCLES[m] || ['', '#888'])[1];
export const muscleName = m => (MUSCLES[m] || [m])[0];
export const tag = m => `<span class="tag" style="--c:${muscleColor(m)}">${esc(muscleName(m))}</span>`;

export function toast(message, action) {
  $('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(message)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { el.remove(); action.run(); };
    el.append(b);
  }
  document.body.append(el);
  setTimeout(() => el.remove(), action ? 6000 : 2500);
}

// Hoja inferior (formularios y confirmaciones), cómoda para el pulgar.
export function sheet(html) {
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet';
  dlg.innerHTML = html;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.showModal();
  return dlg;
}

export function confirmSheet(title, text, label) {
  return new Promise(resolve => {
    const d = sheet(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <button class="btn danger" data-ok>${esc(label)}</button><button class="btn ghost" data-close>Cancelar</button>`);
    let ok = false;
    $('[data-ok]', d).onclick = () => { ok = true; d.close(); };
    d.addEventListener('close', () => resolve(ok));
  });
}

// Trofeo para marcar récords.
export const TROPHY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="currentColor"/><path d="M7 6H4v1a4 4 0 0 0 3 3.9M17 6h3v1a4 4 0 0 1-3 3.9M12 14v4M8 20h8"/></svg>';

// Aviso de récord: trofeo con destellos que se quita solo. No bloquea el uso de la pantalla.
export function celebrate(title, detail) {
  $('.pr-burst')?.remove();
  const el = document.createElement('div');
  el.className = 'pr-burst';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="pr-card"><span class="pr-icon">${TROPHY}</span><b>${esc(title)}</b><small>${esc(detail)}</small>${
    Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg"></i>`).join('')}</div>`;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}
