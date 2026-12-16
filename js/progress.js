import * as db from './db.js';
import { sessions, trend, records } from './logic.js';
import { $$, esc, fmt, muscleColor, setText, shortDate } from './ui.js';
import { setsByExercise } from './train.js';
import { trendText } from './exercise.js';

let filter = 'all';

export function progressView(root) {
  const by = setsByExercise();
  const items = db.all('exercises').map(ex => {
    const list = sessions(by.get(ex.id) || []);
    return { ex, list, t: trend(list), best: records(list) };
  }).filter(i => i.list.length);
  const groups = [['up', 'Mejorando'], ['flat', 'Estancados'], ['down', 'Bajando']];
  const count = k => items.filter(i => i.t.status === k).length;
  const other = items.filter(i => !['up', 'flat', 'down'].includes(i.t.status));
  const li = i => `<li><a class="ex" href="#/ejercicio/${esc(i.ex.id)}" style="--c:${muscleColor(i.ex.muscle)}">
    <span class="ex-main"><span class="ex-name">${esc(i.ex.name)}</span><span class="ex-sets">Mejor ${setText(i.best.weight)}, ${shortDate(i.best.weight.date)}</span></span>
    <span class="delta">${trendText(i.t)}</span></a></li>`;
  const prs = items.filter(i => i.best.e1rm).sort((a, b) => b.best.e1rm.date.localeCompare(a.best.e1rm.date)).slice(0, 5);

  root.innerHTML = `<header class="top"><h1>Progreso</h1></header>
    ${!items.length ? '<p class="empty">Cuando apuntes sesiones, verás aquí qué sube y qué se ha parado.</p>' : `
    <div class="tally" role="group" aria-label="Filtrar por tendencia">
      ${groups.map(([k, n]) => `<button class="${k}" data-f="${k}" aria-pressed="${filter === k}"><b>${count(k)}</b>${n}</button>`).join('')}
    </div>
    ${groups.filter(([k]) => (filter === 'all' || filter === k) && count(k)).map(([k, n]) => `<h2>${n}</h2><ul>${items.filter(i => i.t.status === k).map(li).join('')}</ul>`).join('')}
    ${filter !== 'all' && !count(filter) ? '<p class="empty">Ningún ejercicio en este grupo.</p>' : ''}
    ${filter === 'all' && other.length ? `<h2>Sin comparación todavía</h2><ul>${other.map(li).join('')}</ul>` : ''}
    ${filter === 'all' && prs.length ? `<h2>Últimos récords de 1RM estimado</h2><ul class="records">${prs.map(i => `<li><span>${esc(i.ex.name)}</span><b>${fmt(i.best.e1rm.value, 1)} kg</b><small>${shortDate(i.best.e1rm.date)}</small></li>`).join('')}</ul>` : ''}
    <p class="fine">Se compara la media de tus 3 últimas sesiones con las anteriores (hasta 3), usando el 1RM estimado. Más de un 2 % arriba o abajo cuenta como cambio. Hacen falta 4 sesiones y haber entrenado en los últimos 60 días.</p>`}`;
  $$('[data-f]', root).forEach(b => b.onclick = () => { filter = filter === b.dataset.f ? 'all' : b.dataset.f; progressView(root); });
}
