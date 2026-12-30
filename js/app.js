import * as db from './db.js';
import { openDB } from './db.js';
import { isoDate, daysBetween } from './logic.js';
import { $, $$, toast } from './ui.js';
import { trainView, resetSearch } from './train.js';
import { dayView, setDay } from './day.js';
import { exerciseView, resetExercise } from './exercise.js';
import { progressView } from './progress.js';
import { bodyView } from './body.js';
import { healthView } from './health.js';
import { settingsView } from './settings.js';

let day = isoDate();

function route() {
  const [, page = '', id] = location.hash.split('/');
  const root = document.createElement('div');
  root.className = 'view';
  $('#app').replaceChildren(root);
  $$('dialog').forEach(d => d.close());
  if (page !== 'ejercicio') resetExercise();
  // Desde otras secciones, un ejercicio se abre siempre en el día de hoy.
  if (['progreso', 'cuerpo', 'salud', 'datos'].includes(page)) setDay(isoDate());
  if (page !== 'ejercicios') resetSearch();
  const views = { '': dayView, ejercicios: trainView, progreso: progressView, cuerpo: bodyView, salud: healthView, datos: settingsView };
  if (page === 'ejercicio') exerciseView(root, id);
  else (views[page] || dayView)(root);
  $$('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.hash === `#/${page.startsWith('ejercicio') ? '' : page}`));
  document.body.dataset.page = page;
}

addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
addEventListener('refresh', route);
// Si la app queda abierta de un día para otro, pasa sola a la fecha nueva.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && isoDate() !== day) { day = isoDate(); setDay(day); resetExercise(); resetSearch(); route(); }
});

openDB().then(() => {
  route();
  // Recordatorio semanal: una vez al día como máximo y solo si hay datos que perder.
  const last = localStorage.getItem('lastBackup'), today = isoDate();
  if (db.all('sets').length && (!last || daysBetween(last, today) > 7) && localStorage.getItem('backupAsked') !== today) {
    localStorage.setItem('backupAsked', today);
    setTimeout(() => toast('Hace más de una semana de tu última copia', { label: 'Copiar', run: () => { location.hash = '#/datos'; } }), 800);
  }
}).catch(err => {
  console.error(err);
  $('#app').innerHTML = '<p class="empty">No se puede abrir la base de datos. Sal de la navegación privada y vuelve a abrir la app.</p>';
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller)
          toast('Hay una versión nueva', { label: 'Actualizar', run: () => location.reload() });
      });
    });
  }).catch(() => {});
}
