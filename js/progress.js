import * as db from './db.js';
import { sessions, trend, records, isoDate, toDate, addDays, monthsAgo, GROUPS, groupOf, statRows, weekSets, frequency } from './logic.js';
import { $, $$, esc, fmt, signed, setText, shortDate, toast } from './ui.js';
import { setsByExercise } from './train.js';
import { trendText } from './exercise.js';
import { shareWeek } from './story.js';

const state = { tab: 'evolution', open: new Set(), week: isoDate(), scope: 'month', ref: isoDate() };
const STATUS = [['up', 'Mejorando', '▲'], ['flat', 'Estancado', '●'], ['down', 'Empeorando', '▼']];
const keys = Object.keys(GROUPS);
const dayMonth = iso => toDate(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

export function progressView(root) {
  const rows = statRows(db.all('sets'), db.all('exercises'));
  root.innerHTML = `<header class="top"><h1>Progreso</h1></header>
    <nav class="seg" aria-label="Estadísticas">${[['evolution', 'Evolución'], ['volume', 'Volumen'], ['frequency', 'Frecuencia']]
      .map(([k, n]) => `<button data-tab="${k}" aria-pressed="${state.tab === k}">${n}</button>`).join('')}</nav>
    <section class="panel"></section>`;
  $$('[data-tab]', root).forEach(b => b.onclick = () => { state.tab = b.dataset.tab; progressView(root); });
  const panel = $('.panel', root);
  if (!rows.length) { panel.innerHTML = '<p class="empty">Cuando apuntes series, verás aquí tus estadísticas.</p>'; return; }
  ({ evolution, volume, frequency: frequencyPanel })[state.tab](panel, rows, () => progressView(root));
}

function evolution(panel) {
  const by = setsByExercise();
  const items = db.all('exercises').map(ex => {
    const list = sessions(by.get(ex.id) || []);
    return { ex, list, group: groupOf(ex.muscle), t: trend(list), best: records(list) };
  }).filter(i => i.list.length);
  const li = i => `<li><a class="ex" href="#/ejercicio/${esc(i.ex.id)}" style="--c:${GROUPS[i.group][1]}">
    <span class="ex-main"><span class="ex-name">${esc(i.ex.name)}</span><span class="ex-sets">Mejor ${setText(i.best.weight)}, ${shortDate(i.best.weight.date)}</span></span>
    <span class="delta">${trendText(i.t)}</span></a></li>`;
  const byName = (a, b) => a.ex.name.localeCompare(b.ex.name, 'es');

  panel.innerHTML = keys.map(g => {
    const mine = items.filter(i => i.group === g);
    if (!mine.length) return '';
    const of = k => mine.filter(i => i.t.status === k).sort(byName);
    const rest = mine.filter(i => !STATUS.some(([k]) => k === i.t.status)).sort(byName);
    return `<details class="group" data-g="${g}" ${state.open.has(g) ? 'open' : ''} style="--c:${GROUPS[g][1]}">
      <summary><span class="g-name">${GROUPS[g][0]}</span><span class="g-counts">${STATUS.map(([k, n, icon]) =>
        `<span class="${k}" aria-label="${of(k).length} ${n}">${icon} ${of(k).length}</span>`).join('')}</span></summary>
      ${STATUS.map(([k, n]) => of(k).length ? `<h2 class="${k}">${n}</h2><ul>${of(k).map(li).join('')}</ul>` : '').join('')}
      ${rest.length ? `<details class="rest"><summary>Sin comparación (${rest.length})</summary><ul>${rest.map(li).join('')}</ul></details>` : ''}
    </details>`;
  }).join('') + '<p class="fine">Toca un grupo para ver sus ejercicios. Se compara la media de las 3 últimas sesiones con las anteriores (hasta 3), con un margen del 2 %, usando el 1RM estimado (o peso o repeticiones si no se puede). Sin comparación: menos de 4 sesiones o más de 60 días sin hacerlo.</p>';
  $$('.group', panel).forEach(d => d.addEventListener('toggle', () => d.open ? state.open.add(d.dataset.g) : state.open.delete(d.dataset.g)));
}

const stepper = (label, prevOff, nextOff) => `<div class="week-nav"><button data-step="-1" aria-label="Anterior" ${prevOff ? 'disabled' : ''}>‹</button>
  <b>${label}</b><button data-step="1" aria-label="Siguiente" ${nextOff ? 'disabled' : ''}>›</button></div>`;
const bar = (g, value, max, extra = '') => `<li style="--c:${GROUPS[g][1]}"><span>${GROUPS[g][0]}</span>
  <i><u style="width:${max ? value / max * 100 : 0}%"></u></i><b>${value}</b>${extra}</li>`;

function volume(panel, rows, again) {
  const today = isoDate(), first = rows.reduce((a, r) => r.date < a ? r.date : a, today);
  const w = weekSets(rows, state.week), prev = weekSets(rows, addDays(w.from, -7));
  const current = w.to >= today;
  const weeks = Array.from({ length: 12 }, (_, i) => weekSets(rows, addDays(w.from, (i - 11) * 7)));
  const top = Math.max(...weeks.map(x => x.total), 1);
  const max = Math.max(...Object.values(w.groups), 1);
  panel.innerHTML = `${stepper(`${dayMonth(w.from)} – ${shortDate(w.to)}`, w.from <= first, current)}
    <div class="big-num"><p><b>${w.total}</b> series</p><span>${current ? 'Semana en curso. ' : ''}La anterior: ${prev.total}${current ? '' : ` (${w.total >= prev.total ? '+' : '−'}${Math.abs(w.total - prev.total)})`}</span></div>
    <ul class="bars">${keys.map(g => bar(g, w.groups[g], max, `<small>antes ${prev.groups[g]}</small>`)).join('')}</ul>
    <h2>12 semanas</h2>
    <div class="columns">${weeks.map(x => `<button data-week="${x.from}" aria-pressed="${x.from === w.from}" aria-label="Semana del ${shortDate(x.from)}: ${x.total} series">
      <span style="height:${x.total / top * 100}%">${keys.map(g => x.groups[g] ? `<i style="flex:${x.groups[g]};background:${GROUPS[g][1]}"></i>` : '').join('')}</span></button>`).join('')}</div>
    <div class="col-labels"><span>${dayMonth(weeks[0].from)}</span><span>${dayMonth(w.from)}</span></div>
    <button class="btn primary" data-story>Compartir esta semana</button>
    <p class="fine">Semanas de lunes a domingo. Cada serie guardada cuenta una vez, en el grupo principal del ejercicio.</p>`;
  $('[data-story]', panel).onclick = () => shareWeek(w.from).catch(() => toast('No se ha podido crear la imagen'));
  $$('[data-step]', panel).forEach(b => b.onclick = () => { state.week = addDays(w.from, 7 * Number(b.dataset.step)); again(); });
  $$('[data-week]', panel).forEach(b => b.onclick = () => { state.week = b.dataset.week; again(); });
}

function frequencyPanel(panel, rows, again) {
  const today = isoDate(), first = rows.reduce((a, r) => r.date < a ? r.date : a, today);
  const length = { month: 7, year: 4, all: 0 }[state.scope];
  const prefix = state.ref.slice(0, length);
  const sel = frequency(rows, prefix);
  const monthName = toDate(prefix.length === 7 ? prefix + '-01' : today).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const label = state.scope === 'month' ? monthName : state.scope === 'year' ? prefix : `Desde el ${shortDate(first)}`;
  const max = Math.max(...Object.values(sel.groups), 1);
  const months = Array.from({ length: 12 }, (_, i) => monthsAgo(11 - i, today.slice(0, 8) + '01').slice(0, 7));
  const totals = months.map(m => frequency(rows, m).total), top = Math.max(...totals, 1);
  const tile = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
  panel.innerHTML = `<h2>Entrenamientos</h2>
    <dl class="tiles">${tile('Este mes', frequency(rows, today.slice(0, 7)).total)}${tile('Este año', frequency(rows, today.slice(0, 4)).total)}${tile('Histórico', frequency(rows).total)}</dl>
    <h2>Veces por grupo muscular</h2>
    <div class="pills small">${[['month', 'Mes'], ['year', 'Año'], ['all', 'Todo']].map(([k, n]) => `<button data-scope="${k}" aria-pressed="${state.scope === k}">${n}</button>`).join('')}</div>
    ${state.scope === 'all' ? `<p class="range">${label}</p>` : stepper(label, prefix <= first.slice(0, length), prefix >= today.slice(0, length))}
    <p class="range">${sel.total} ${sel.total === 1 ? 'entrenamiento' : 'entrenamientos'}</p>
    <ul class="bars">${keys.map(g => bar(g, sel.groups[g], max)).join('')}</ul>
    <h2>Entrenamientos por mes</h2>
    <div class="months">${months.map((m, i) => `<div><b>${totals[i]}</b><span><i style="height:${totals[i] / top * 100}%"></i></span><small>${toDate(m + '-01').toLocaleDateString('es-ES', { month: 'narrow' }).toUpperCase()}</small></div>`).join('')}</div>
    <p class="fine">Un entrenamiento es un día con al menos una serie. Cada grupo cuenta una vez al día, aunque hagas varios ejercicios.</p>`;
  $$('[data-scope]', panel).forEach(b => b.onclick = () => { state.scope = b.dataset.scope; state.ref = today; again(); });
  $$('[data-step]', panel).forEach(b => b.onclick = () => {
    const step = Number(b.dataset.step);
    const d = toDate(prefix.length === 7 ? prefix + '-01' : prefix + '-01-01');
    if (state.scope === 'month') d.setMonth(d.getMonth() + step); else d.setFullYear(d.getFullYear() + step);
    state.ref = isoDate(d);
    again();
  });
}
