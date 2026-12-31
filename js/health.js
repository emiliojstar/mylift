// Salud: pasos, sueño y pulso del reloj, pegados desde un Atajo del iPhone. Todo se queda en el dispositivo.
import * as db from './db.js';
import { readHealthFile } from './healthfile.js';
import { parseHealth, mergeHealth, addDays, isoDate } from './logic.js';
import { $, $$, esc, fmt, shortDate, sheet, toast } from './ui.js';
import { lineChart } from './charts.js';

let span = 7;
const hm = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
const METRICS = [
  { key: 'steps', title: 'Pasos', unit: 'pasos', color: '#35c27a', show: v => fmt(v, 0), plot: v => v },
  { key: 'sleep', title: 'Sueño', unit: 'horas', color: '#a579f5', show: hm, plot: v => v / 60 },
  { key: 'hr', title: 'Pulso medio', unit: 'ppm', color: '#ff6b5e', show: v => `${fmt(v, 0)} ppm`, plot: v => v }
];

async function store(result, again, complete) {
  const rows = mergeHealth(db.data.health, result.days, isoDate(), complete);
  try { for (const row of rows) await db.save('health', row); }
  catch { toast('No se han podido guardar los datos'); return false; }
  again();
  toast(result.problems[0] || (!result.found.length ? 'No hay pasos, sueño ni pulso en los datos'
    : `${rows.length ? `${rows.length} ${rows.length === 1 ? 'día actualizado' : 'días actualizados'}` : 'Sin cambios'}: ${result.found.join(', ')}`));
  return true;
}

async function load(text, again) {
  let result;
  try { result = parseHealth(text); } catch (err) { toast(err.message); return false; }
  return store(result, again, false);
}

async function loadFile(file, button, again) {
  button.disabled = true;
  try {
    const result = await readHealthFile(file, { progress: n => { button.textContent = `Leyendo… ${Math.round(n / 1e6)} MB`; } });
    await store(result, again, true);
  } catch (err) {
    console.warn(err);
    toast(err.message);
    again();
  }
}

function manual(again) {
  const d = sheet(`<form><h2>Pegar datos</h2><p class="muted">Mantén pulsado el cuadro y elige Pegar.</p>
    <label>Datos del Atajo<textarea name="text" rows="6"></textarea></label>
    <button class="btn primary">Importar</button><button type="button" class="btn ghost" data-close>Cancelar</button></form>`);
  $('form', d).onsubmit = async e => { e.preventDefault(); if (await load(e.target.elements.text.value, again)) d.close(); };
}

const EXPORT = `<ol>
    <li>Abre antes <b>Nothing X</b> para que el reloj sincronice.</li>
    <li>En <b>Salud</b>, toca tu foto y <b>Exportar todos los datos de salud</b>. Tarda unos minutos.</li>
    <li>Elige <b>Guardar en Archivos</b>.</li>
    <li>Vuelve aquí, pulsa <b>Importar de Salud</b> y elige ese archivo .zip.</li>
  </ol>
  <p class="fine">Se leen los últimos 90 días. El archivo lleva todos tus datos de salud: bórralo de Archivos después de importarlo.</p>`;

const HELP = `<p>Se monta una vez en la app <b>Atajos</b>.</p>
  <ol>
    <li><b>Buscar muestras de salud</b>: Tipo es <b>Pasos</b>; Fecha de inicio en los últimos <b>14 días</b>. No hace falta filtrar por origen.</li>
    <li>Otra igual con tipo <b>Frecuencia cardiaca</b>.</li>
    <li>Otra igual con tipo <b>Sueño</b>.</li>
    <li>Acción <b>Texto</b> con este contenido. Donde pone [ ] se inserta la variable de esa búsqueda y se elige el dato. En las fechas, formato <b>ISO 8601 con hora</b>.
<pre>#pasos-fecha
[Pasos: Fecha de inicio]
#pasos-valor
[Pasos: Valor]
#pasos-origen
[Pasos: Origen]
#pulso-fecha
[Pulso: Fecha de inicio]
#pulso-valor
[Pulso: Valor]
#sueno-inicio
[Sueño: Fecha de inicio]
#sueno-fin
[Sueño: Fecha de finalización]
#sueno-fase
[Sueño: Valor]</pre></li>
    <li>Acción <b>Copiar al portapapeles</b>.</li>
  </ol>
  <p class="fine">Después: ejecuta el Atajo y pulsa <b>Pegar datos del Atajo</b>.</p>`;

export function healthView(root) {
  const again = () => healthView(root);
  const all = db.all('health').sort((a, b) => a.date.localeCompare(b.date));
  const from = addDays(isoDate(), 1 - span);
  const cards = METRICS.map(m => {
    const has = all.filter(r => r[m.key] !== undefined);
    if (!has.length) return `<h2>${m.title}</h2><p class="fine">Todavía no ha llegado este dato.</p>`;
    const last = has.at(-1), period = has.filter(r => r.date >= from);
    const avg = period.length ? period.reduce((a, r) => a + r[m.key], 0) / period.length : null;
    return `<h2>${m.title}</h2>
      <div class="weight-now"><p><b>${esc(m.show(last[m.key]))}</b></p><span>${last.date === isoDate() ? (m.key === 'sleep' ? 'anoche' : 'hoy, hasta la última importación') : shortDate(last.date)}${m.key === 'hr' ? `, entre ${last.hrMin} y ${last.hrMax}` : ''}</span></div>
      <div class="chart" data-chart="${m.key}"></div>
      <p class="fine">${avg === null ? 'Sin datos en este periodo.' : `Media de ${period.length} ${period.length === 1 ? 'día' : 'días'} con datos: ${m.show(Math.round(avg))}.`}</p>`;
  }).join('');
  root.innerHTML = `<header class="top"><h1>Salud</h1></header>
    ${all.length ? `<div class="pills small" role="group" aria-label="Periodo">${[[7, '7 días'], [30, '30 días'], [90, '90 días']].map(([d, n]) => `<button data-span="${d}" aria-pressed="${span === d}">${n}</button>`).join('')}</div>${cards}`
      : '<p class="empty">Aquí verás tus pasos, sueño y pulso del reloj. Se guardan solo en este iPhone.</p>'}
    <details class="howto" ${all.length ? '' : 'open'}><summary>Cómo traer los datos</summary>${EXPORT}</details>
    <details class="howto"><summary>Con un Atajo (avanzado)</summary>${HELP}
      <button class="btn ghost" data-paste>Pegar datos del Atajo</button><button class="btn ghost" data-manual>Pegar a mano</button></details>
    <div class="dock"><label class="btn primary file"><span>Importar de Salud</span><input type="file" accept=".zip,.xml"></label></div>`;
  for (const m of METRICS) {
    const el = $(`[data-chart="${m.key}"]`, root);
    if (el) lineChart(el, all.filter(r => r[m.key] !== undefined && r.date >= from).map(r => ({ date: r.date, value: m.plot(r[m.key]) })), { unit: m.unit, color: m.color });
  }
  $$('[data-span]', root).forEach(b => b.onclick = () => { span = Number(b.dataset.span); again(); });
  $('[data-manual]', root).onclick = () => manual(again);
  const input = $('.dock input', root), label = $('.dock span', root);
  input.onchange = () => { const file = input.files[0]; if (file) loadFile(file, Object.assign(label, { disabled: false }), again); input.value = ''; };
  $('[data-paste]', root).onclick = async () => {
    let text;
    try { text = await navigator.clipboard.readText(); } catch { return manual(again); }
    if (!text?.trim()) return manual(again);
    await load(text, again);
  };
}
