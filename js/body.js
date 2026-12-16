import * as db from './db.js';
import { bodyStats, parseNum, isoDate } from './logic.js';
import { $, $$, esc, fmt, signed, shortDate, sheet, toast } from './ui.js';
import { lineChart } from './charts.js';
import { PERIODS, inPeriod } from './exercise.js';

const MEASURES = { pecho: 'Pecho', cintura: 'Cintura', cadera: 'Cadera', brazo: 'Brazo', muslo: 'Muslo', gemelo: 'Gemelo' };
let period = 'all';

function form(entry = {}, again) {
  const last = bodyStats(db.all('body'))?.current;
  const d = sheet(`<form><h2>${entry.id ? 'Editar registro' : 'Nuevo registro'}</h2>
    <label>Peso corporal (kg)<input class="big" name="weight" inputmode="decimal" autocomplete="off" value="${entry.weight ? fmt(entry.weight) : ''}" placeholder="${last ? fmt(last.weight) : ''}"></label>
    <label>Fecha<input type="date" name="date" value="${entry.date || isoDate()}" max="${isoDate()}"></label>
    <details ${entry.measures && Object.keys(entry.measures).length ? 'open' : ''}><summary>Perímetros (cm)</summary><div class="two">
      ${Object.entries(MEASURES).map(([k, n]) => `<label>${n}<input name="m_${k}" inputmode="decimal" value="${entry.measures?.[k] ? fmt(entry.measures[k]) : ''}"></label>`).join('')}</div></details>
    <label>Nota (opcional)<textarea name="note" rows="2">${esc(entry.note || '')}</textarea></label>
    <p class="error" role="alert"></p>
    <button class="btn primary">Guardar registro</button>
    ${entry.id ? '<button type="button" class="btn danger" data-del>Eliminar registro</button>' : ''}
    <button type="button" class="btn ghost" data-close>Cancelar</button></form>`);
  const f = $('form', d);
  f.onsubmit = async e => {
    e.preventDefault();
    const weight = parseNum(f.elements.weight.value), date = f.elements.date.value, error = $('.error', d);
    if (!weight || weight > 500) return error.textContent = 'Escribe un peso válido.';
    if (!date) return error.textContent = 'Elige la fecha.';
    const measures = {};
    for (const k in MEASURES) {
      const text = f.elements['m_' + k].value.trim();
      if (!text) continue;
      const v = parseNum(text);
      if (v === null) return error.textContent = `Revisa el perímetro de ${MEASURES[k].toLowerCase()}.`;
      measures[k] = v;
    }
    // Un registro por día: si ya existe esa fecha, se actualiza en vez de duplicar.
    const same = db.all('body').find(x => x.date === date && x.id !== entry.id);
    if (same && entry.id) return error.textContent = 'Ya hay un registro en esa fecha.';
    try {
      await db.save('body', { ...(entry.id ? entry : same || {}), date, weight, measures, note: f.elements.note.value.trim() });
    } catch { return error.textContent = 'No se ha podido guardar.'; }
    d.close(); toast(same ? 'Registro de ese día actualizado' : 'Registro guardado'); again();
  };
  $('[data-del]', d)?.addEventListener('click', async () => {
    await db.remove('body', entry.id);
    d.close(); again();
    toast('Registro eliminado', { label: 'Deshacer', run: async () => { await db.restore('body', entry.id); again(); } });
  });
  if (!entry.id) f.elements.weight.focus();
}

export function bodyView(root) {
  const again = () => bodyView(root);
  const s = bodyStats(db.all('body'));
  const diff = v => v === null ? '–' : `${signed(v)} kg`;
  const stat = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
  root.innerHTML = `<header class="top"><h1>Cuerpo</h1></header>
    ${!s ? '<p class="empty">Apunta tu peso de hoy para empezar la gráfica.</p>' : `
    <div class="weight-now"><p><b>${fmt(s.current.weight)}</b> kg</p><span>${shortDate(s.current.date)}${s.previous ? `, ${signed(s.current.weight - s.previous.weight)} kg desde el anterior (${fmt(s.previous.weight)})` : ''}</span></div>
    <div class="chart"></div>
    <div class="pills small" role="group" aria-label="Periodo">${PERIODS.map(([k, n]) => `<button data-period="${k}" aria-pressed="${period === k}">${n}</button>`).join('')}</div>
    <dl class="grid-stats">${stat('En 1 mes', diff(s.month))}${stat('En 3 meses', diff(s.m3))}${stat('En 6 meses', diff(s.m6))}${stat('En 12 meses', diff(s.m12))}${stat('Máximo', fmt(s.max.weight) + ' kg')}${stat('Mínimo', fmt(s.min.weight) + ' kg')}</dl>
    <p class="fine">Cada cambio usa el registro más cercano a esa fecha (margen de 15 días). Si no hay ninguno, aparece –.</p>
    <h2>Registros</h2>
    <ul class="history">${s.list.slice().reverse().map(e => `<li><button data-id="${esc(e.id)}"><span class="h-date">${shortDate(e.date)}</span><span class="h-sets">${fmt(e.weight)} kg</span>
      ${Object.keys(e.measures || {}).length ? `<span class="h-note">${Object.entries(e.measures).map(([k, v]) => `${MEASURES[k] || esc(k)} ${fmt(Number(v))}`).join(', ')}</span>` : ''}
      ${e.note ? `<span class="h-note">${esc(e.note)}</span>` : ''}</button></li>`).join('')}</ul>`}
    <div class="dock"><button class="btn primary" data-new>Apuntar peso</button></div>`;
  if (s) lineChart($('.chart', root), inPeriod(s.list, period).map(e => ({ date: e.date, value: e.weight })), { unit: 'kg' });
  $$('[data-period]', root).forEach(b => b.onclick = () => { period = b.dataset.period; again(); });
  $$('[data-id]', root).forEach(b => b.onclick = () => form(db.data.body.get(b.dataset.id), again));
  $('[data-new]', root).onclick = () => form({}, again);
}
