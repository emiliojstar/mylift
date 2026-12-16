import * as db from './db.js';
import { MUSCLES, sessions, matches, isoDate, norm } from './logic.js';
import { $, $$, esc, ago, shortDate, setText, muscleColor, muscleName } from './ui.js';
import { exerciseForm } from './exercise-form.js';
import { getDay } from './day.js';

const state = { query: '', muscle: '', sort: localStorage.getItem('sort') || 'recent' };

export function setsByExercise() {
  const map = new Map();
  for (const s of db.all('sets')) {
    if (!map.has(s.exerciseId)) map.set(s.exerciseId, []);
    map.get(s.exerciseId).push(s);
  }
  return map;
}

function row(ex, list) {
  const day = getDay(), last = list.at(-1), onDay = list.find(s => s.date === day);
  const info = last
    ? `<span class="when">${ago(last.date)}</span> ${last.sets.map(setText).join('  ')}`
    : '<span class="when">Sin registros</span>';
  return `<li><a class="ex" href="#/ejercicio/${esc(ex.id)}" style="--c:${muscleColor(ex.muscle)}">
    <span class="ex-main"><span class="ex-name">${ex.favorite ? '<span class="pin" aria-label="Fijado">★</span> ' : ''}${esc(ex.name)}</span>
    <span class="ex-sets">${info}</span></span>
    ${onDay ? `<span class="done">${onDay.sets.length}<small>${onDay.sets.length === 1 ? 'serie' : 'series'}</small></span>` : `<span class="muscle">${muscleName(ex.muscle)}</span>`}
  </a></li>`;
}

// Lista de todos los ejercicios, para añadir uno al día elegido.
export function trainView(root) {
  const exercises = db.all('exercises');
  const bySet = setsByExercise();
  const hist = new Map(exercises.map(e => [e.id, sessions(bySet.get(e.id) || [])]));
  const day = getDay();
  const used = Object.keys(MUSCLES).filter(m => exercises.some(e => e.muscle === m));
  if (!used.includes(state.muscle)) state.muscle = '';
  root.innerHTML = `<header class="top ex-top"><a href="#/" class="back" aria-label="Volver al diario">‹</a><div><h1>Añadir ejercicio</h1><p>Para ${day === isoDate() ? 'hoy' : 'el ' + shortDate(day)}</p></div></header>
    <div class="list-zone"></div>
    <div class="dock">
      <div class="chips" role="group" aria-label="Filtrar por grupo muscular">
        <button data-m="" aria-pressed="${!state.muscle}">Todos</button>
        ${used.map(m => `<button data-m="${m}" aria-pressed="${state.muscle === m}" style="--c:${muscleColor(m)}"><i></i>${muscleName(m)}</button>`).join('')}
      </div>
      <div class="searchbar">
        <input type="search" id="q" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off" enterkeyhint="search" value="${esc(state.query)}">
        <button class="add" data-new aria-label="Crear ejercicio">+</button>
      </div>
    </div>`;

  const zone = $('.list-zone', root);
  const draw = () => {
    const q = state.query.trim();
    const found = exercises.filter(e => (!state.muscle || e.muscle === state.muscle) && (!q || matches(e.name, q)));
    const lastDate = e => hist.get(e.id).at(-1)?.date || '';
    const byName = (a, b) => a.name.localeCompare(b.name, 'es');
    found.sort((a, b) => (!!b.favorite - !!a.favorite) || (state.sort === 'recent' ? lastDate(b).localeCompare(lastDate(a)) : 0) || byName(a, b));
    const items = l => `<ul>${l.map(e => row(e, hist.get(e.id))).join('')}</ul>`;
    const exact = exercises.some(e => norm(e.name) === norm(q));
    zone.innerHTML =
      (found.length ? `<div class="list-head"><h2>${q ? 'Resultados' : 'Ejercicios'}</h2>
        <button class="link" data-sort>${state.sort === 'recent' ? 'Por recientes' : 'Por nombre'}</button></div>${items(found)}` : '') +
      (!found.length ? '<p class="empty">No hay ningún ejercicio con ese nombre.</p>' : '') +
      (q && !exact ? `<button class="btn ghost" data-create>Crear «${esc(q)}»</button>` : '');
    $('[data-sort]', zone)?.addEventListener('click', () => {
      state.sort = state.sort === 'recent' ? 'name' : 'recent';
      localStorage.setItem('sort', state.sort);
      draw();
    });
    $('[data-create]', zone)?.addEventListener('click', () => { exerciseForm({ name: q, muscle: state.muscle }); });
  };
  draw();
  $('#q', root).oninput = e => { state.query = e.target.value; window.scrollTo(0, 0); draw(); };
  $$('.chips button', root).forEach(b => b.onclick = () => {
    state.muscle = b.dataset.m;
    $$('.chips button', root).forEach(x => x.setAttribute('aria-pressed', x === b));
    draw();
  });
  $('[data-new]', root).onclick = () => exerciseForm({ muscle: state.muscle });
}

export const resetSearch = () => { state.query = ''; };

export function standaloneHint() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  if (!ios || navigator.standalone) return '';
  return '<p class="hint"><b>Antes de apuntar nada:</b> en Safari pulsa Compartir y «Añadir a pantalla de inicio», y usa la app desde ese icono. iOS guarda sus datos aparte de los de Safari.</p>';
}
