import * as db from './db.js';
import { bodyStats, parseNum, isoDate, sessions, relativeStrength, statRows, physique, levelName, GROUPS } from './logic.js';
import { avatarSvg } from './avatar.js';
import { setsByExercise } from './train.js';
import { $, $$, esc, fmt, signed, shortDate, sheet, toast } from './ui.js';
import { lineChart } from './charts.js';
import { PERIODS, inPeriod } from './exercise.js';

const MEASURES = { pecho: 'Pecho', cintura: 'Cintura', cadera: 'Cadera', brazo: 'Brazo', muslo: 'Muslo', gemelo: 'Gemelo' };
let period = 'all', strengthEx = null;
const fis = { days: 7, view: 'front' };

function physiquePanel(el) {
  const rows = statRows(db.all('sets'), db.all('exercises'));
  if (!rows.length) { el.innerHTML = '<p class="empty">Cuando apuntes series, el muñeco irá cogiendo forma.</p>'; return; }
  const lv = physique(rows, isoDate(), fis.days);
  el.innerHTML = `<div class="pills small" role="group" aria-label="Periodo del muñeco">${[[7, 'Semana'], [30, 'Mes']].map(([d, n]) => `<button data-days="${d}" aria-pressed="${fis.days === d}">${n}</button>`).join('')}
    <span class="gap"></span>${[['front', 'Frente'], ['back', 'Espalda']].map(([v, n]) => `<button data-view="${v}" aria-pressed="${fis.view === v}">${n}</button>`).join('')}</div>
    <div class="avatar">${avatarSvg(lv, fis.view)}
    <ul class="levels">${Object.keys(GROUPS).map(g => `<li style="--c:${GROUPS[g][1]}"><span>${GROUPS[g][0]}</span><b>${lv[g].series}</b><small>${levelName(lv[g].level)}</small></li>`).join('')}</ul></div>
    <p class="fine">Series de los últimos ${fis.days === 7 ? '7 días' : '30 días'} frente a unas 10 por grupo a la semana (16 en piernas). El color se intensifica y el músculo crece al acercarte a esa referencia; sin entrenar, queda apagado. De frente no se ven espalda ni tríceps.</p>`;
  el.querySelectorAll('[data-days]').forEach(b => b.onclick = () => { fis.days = Number(b.dataset.days); physiquePanel(el); });
  el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { fis.view = b.dataset.view; physiquePanel(el); });
}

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

function strengthPanel(el, bodyList) {
  const by = setsByExercise();
  const options = db.all('exercises').map(ex => ({ ex, pts: relativeStrength(sessions(by.get(ex.id) || []), bodyList) }))
    .filter(o => o.pts.length >= 2).sort((a, b) => b.pts.length - a.pts.length);
  if (!options.length) { el.innerHTML = '<p class="fine">Para compararlos hace falta peso corporal y al menos 2 sesiones de un ejercicio de 12 repeticiones o menos, en fechas cercanas.</p>'; return; }
  const o = options.find(x => x.ex.id === strengthEx) || options[0];
  const pts = inPeriod(o.pts, period);
  const pct = (a, b) => (b / a - 1) * 100;
  let summary = '<p class="fine">En este periodo hay menos de 2 sesiones de este ejercicio.</p>';
  if (pts.length >= 2) {
    const a = pts[0], z = pts.at(-1), force = pct(a.e1rm, z.e1rm), weight = pct(a.bw, z.bw), rel = z.value - a.value;
    summary = `<dl class="grid-stats"><div><dt>1RM estimado</dt><dd>${signed(force)} %</dd></div><div><dt>Peso corporal</dt><dd>${signed(weight)} %</dd></div></dl>
      <p class="fine">${Math.abs(force - weight) < 2 ? 'Fuerza y peso han ido a la par.' : force > weight ? 'Tu fuerza ha subido más que tu peso.' : 'Tu peso ha subido más que tu fuerza.'}
      Del ${shortDate(a.date)} al ${shortDate(z.date)}: ${fmt(a.value, 1)} % → ${fmt(z.value, 1)} % del peso corporal (${signed(rel)} puntos).</p>`;
  }
  el.innerHTML = `<label class="note">Ejercicio<select>${options.map(x => `<option value="${esc(x.ex.id)}" ${x.ex === o.ex ? 'selected' : ''}>${esc(x.ex.name)}</option>`).join('')}</select></label>
    <div class="chart" id="sw-chart"></div>${summary}
    <p class="fine">La gráfica muestra tu 1RM estimado (Epley) como % de tu peso corporal. Cada sesión usa el peso corporal más cercano, con 15 días de margen como máximo.</p>`;
  lineChart($('#sw-chart', el), pts.map(p => ({ date: p.date, value: p.value })), { unit: '% del peso' });
  $('select', el).onchange = e => { strengthEx = e.target.value; strengthPanel(el, bodyList); };
}

export function bodyView(root) {
  const again = () => bodyView(root);
  const s = bodyStats(db.all('body'));
  const diff = v => v === null ? '–' : `${signed(v)} kg`;
  const stat = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
  root.innerHTML = `<header class="top"><h1>Cuerpo</h1></header>
    <h2>Tu físico</h2><div id="physique"></div>
    ${!s ? '<p class="empty">Apunta tu peso de hoy para empezar la gráfica.</p>' : `
    <div class="weight-now"><p><b>${fmt(s.current.weight)}</b> kg</p><span>${shortDate(s.current.date)}${s.previous ? `, ${signed(s.current.weight - s.previous.weight)} kg desde el anterior (${fmt(s.previous.weight)})` : ''}</span></div>
    <div class="chart"></div>
    <div class="pills small" role="group" aria-label="Periodo">${PERIODS.map(([k, n]) => `<button data-period="${k}" aria-pressed="${period === k}">${n}</button>`).join('')}</div>
    <dl class="grid-stats">${stat('En 1 mes', diff(s.month))}${stat('En 3 meses', diff(s.m3))}${stat('En 6 meses', diff(s.m6))}${stat('En 12 meses', diff(s.m12))}${stat('Máximo', fmt(s.max.weight) + ' kg')}${stat('Mínimo', fmt(s.min.weight) + ' kg')}</dl>
    <p class="fine">Cada cambio usa el registro más cercano a esa fecha (margen de 15 días). Si no hay ninguno, aparece –.</p>
    <h2>Fuerza frente a peso</h2><div id="strength"></div>
    <h2>Registros</h2>
    <ul class="history">${s.list.slice().reverse().map(e => `<li><button data-id="${esc(e.id)}"><span class="h-date">${shortDate(e.date)}</span><span class="h-sets">${fmt(e.weight)} kg</span>
      ${Object.keys(e.measures || {}).length ? `<span class="h-note">${Object.entries(e.measures).map(([k, v]) => `${MEASURES[k] || esc(k)} ${fmt(Number(v))}`).join(', ')}</span>` : ''}
      ${e.note ? `<span class="h-note">${esc(e.note)}</span>` : ''}</button></li>`).join('')}</ul>`}
    <div class="dock"><button class="btn primary" data-new>Apuntar peso</button></div>`;
  physiquePanel($('#physique', root));
  if (s) strengthPanel($('#strength', root), s.list);
  if (s) lineChart($('.chart', root), inPeriod(s.list, period).map(e => ({ date: e.date, value: e.weight })), { unit: 'kg' });
  $$('[data-period]', root).forEach(b => b.onclick = () => { period = b.dataset.period; again(); });
  $$('[data-id]', root).forEach(b => b.onclick = () => form(db.data.body.get(b.dataset.id), again));
  $('[data-new]', root).onclick = () => form({}, again);
}
