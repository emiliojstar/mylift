// Salud: pasos, sueño y pulso del reloj, pegados desde un Atajo del iPhone. Todo se queda en el dispositivo.
import * as db from './db.js';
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

async function load(text, again) {
  let result;
  try { result = parseHealth(text); } catch (err) { toast(err.message); return false; }
  const rows = mergeHealth(db.data.health, result.days);
  try { for (const row of rows) await db.save('health', row); }
  catch { toast('No se han podido guardar los datos'); return false; }
  again();
  toast(result.problems[0] || (!result.found.length ? 'El Atajo no ha traído ningún dato'
    : `${rows.length ? `${rows.length} ${rows.length === 1 ? 'día actualizado' : 'días actualizados'}` : 'Sin cambios'}: ${result.found.join(', ')}`));
  return true;
}

function manual(again) {
  const d = sheet(`<form><h2>Pegar datos</h2><p class="muted">Mantén pulsado el cuadro y elige Pegar.</p>
    <label>Datos del Atajo<textarea name="text" rows="6"></textarea></label>
    <button class="btn primary">Importar</button><button type="button" class="btn ghost" data-close>Cancelar</button></form>`);
  $('form', d).onsubmit = async e => { e.preventDefault(); if (await load(e.target.elements.text.value, again)) d.close(); };
}

const HELP = `<p>Se monta una vez en la app <b>Atajos</b>.</p>
  <ol>
    <li><b>Buscar muestras de salud</b>: Tipo es <b>Pasos</b>; Fecha de inicio en los últimos <b>14 días</b>. Si aparece, filtra también Origen = la app del reloj, para no sumar los pasos del iPhone.</li>
    <li>Otra igual con tipo <b>Frecuencia cardiaca</b>.</li>
    <li>Otra igual con tipo <b>Sueño</b>.</li>
    <li>Acción <b>Texto</b> con este contenido. Donde pone [ ] se inserta la variable de esa búsqueda y se elige el dato. En las fechas, formato <b>ISO 8601 con hora</b>.
<pre>#pasos-fecha
[Pasos: Fecha de inicio]
#pasos-valor
[Pasos: Valor]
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
  <p class="fine">Después: ejecuta el Atajo, abre MY LIFT y pulsa <b>Pegar datos del reloj</b>. Abre antes la app del reloj para que sincronice.</p>`;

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
    <details class="howto" ${all.length ? '' : 'open'}><summary>Cómo crear el Atajo</summary>${HELP}</details>
    <button class="btn ghost" data-manual>Pegar a mano</button>
    <div class="dock"><button class="btn primary" data-paste>Pegar datos del reloj</button></div>`;
  for (const m of METRICS) {
    const el = $(`[data-chart="${m.key}"]`, root);
    if (el) lineChart(el, all.filter(r => r[m.key] !== undefined && r.date >= from).map(r => ({ date: r.date, value: m.plot(r[m.key]) })), { unit: m.unit, color: m.color });
  }
  $$('[data-span]', root).forEach(b => b.onclick = () => { span = Number(b.dataset.span); again(); });
  $('[data-manual]', root).onclick = () => manual(again);
  $('[data-paste]', root).onclick = async () => {
    let text;
    try { text = await navigator.clipboard.readText(); } catch { return manual(again); }
    if (!text?.trim()) return manual(again);
    await load(text, again);
  };
}
