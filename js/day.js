// Diario: un día cada vez, con tira semanal para moverse por el historial.
import * as db from './db.js';
import { MUSCLES, isoDate, toDate, sessions } from './logic.js';
import { $, $$, esc, shortDate, setText, muscleColor, muscleName } from './ui.js';
import { exerciseForm } from './exercise-form.js';
import { standaloneHint } from './train.js';

let selected = isoDate();
export const getDay = () => selected;
export const setDay = d => { selected = d > isoDate() ? isoDate() : d; };

export const addDays = (iso, n) => { const d = toDate(iso); d.setDate(d.getDate() + n); return isoDate(d); };
export const weekOf = iso => {
  const monday = addDays(iso, -((toDate(iso).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

const longDate = iso => toDate(iso).toLocaleDateString('es-ES', {
  weekday: 'long', day: 'numeric', month: 'long', ...(iso.slice(0, 4) !== isoDate().slice(0, 4) && { year: 'numeric' })
});
const title = iso => iso === isoDate() ? 'Hoy' : iso === addDays(isoDate(), -1) ? 'Ayer'
  : toDate(iso).toLocaleDateString('es-ES', { weekday: 'long' });

export function dayView(root) {
  const exercises = db.all('exercises');
  const byId = new Map(exercises.map(e => [e.id, e]));
  if (!exercises.length) {
    root.innerHTML = `<header class="top"><h1>MY LIFT</h1></header>
      <section class="welcome"><h2>Tu cuaderno está en blanco</h2>
      <p>Crea tu primer ejercicio, o ve a Datos para importar tu copia.</p>
      <button class="btn primary" data-new>Crear ejercicio</button>
      ${standaloneHint()}</section>`;
    $('[data-new]', root).onclick = () => exerciseForm();
    return;
  }

  const sets = db.all('sets').filter(s => byId.has(s.exerciseId));
  const days = new Map();
  for (const s of sets) {
    if (!days.has(s.date)) days.set(s.date, []);
    days.get(s.date).push(s);
  }
  const today = isoDate();
  const week = weekOf(selected);
  // Ejercicios del día, en el orden en que los hiciste.
  const byEx = new Map();
  for (const s of (days.get(selected) || []).slice().sort((a, b) => a.createdAt - b.createdAt)) {
    if (!byEx.has(s.exerciseId)) byEx.set(s.exerciseId, []);
    byEx.get(s.exerciseId).push(s);
  }
  const count = (days.get(selected) || []).length;
  const before = [...days.keys()].filter(d => d < selected).sort().at(-1);
  const after = [...days.keys()].filter(d => d > selected).sort()[0];

  const dayButton = d => {
    const muscles = [...new Set((days.get(d) || []).map(s => byId.get(s.exerciseId).muscle))];
    const dots = Object.keys(MUSCLES).filter(m => muscles.includes(m)).slice(0, 4).map(m => `<i style="--c:${muscleColor(m)}"></i>`).join('');
    return `<button data-day="${d}" ${d > today ? 'disabled' : ''} aria-pressed="${d === selected}" ${d === today ? 'class="is-today"' : ''}
      aria-label="${longDate(d)}${muscles.length ? ', con entrenamiento' : ''}">
      <span>${'LMXJVSD'[(toDate(d).getDay() + 6) % 7]}</span><b>${toDate(d).getDate()}</b><em>${dots}</em></button>`;
  };

  const card = ([id, list]) => {
    const ex = byId.get(id);
    const ordered = sessions(list)[0].sets;
    return `<li><a class="workout" href="#/ejercicio/${esc(id)}" style="--c:${muscleColor(ex.muscle)}">
      <span class="workout-head"><span class="ex-name">${esc(ex.name)}</span><span class="muscle">${muscleName(ex.muscle)}</span></span>
      <span class="workout-sets">${ordered.map(s => `<span>${setText(s)}</span>`).join('')}</span></a></li>`;
  };

  root.innerHTML = `<header class="top day-top"><div><h1>${title(selected)}</h1><p>${longDate(selected)}</p></div>
      ${selected !== today ? '<button class="today-btn" data-today>Ir a hoy</button>' : ''}</header>
    <div class="week-nav">
      <button data-week="-7" aria-label="Semana anterior">‹</button>
      <label class="datepick">${toDate(week[0]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${shortDate(week[6])}<input type="date" value="${selected}" max="${today}" aria-label="Elegir fecha"></label>
      <button data-week="7" aria-label="Semana siguiente" ${week[6] >= today ? 'disabled' : ''}>›</button>
    </div>
    <div class="week">${week.map(dayButton).join('')}</div>
    <section class="day-zone">
      ${count ? `<h2>${byEx.size} ${byEx.size === 1 ? 'ejercicio' : 'ejercicios'}, ${count} ${count === 1 ? 'serie' : 'series'}</h2><ul>${[...byEx].map(card).join('')}</ul>`
        : `<p class="empty">${selected === today ? 'Todavía no has apuntado nada hoy.' : 'Sin entrenamiento este día.'}</p>`}
      <div class="day-jumps">
        ${before ? `<button class="link" data-day="${before}">‹ Entreno del ${shortDate(before)}</button>` : '<span></span>'}
        ${after ? `<button class="link" data-day="${after}">Entreno del ${shortDate(after)} ›</button>` : ''}
      </div>
    </section>
    <div class="dock"><a class="btn primary" href="#/ejercicios">Añadir ejercicio</a></div>`;

  const go = d => { setDay(d); dayView(root); };
  $$('[data-day]', root).forEach(b => b.onclick = () => go(b.dataset.day));
  $$('[data-week]', root).forEach(b => b.onclick = () => go(addDays(selected, Number(b.dataset.week))));
  $('[data-today]', root)?.addEventListener('click', () => go(today));
  $('input[type=date]', root).onchange = e => e.target.value && go(e.target.value);

  // Deslizar a los lados cambia de día.
  let start = null;
  root.ontouchstart = e => { start = e.touches.length === 1 ? e.touches[0] : null; };
  root.ontouchend = e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX, dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) {
      const next = addDays(selected, dx < 0 ? 1 : -1);
      if (next <= isoDate()) go(next);
    }
  };
}
