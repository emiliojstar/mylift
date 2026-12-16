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
export const setText = s => s.weight ? `${fmt(s.weight)}×${s.reps}` : `${s.reps} reps`;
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
