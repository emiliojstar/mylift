import * as db from './db.js';
import { sessions, records, trend, e1rm, parseNum, isoDate, monthsAgo, newRecord, suggest, loadStep, repRange, stalled, normalOnly } from './logic.js';
import { $, $$, esc, fmt, signed, ago, shortDate, setText, tag, muscleColor, toast, sheet, confirmSheet, celebrate, TROPHY } from './ui.js';
import { lineChart } from './charts.js';
import { exerciseForm } from './exercise-form.js';
import { getDay, setDay } from './day.js';

let current = { id: null, date: isoDate(), tab: 'log', period: 'all', metric: 'maxWeight', cmp: [] };

const draftKey = () => `draft:${current.id}:${current.date}`;
// Borrador de lo escrito y aún no guardado: v = valores, n = filas pendientes (null = las de la última sesión).
const readDraft = () => {
  try { const d = JSON.parse(localStorage.getItem(draftKey())); if (Array.isArray(d?.v)) return d; } catch {}
  return { v: [], n: null };
};
const writeDraft = (v, n = readDraft().n) => {
  try { v.length || n !== null ? localStorage.setItem(draftKey(), JSON.stringify({ v, n })) : localStorage.removeItem(draftKey()); } catch {}
};

export function exerciseView(root, id) {
  const ex = db.data.exercises.get(id);
  if (!ex || ex.deleted) { location.hash = '#/'; return; }
  if (current.id !== id) current = { id, date: getDay(), tab: 'log', period: 'all', metric: 'maxWeight', cmp: [] };
  const list = sessions(db.all('sets').filter(s => s.exerciseId === id));
  const best = records(list);
  root.innerHTML = `<header class="top ex-top" style="--c:${muscleColor(ex.muscle)}">
      <a href="#/" class="back" aria-label="Volver">‹</a>
      <div><h1>${esc(ex.name)}</h1>${tag(ex.muscle)}</div>
      <button class="more" aria-label="Opciones del ejercicio">⋯</button>
    </header>
    ${ex.note ? `<p class="ex-note">${esc(ex.note)}</p>` : ''}
    <nav class="seg" aria-label="Secciones del ejercicio">
      ${[['log', 'Registrar'], ['history', 'Historial'], ['chart', 'Progreso']].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${current.tab === k}">${n}</button>`).join('')}
    </nav>
    <section class="panel"></section>`;
  const panel = $('.panel', root);
  const again = () => exerciseView(root, id);
  $$('[data-tab]', root).forEach(b => b.onclick = () => { current.tab = b.dataset.tab; again(); });
  $('.more', root).onclick = () => options(ex, again);
  ({ log: logPanel, history: historyPanel, chart: chartPanel })[current.tab](panel, ex, list, best, again);
}

function options(ex, again) {
  const d = sheet(`<h2>${esc(ex.name)}</h2>
    <button class="btn" data-edit>Editar nombre, músculo o nota</button>
    <button class="btn" data-prog>Ajustar progresión (repeticiones y salto de peso)</button>
    <button class="btn" data-fav>${ex.favorite ? 'Quitar de fijados' : 'Fijar arriba'}</button>
    <button class="btn danger" data-del>Eliminar ejercicio</button>
    <button class="btn ghost" data-close>Cancelar</button>`);
  $('[data-edit]', d).onclick = () => { d.close(); exerciseForm(ex); };
  $('[data-prog]', d).onclick = () => { d.close(); progressionForm(ex, again); };
  $('[data-fav]', d).onclick = async () => { await db.save('exercises', { ...ex, favorite: !ex.favorite }); d.close(); again(); };
  $('[data-del]', d).onclick = async () => {
    d.close();
    if (!await confirmSheet(`¿Eliminar «${ex.name}»?`, 'Desaparece de tu lista. Podrás recuperarlo con su historial desde Datos.', 'Eliminar')) return;
    await db.remove('exercises', ex.id);
    location.hash = '#/';
  };
}

function logPanel(panel, ex, list, best, again) {
  const date = current.date;
  const session = list.find(s => s.date === date);
  const saved = session?.sets || [];
  const prev = list.filter(s => s.date < date).at(-1);
  const draft = readDraft();
  // Filas pendientes: las de la última sesión que aún no has hecho; como mínimo una al empezar.
  const planned = draft.n ?? Math.max(draft.v.length, prev ? prev.sets.length - saved.length : 0, saved.length ? 0 : 1);
  const pending = Array.from({ length: planned }, (_, i) => {
    const ref = prev?.sets[saved.length + i] || saved.at(-1) || prev?.sets.at(-1);
    return { weight: draft.v[i]?.weight ?? (ref ? fmtInput(ref.weight) : ''), reps: draft.v[i]?.reps ?? (ref ? String(ref.reps) : ''), drop: !!draft.v[i]?.drop, touched: draft.v[i] != null };
  });
  const sug = saved.length ? null : suggest(list.filter(s => s.date < date), ex, date);
  const kgStep = loadStep(list, ex);
  const stall = saved.length || sug?.kind === 'up' ? null : stalled(list.filter(s => s.date < date), date);
  const noteId = `${ex.id}|${date}`;
  const note = db.data.notes.get(noteId);

  const stepper = (name, value, label) => `<div class="stepper">
      <button type="button" data-step="-1" aria-label="Menos ${label}">−</button>
      <input inputmode="${name === 'weight' ? 'decimal' : 'numeric'}" name="${name}" value="${esc(value)}" aria-label="${label}" placeholder="–" autocomplete="off">
      <button type="button" data-step="1" aria-label="Más ${label}">+</button></div>`;
  const prIds = new Set([best.weight?.id, best.e1rm?.id].filter(Boolean));
  const line = (n, w, r, attrs, check, pr, drop) => `<li class="set" ${attrs}><button type="button" class="mark" data-dropset aria-pressed="${!!drop}" aria-label="Serie ${n} en dropset">${pr ? `<span class="n pr" role="img" aria-label="Récord">${TROPHY}</span>` : `<span class="n">${n}</span>`}${DROP}</button>${stepper('weight', w, 'kilos')}${stepper('reps', r, 'repeticiones')}${check}</li>`;

  panel.innerHTML = `
    <div class="last">${prev ? `<h2>Última sesión <span>${ago(prev.date)}</span></h2>
      <ol>${prev.sets.map(s => `<li>${s.weight ? `<b>${fmt(s.weight)}</b> kg × <b>${s.reps}</b>` : `<b>${s.reps}</b> reps`}${s.drop ? DROP : ''}</li>`).join('')}</ol>`
      : '<h2>Primera vez con este ejercicio</h2>'}
      ${prev && db.data.notes.get(`${ex.id}|${prev.date}`)?.text ? `<p>${esc(db.data.notes.get(`${ex.id}|${prev.date}`).text)}</p>` : ''}
      ${best.weight ? `<dl><div><dt><span class="tro">${TROPHY}</span>Mejor marca</dt><dd>${setText(best.weight)}</dd></div>
        ${best.e1rm ? `<div><dt>1RM estimado</dt><dd>${fmt(best.e1rm.value, 1)} kg</dd></div>` : ''}
        <div><dt>Evolución</dt><dd>${trendText(trend(list))}</dd></div></dl>` : ''}
    </div>
    ${stall ? `<div class="stall" role="note"><b>${stall.sessions} sesiones sin mejorar</b>
      <p>Llevas ${stall.weeks} semanas igual. Prueba hoy con un 10 % menos de peso y buena técnica, o cambia el rango de repeticiones unas semanas. Revisa también sueño y comida.</p></div>` : ''}
    ${sug ? `<div class="suggest" data-kind="${sug.kind}"><div><small>Sugerencia para ${date === isoDate() ? 'hoy' : 'esta sesión'}</small>
      <b>${fmt(sug.weight)} kg × ${sug.reps}</b></div><button class="link" data-use>Usar</button><p>${esc(sug.reason)}</p></div>` : ''}
    <div class="session-head"><h2>${date === isoDate() ? 'Hoy' : 'Sesión del ' + shortDate(date)}</h2>
      <label class="datepick">Cambiar fecha<input type="date" value="${date}" max="${isoDate()}"></label></div>
    <div class="set-head" aria-hidden="true"><span></span><span>Kilos</span><span>Repeticiones</span><span></span></div>
    <ul class="sets">
      ${saved.map((s, i) => line(i + 1, fmtInput(s.weight), s.reps, `data-id="${esc(s.id)}"`,
        `<button class="check on" data-remove aria-label="Serie guardada. Eliminar serie ${i + 1}">✓</button>`, prIds.has(s.id), s.drop)).join('')}
      ${pending.map((p, i) => line(saved.length + i + 1, p.weight, p.reps, `data-pending="${i}"${p.touched ? ' data-touched' : ''}`,
        `<button class="check" data-save aria-label="Guardar serie ${saved.length + i + 1}">✓</button>`, false, p.drop)).join('')}
    </ul>
    <p class="fine">Toca ${DROP} en las series que hagas en dropset (sin descanso). No cuentan para la sugerencia ni para la evolución.</p>
    <div class="row-actions"><button class="btn ghost" data-add>Añadir serie</button>
      ${pending.length > (saved.length ? 0 : 1) ? '<button class="link" data-drop>Quitar pendiente</button>' : ''}</div>
    <label class="note">Nota de la sesión<textarea rows="2" placeholder="Sensaciones, ajustes…">${esc(note?.text || '')}</textarea></label>`;

  const isDrop = li => $('[data-dropset]', li).getAttribute('aria-pressed') === 'true';
  const values = li => ({ weight: $('[name=weight]', li).value, reps: $('[name=reps]', li).value, ...(isDrop(li) && { drop: true }) });
  const read = li => {
    const v = values(li);
    const weight = v.weight.trim() === '' ? 0 : parseNum(v.weight), reps = parseNum(v.reps);
    return weight === null || weight > 1000 || !Number.isInteger(reps) || reps < 1 || reps > 1000 ? null : { weight, reps };
  };
  const rows = () => $$('[data-pending]', panel);
  const storeDraft = () => {
    const all = rows();
    const lastTouched = all.map(li => li.hasAttribute('data-touched')).lastIndexOf(true);
    writeDraft(all.slice(0, lastTouched + 1).map(values));
  };

  async function commit(li) {
    const row = li.dataset.id && db.data.sets.get(li.dataset.id);
    const v = read(li);
    li.classList.toggle('invalid', !v);
    if (!v) return toast('Revisa los kilos y las repeticiones');
    if (row) { if (v.weight !== row.weight || v.reps !== row.reps) await db.save('sets', { ...row, ...v }); return; }
    const before = records(sessions(db.all('sets').filter(s => s.exerciseId === ex.id)));
    const order = saved.length ? Math.max(...saved.map(s => s.order)) + 1 : 0;
    await db.save('sets', { exerciseId: ex.id, date, order, ...v, ...(isDrop(li) && { drop: true }) });
    // La fila guardada sale del borrador; las demás conservan lo que hubieras escrito.
    const d = readDraft(), index = rows().indexOf(li);
    d.v.splice(index, 1);
    writeDraft(d.v, d.n === null ? null : d.n > 1 ? d.n - 1 : null);
    navigator.vibrate?.(30);
    const rec = newRecord(before, v.weight, v.reps);
    if (rec.any) celebrate(rec.weight && rec.e1rm ? 'Récord de peso y de 1RM' : rec.weight ? 'Récord de peso' : 'Récord de 1RM estimado',
      rec.weight ? `${fmt(v.weight)} kg × ${v.reps}` : `${fmt(e1rm(v.weight, v.reps), 1)} kg estimados`);
    again();
  }

  let busy = false;
  const guard = async fn => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (e) { console.error(e); toast('No se ha podido guardar'); }
    busy = false;
  };

  panel.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const li = b.closest('.set');
    if (b.hasAttribute('data-dropset')) {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      if (li.dataset.id) guard(async () => { await db.save('sets', { ...db.data.sets.get(li.dataset.id), drop: on }); again(); });
      else { li.setAttribute('data-touched', ''); storeDraft(); }
    } else if (b.dataset.step) {
      const input = $('input', b.parentElement);
      const step = input.name === 'weight' ? kgStep : 1;
      const next = Math.max(0, (parseNum(input.value) || 0) + step * Number(b.dataset.step));
      input.value = fmtInput(next);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (b.hasAttribute('data-use')) {
      // Si la última vez bajaste peso entre series, la sugerencia solo es para la primera (la más pesada).
      const pyramid = prev && !prev.sets.every(x => Math.abs(x.weight - prev.maxWeight) < 0.5);
      rows().filter(r => !r.hasAttribute('data-touched')).slice(0, pyramid ? 1 : undefined).forEach(r => {
        $('[name=weight]', r).value = fmtInput(sug.weight);
        $('[name=reps]', r).value = String(sug.reps);
        r.setAttribute('data-touched', '');
      });
      storeDraft();
      again();
    } else if (b.hasAttribute('data-save')) guard(() => commit(li));
    else if (b.hasAttribute('data-remove')) guard(async () => {
      const sid = li.dataset.id;
      await db.remove('sets', sid);
      again();
      toast('Serie eliminada', { label: 'Deshacer', run: async () => { await db.restore('sets', sid); again(); } });
    });
    else if (b.hasAttribute('data-add')) {
      const all = rows().map(values);
      const ref = all.at(-1) || (saved.at(-1) ? { weight: fmtInput(saved.at(-1).weight), reps: String(saved.at(-1).reps) } : { weight: '', reps: '' });
      writeDraft([...all, ref], all.length + 1);
      again();
    } else if (b.hasAttribute('data-drop')) {
      // Quita la última fila pendiente sin tocar lo guardado.
      const left = rows().slice(0, -1).map(values);
      writeDraft(left, left.length);
      again();
    }
  };
  panel.oninput = e => {
    const li = e.target.closest('[data-pending]');
    if (li) { li.setAttribute('data-touched', ''); storeDraft(); }
    if (e.target.matches('textarea')) db.save('notes', { ...db.data.notes.get(noteId), id: noteId, text: e.target.value });
    const done = e.target.closest('[data-id]');
    if (done && read(done)) commit(done).catch(() => toast('No se ha podido guardar'));
  };
  panel.onchange = e => {
    if (e.target.type === 'date') { if (e.target.value) { current.date = e.target.value; setDay(current.date); again(); } return; }
    const li = e.target.closest('.set');
    if (!li) return;
    if (li.dataset.id) commit(li).catch(() => toast('No se ha podido guardar'));
    else { li.setAttribute('data-touched', ''); storeDraft(); }
  };
  panel.onfocusin = e => { if (e.target.matches('.stepper input')) e.target.select(); };
}

const DROP = '<svg class="drop" viewBox="0 0 16 16" aria-label="dropset" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l5 4 5-4M3 9l5 4 5-4"/></svg>';
const fmtInput = n => String(Math.round(n * 100) / 100).replace('.', ',');
export const trendText = t => t.status === 'up' ? `<span class="up">▲ ${signed(t.pct)} %</span>`
  : t.status === 'down' ? `<span class="down">▼ ${signed(t.pct)} %</span>`
  : t.status === 'flat' ? '<span class="flat">Estable</span>'
  : t.status === 'inactive' ? 'Sin entrenar' : 'Faltan datos';

function historyPanel(panel, ex, list, best, again) {
  if (!list.length) { panel.innerHTML = '<p class="empty">Aquí aparecerá cada sesión que apuntes.</p>'; return; }
  const opt = d => list.slice().reverse().map(s => `<option value="${s.date}" ${s.date === d ? 'selected' : ''}>${shortDate(s.date)}</option>`).join('');
  const [a, b] = [current.cmp[0] || list.at(-2)?.date, current.cmp[1] || list.at(-1).date];
  panel.innerHTML = `${list.length > 1 ? `<details class="compare" ${current.cmp.length ? 'open' : ''}><summary>Comparar dos sesiones</summary>
      <div class="cmp-pick"><select aria-label="Primera sesión">${opt(a)}</select><select aria-label="Segunda sesión">${opt(b)}</select></div><div class="cmp-out"></div></details>` : ''}
    <ul class="history">${list.slice().reverse().map(s => `<li>
      <button data-date="${s.date}"><span class="h-date">${shortDate(s.date)}</span><span class="h-sets">${s.sets.map(setText).join('  ')}</span>
      ${db.data.notes.get(`${ex.id}|${s.date}`)?.text ? `<span class="h-note">${esc(db.data.notes.get(`${ex.id}|${s.date}`).text)}</span>` : ''}</button></li>`).join('')}</ul>
    <p class="fine">Toca una sesión para corregirla.</p>`;
  $$('[data-date]', panel).forEach(x => x.onclick = () => { current.date = x.dataset.date; setDay(current.date); current.tab = 'log'; again(); });
  const selects = $$('select', panel);
  if (!selects.length) return;
  const compare = () => {
    const [x, y] = selects.map(s => list.find(l => l.date === s.value));
    const rows = [['Peso máximo', 'maxWeight', 'kg'], ['1RM estimado', 'e1rm', 'kg'], ['Repeticiones totales', 'totalReps', ''], ['Series', 'count', ''], ['Volumen', 'volume', 'kg']];
    const val = (s, k) => k === 'count' ? s.sets.length : s[k];
    $('.cmp-out', panel).innerHTML = `<table>${rows.map(([n, k, u]) => `<tr><th>${n}</th><td>${fmt(val(x, k), 1)}</td><td>${fmt(val(y, k), 1)}</td><td class="${val(y, k) > val(x, k) ? 'up' : val(y, k) < val(x, k) ? 'down' : ''}">${signed(val(y, k) - val(x, k))} ${u}</td></tr>`).join('')}</table>`;
  };
  selects.forEach(s => s.onchange = () => { current.cmp = selects.map(x => x.value); compare(); });
  compare();
}

export const PERIODS = [['1', '1 mes'], ['3', '3 meses'], ['6', '6 meses'], ['12', '1 año'], ['all', 'Todo']];
export const inPeriod = (list, p) => p === 'all' ? list : list.filter(s => s.date >= monthsAgo(Number(p)));

function chartPanel(panel, ex, list, best, again) {
  if (!list.length) { panel.innerHTML = '<p class="empty">Apunta tu primera sesión para ver la gráfica.</p>'; return; }
  const metrics = { maxWeight: ['Peso', 'kg'], maxReps: ['Reps', 'reps'], totalReps: ['Reps totales', 'reps'], e1rm: ['1RM est.', 'kg'] };
  const [, unit] = metrics[current.metric];
  const points = inPeriod(current.metric === 'totalReps' ? list : normalOnly(list), current.period).map(s => ({ date: s.date, value: s[current.metric] })).filter(p => current.metric !== 'e1rm' || p.value > 0);
  const rec = (title, value, date) => `<li><span>${title}</span><b>${value}</b><small>${shortDate(date)}</small></li>`;
  panel.innerHTML = `
    <div class="pills" role="group" aria-label="Qué medir">${Object.entries(metrics).map(([k, [n]]) => `<button data-metric="${k}" aria-pressed="${current.metric === k}">${n}</button>`).join('')}</div>
    <div class="chart"></div>
    <div class="pills small" role="group" aria-label="Periodo">${PERIODS.map(([k, n]) => `<button data-period="${k}" aria-pressed="${current.period === k}">${n}</button>`).join('')}</div>
    <p class="fine">${current.metric === 'e1rm' ? 'Estimación con la fórmula de Epley: peso × (1 + reps ÷ 30). Solo series de 12 repeticiones o menos.' : current.metric === 'maxWeight' ? 'Peso más alto de cada sesión.' : current.metric === 'maxReps' ? 'La serie con más repeticiones de cada sesión.' : 'Suma de repeticiones de cada sesión.'}</p>
    <h2>Récords personales</h2>
    <ul class="records">
      ${rec('Más peso', setText(best.weight), best.weight.date)}
      ${best.e1rm ? rec('1RM estimado', fmt(best.e1rm.value, 1) + ' kg', best.e1rm.date) : ''}
      ${rec('Más repeticiones', setText(best.reps), best.reps.date)}
      ${best.volume ? rec('Más volumen en un día', fmt(best.volume.value, 0) + ' kg', best.volume.date) : ''}
    </ul>`;
  lineChart($('.chart', panel), points, { unit, color: muscleColor(ex.muscle) });
  $$('[data-metric]', panel).forEach(b => b.onclick = () => { current.metric = b.dataset.metric; again(); });
  $$('[data-period]', panel).forEach(b => b.onclick = () => { current.period = b.dataset.period; again(); });
}

export const resetExercise = () => { current.id = null; };

// Ajuste fino de la progresión de un ejercicio. Vacío = automático.
function progressionForm(ex, again) {
  const [lo, hi] = repRange({ name: ex.name }), step = loadStep([], { name: ex.name });
  const d = sheet(`<form><h2>Progresión</h2>
    <p class="muted">Al llegar al tope de repeticiones en casi todas las series, la app te sugiere subir peso. Deja vacío lo que quieras que decida sola.</p>
    <label>Repeticiones mínimas<input name="repMin" inputmode="numeric" placeholder="${lo}" value="${ex.repMin || ''}"></label>
    <label>Repeticiones máximas (tope)<input name="repMax" inputmode="numeric" placeholder="${hi}" value="${ex.repMax || ''}"></label>
    <label>Salto de peso en kg (botones + y −)<input name="step" inputmode="decimal" placeholder="según tu historial (${String(step).replace('.', ',')})" value="${ex.step ? String(ex.step).replace('.', ',') : ''}"></label>
    <p class="error" role="alert"></p>
    <button class="btn primary">Guardar</button><button type="button" class="btn ghost" data-close>Cancelar</button></form>`);
  const f = $('form', d);
  f.onsubmit = async e => {
    e.preventDefault();
    const whole = n => f.elements[n].value.trim() === '' ? undefined : Number(f.elements[n].value);
    const repMin = whole('repMin'), repMax = whole('repMax'), raw = f.elements.step.value.trim();
    const step = raw === '' ? undefined : parseNum(raw);
    const bad = [repMin, repMax].some(n => n !== undefined && !(Number.isInteger(n) && n >= 1 && n <= 100));
    const error = $('.error', d);
    if (bad || (repMin === undefined) !== (repMax === undefined)) return error.textContent = 'Pon las dos repeticiones (números enteros) o deja ambas vacías.';
    if (repMin > repMax) return error.textContent = 'El mínimo no puede superar al tope.';
    if (step !== undefined && !(step >= 0.1 && step <= 50)) return error.textContent = 'El salto debe estar entre 0,1 y 50 kg.';
    await db.save('exercises', { ...db.data.exercises.get(ex.id), repMin, repMax, step });
    d.close(); toast('Progresión guardada'); again();
  };
}
