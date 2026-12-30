import * as db from './db.js';
import { isoDate, daysBetween } from './logic.js';
import { $, $$, esc, toast, confirmSheet, ago } from './ui.js';

async function deliver(name, text, type) {
  const file = new File([text], name, { type });
  // En iPhone, la hoja de compartir permite guardar en Archivos o iCloud Drive.
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch { return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export function csv() {
  // La comilla inicial evita que Excel interprete un texto como fórmula.
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const rows = db.all('sets').filter(s => !db.data.exercises.get(s.exerciseId)?.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map(s => { const e = db.data.exercises.get(s.exerciseId); return [s.date, q(e?.name), q(e?.muscle), s.weight, s.reps, q(db.data.notes.get(`${s.exerciseId}|${s.date}`)?.text)].join(','); });
  return '﻿Fecha,Ejercicio,Grupo,Peso (kg),Repeticiones,Nota de la sesión\n' + rows.join('\n');
}

export function settingsView(root) {
  const last = localStorage.getItem('lastBackup');
  const sets = db.all('sets').length;
  const deleted = [...db.data.exercises.values()].filter(e => e.deleted);
  const stale = sets && (!last || daysBetween(last, isoDate()) > 7);
  root.innerHTML = `<header class="top"><h1>Datos</h1></header>
    <p>Tienes <b>${db.all('exercises').length}</b> ejercicios, <b>${sets}</b> series y <b>${db.all('body').length}</b> registros corporales guardados en este dispositivo${db.all('health').length ? `, y <b>${db.all('health').length}</b> días de salud` : ''}.</p>
    <h2>Copia de seguridad</h2>
    <p class="${stale ? 'warn' : 'muted'}">${last ? `Última copia: ${ago(last)}.` : 'Todavía no has hecho ninguna copia.'} Si borras la app del iPhone, se borran sus datos.</p>
    <p class="fine">Se guarda siempre como <b>mylift-copia.json</b>. Elige <b>Guardar en Archivos</b>, entra en tu carpeta de Google Drive y pulsa <b>Reemplazar</b>: así queda una sola copia, sin acumular archivos.</p>
    <button class="btn primary" data-export>Hacer copia ahora</button>
    <label class="btn file">Importar copia<input type="file" accept=".json,application/json"></label>
    <button class="btn ghost" data-csv>Exportar entrenamientos en CSV</button>
    <p class="fine">Importar añade lo que falte y actualiza lo que sea más reciente. No duplica ni borra lo que ya tienes.</p>
    ${deleted.length ? `<h2>Ejercicios eliminados</h2><ul class="trash">${deleted.map(e => `<li><span>${esc(e.name)}</span><button class="link" data-restore="${esc(e.id)}">Recuperar</button></li>`).join('')}</ul>` : ''}`;

  $('[data-export]', root).onclick = async () => {
    if (await deliver('mylift-copia.json', JSON.stringify(db.snapshot()), 'application/json')) {
      localStorage.setItem('lastBackup', isoDate());
      settingsView(root);
    }
  };
  $('[data-csv]', root).onclick = () => deliver(`mylift-entrenamientos-${isoDate()}.csv`, csv(), 'text/csv');
  $('input[type=file]', root).onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      let backup;
      try { backup = JSON.parse(await file.text()); }
      catch { throw new Error('No se puede leer el archivo. Elige una copia .json de MY LIFT.'); }
      const n = [backup?.exercises, backup?.sets, backup?.body].map(a => a?.length || 0);
      if (!await confirmSheet('Importar copia', `Contiene ${n[0]} ejercicios, ${n[1]} series y ${n[2]} registros corporales (incluidos los eliminados).`, 'Importar')) return;
      const r = await db.merge(backup);
      settingsView(root);
      toast(`${r.added} nuevos, ${r.updated} actualizados`);
    } catch (err) { toast(err.message); }
  };
  $$('[data-restore]', root).forEach(b => b.onclick = async () => {
    const ex = db.data.exercises.get(b.dataset.restore);
    if (db.all('exercises').some(x => x.name.toLowerCase() === ex.name.toLowerCase()))
      return toast('Ya tienes otro ejercicio con ese nombre. Cámbiale el nombre antes.');
    await db.restore('exercises', ex.id);
    settingsView(root);
  });
}
