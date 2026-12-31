// Cálculos puros (sin DOM ni base de datos): se prueban aparte.
export const MUSCLES = {
  pecho: ['Pecho', '#ff6b5e'], espalda: ['Espalda', '#4c8dff'], hombros: ['Hombros', '#a579f5'],
  biceps: ['Bíceps', '#ff9838'], triceps: ['Tríceps', '#35c27a'], cuadriceps: ['Cuádriceps', '#f5cc3d'],
  isquios: ['Isquiotibiales', '#2fd0c8'], gluteos: ['Glúteos', '#f472b6'], gemelos: ['Gemelos', '#8aa1b8'],
  abdomen: ['Abdomen', '#a9d93f']
};

export const pad = n => String(n).padStart(2, '0');
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toDate = iso => new Date(iso + 'T12:00:00');
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);

export function monthsAgo(n, from = isoDate()) {
  const d = toDate(from), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return isoDate(d);
}

export const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Todas las palabras deben aparecer, en cualquier orden y sin importar tildes.
export function matches(name, query) {
  const n = norm(name);
  return norm(query).split(/\s+/).every(w => n.includes(w));
}

export function parseNum(text) {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) return null;
  return Number(t);
}

// Epley: peso × (1 + reps / 30). Por encima de 12 repeticiones deja de ser fiable y no se calcula.
export function e1rm(weight, reps) {
  if (!weight || !reps || reps > 12) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

// Agrupa las series de un ejercicio en sesiones (una por día), de la más antigua a la más reciente.
export function sessions(sets) {
  const byDate = new Map();
  for (const s of sets) {
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }
  return [...byDate.keys()].sort().map(date => {
    const list = byDate.get(date).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
    return {
      date, sets: list,
      maxWeight: Math.max(...list.map(s => s.weight)),
      maxReps: Math.max(...list.map(s => s.reps)),
      totalReps: list.reduce((t, s) => t + s.reps, 0),
      volume: list.reduce((t, s) => t + s.weight * s.reps, 0),
      e1rm: Math.max(...list.map(s => e1rm(s.weight, s.reps)))
    };
  });
}

export function records(list) {
  const best = { weight: null, e1rm: null, reps: null, volume: null };
  for (const ses of list) {
    for (const s of ses.sets) {
      const w = best.weight, est = e1rm(s.weight, s.reps);
      if (!w || s.weight > w.weight || (s.weight === w.weight && s.reps > w.reps)) best.weight = { ...s };
      if (est && (!best.e1rm || est > best.e1rm.value)) best.e1rm = { ...s, value: est };
      if (!best.reps || s.reps > best.reps.reps || (s.reps === best.reps.reps && s.weight > best.reps.weight)) best.reps = { ...s };
    }
    if (ses.volume && (!best.volume || ses.volume > best.volume.value)) best.volume = { date: ses.date, value: ses.volume };
  }
  return best;
}

// Compara la media de las 3 últimas sesiones con las (hasta) 3 anteriores. Margen: ±2 %.
export function trend(list, today = isoDate()) {
  if (!list.length) return { status: 'nodata' };
  if (daysBetween(list.at(-1).date, today) > 60) return { status: 'inactive' };
  const useE1rm = list.slice(-6).every(s => s.e1rm > 0);
  const useReps = list.slice(-6).every(s => s.maxWeight === 0);
  const value = s => useReps ? s.maxReps : useE1rm ? s.e1rm : s.maxWeight;
  if (list.length < 4) return { status: 'nodata' };
  const recent = list.slice(-3), before = list.slice(-6, -3);
  const avg = a => a.reduce((t, s) => t + value(s), 0) / a.length;
  const base = avg(before);
  if (!base) return { status: 'nodata' };
  const pct = (avg(recent) / base - 1) * 100;
  return { status: pct > 2 ? 'up' : pct < -2 ? 'down' : 'flat', pct };
}

export function bodyStats(entries, today = isoDate()) {
  const list = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  if (!list.length) return null;
  const current = list.at(-1);
  // Referencia: el registro más cercano a la fecha objetivo, con 15 días de margen como máximo.
  const change = months => {
    const target = monthsAgo(months, today);
    const near = list.filter(e => e !== current && Math.abs(daysBetween(target, e.date)) <= 15)
      .sort((a, b) => Math.abs(daysBetween(target, a.date)) - Math.abs(daysBetween(target, b.date)))[0];
    return near ? current.weight - near.weight : null;
  };
  return {
    list, current, previous: list.at(-2) || null,
    month: change(1), m3: change(3), m6: change(6), m12: change(12),
    max: list.reduce((a, b) => b.weight > a.weight ? b : a),
    min: list.reduce((a, b) => b.weight < a.weight ? b : a)
  };
}

export const addDays = (iso, n) => { const d = toDate(iso); d.setDate(d.getDate() + n); return isoDate(d); };
export const weekOf = iso => {
  const monday = addDays(iso, -((toDate(iso).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

// Grupos para estadísticas: toda la pierna cuenta junta. No cambia lo guardado en cada ejercicio.
export const GROUPS = {
  pecho: ['Pecho', '#ff6b5e', ['pecho']], espalda: ['Espalda', '#4c8dff', ['espalda']],
  hombros: ['Hombros', '#a579f5', ['hombros']], biceps: ['Bíceps', '#ff9838', ['biceps']],
  triceps: ['Tríceps', '#35c27a', ['triceps']], piernas: ['Piernas', '#f5cc3d', ['cuadriceps', 'isquios', 'gluteos', 'gemelos']],
  abdomen: ['Abdomen', '#a9d93f', ['abdomen']]
};
export const groupOf = muscle => Object.keys(GROUPS).find(g => GROUPS[g][2].includes(muscle));

// Base única de las estadísticas: series guardadas de ejercicios que existen, cada una con su grupo.
export function statRows(sets, exercises) {
  const group = new Map(exercises.filter(e => !e.deleted).map(e => [e.id, groupOf(e.muscle)]));
  return sets.filter(s => !s.deleted && group.get(s.exerciseId)).map(s => ({ date: s.date, group: group.get(s.exerciseId) }));
}

const zero = () => Object.fromEntries(Object.keys(GROUPS).map(g => [g, 0]));

// Series por grupo en la semana (lunes a domingo) que contiene la fecha.
export function weekSets(rows, date) {
  const week = weekOf(date), from = week[0], to = week[6], groups = zero();
  let total = 0;
  for (const r of rows) if (r.date >= from && r.date <= to) { groups[r.group]++; total++; }
  return { from, to, total, groups };
}

// Entrenamientos = días distintos. Un grupo cuenta como mucho una vez al día.
// prefix: '2026-12' (mes), '2026' (año) o '' (todo).
export function frequency(rows, prefix = '') {
  const days = new Set(), byGroup = Object.fromEntries(Object.keys(GROUPS).map(g => [g, new Set()]));
  for (const r of rows) if (r.date.startsWith(prefix)) { days.add(r.date); byGroup[r.group].add(r.date); }
  return { total: days.size, groups: Object.fromEntries(Object.entries(byGroup).map(([g, d]) => [g, d.size])) };
}

// Fuerza relativa: 1RM estimado de cada sesión como % del peso corporal más cercano (máx. 15 días).
export function relativeStrength(list, body) {
  const out = [];
  for (const s of list) {
    if (!s.e1rm) continue;
    const near = body.filter(b => Math.abs(daysBetween(s.date, b.date)) <= 15)
      .sort((a, b) => Math.abs(daysBetween(s.date, a.date)) - Math.abs(daysBetween(s.date, b.date)))[0];
    if (near) out.push({ date: s.date, e1rm: s.e1rm, bw: near.weight, value: s.e1rm / near.weight * 100 });
  }
  return out;
}

// ---------- Récords ----------
// ¿Esta serie bate algún récord anterior? Solo cuenta si ya había historial con peso.
export function newRecord(before, weight, reps) {
  const w = !!(before.weight && before.weight.weight > 0 && weight > before.weight.weight);
  const r = !!(before.e1rm && e1rm(weight, reps) > before.e1rm.value + 0.01);
  return { weight: w, e1rm: r, any: w || r };
}

// ---------- Progresión ----------
const ISOLATION = /elevacion|curl|extension|apertura|aductor|abductor|gemelo|abdominal|katana|trasero|predicador|martillo/;
const HEAVY = /press|prensa|remo|jalon|dominada|fondos|hip thrust|sentadilla|muerto/;
// Rango de repeticiones por ejercicio: el que fijes tú o, si no, uno según el tipo.
export function repRange(ex) {
  if (ex?.repMin && ex?.repMax && ex.repMin <= ex.repMax) return [ex.repMin, ex.repMax];
  const n = norm(ex?.name || '');
  if (ISOLATION.test(n)) return [10, 15];
  if (HEAVY.test(n)) return [6, 10];
  return [8, 12];
}

const round1 = n => Math.round(n * 10) / 10;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Salto de peso: el que fijes tú o el que muestran tus pesos reales (mediana de los saltos entre pesos usados).
export function loadStep(list, ex) {
  if (ex?.step > 0) return ex.step;
  const ws = [...new Set(list.slice(-12).flatMap(s => s.sets.map(x => x.weight)).filter(w => w > 0))].sort((a, b) => a - b);
  const jumps = ws.slice(1).map((w, i) => w - ws[i]).filter(d => d >= 0.5);
  if (jumps.length >= 2) return round1(median(jumps));
  const n = norm(ex?.name || '');
  return /mancuerna|alterno|martillo|supino/.test(n) ? 2 : /multi|barra/.test(n) ? 2.5 : /polea|katana/.test(n) ? 2.3 : 5;
}

// Doble progresión: primero repeticiones dentro del rango, y al llegar al tope en la mayoría de series, subir peso.
// Si el salto de peso es grande en proporción (más del 10 %), exige confirmarlo en dos sesiones seguidas.
// Devuelve null si no hay sesión previa o el ejercicio no lleva peso.
export function suggest(list, ex, today = isoDate()) {
  const last = list.at(-1);
  if (!last || !(last.maxWeight > 0)) return null;
  const [lo, hi] = repRange(ex), step = loadStep(list, ex);
  const cur = last.maxWeight;
  const work = last.sets.filter(s => s.weight >= cur * 0.97);
  const reps = work.map(s => s.reps), mid = median(reps);
  const at = (ses, w) => { const k = ses.sets.filter(s => s.weight >= w * 0.97); return k.length && k.filter(s => s.reps >= hi).length >= Math.ceil(k.length * 2 / 3); };
  const ready = at(last, cur);
  const text = `${work.length === 1 ? 'Serie más pesada' : work.length + ' series pesadas'} con ${fmtKg(cur)}: ${reps.join(', ')} reps`;
  if (daysBetween(last.date, today) > 35) return { kind: 'hold', weight: cur, reps: lo, reason: 'Hace tiempo que no lo haces: empieza con el último peso y sin prisa.' };
  if (ready) {
    const used = [...new Set(list.flatMap(s => s.sets.map(x => x.weight)))].filter(w => w > cur + 0.4).sort((a, b) => a - b);
    const next = round1(used.find(w => w - cur <= step * 2.5) ?? cur + step);
    const big = (next - cur) / cur > 0.1;
    const prev = list.at(-2);
    if (big && !(prev && at(prev, cur)))
      return { kind: 'confirm', weight: cur, reps: hi, reason: `${text}. El salto a ${fmtKg(next)} es grande: repite el tope una sesión más y sube.` };
    return { kind: 'up', weight: next, reps: lo, reason: `${text}. Has llegado al tope (${hi}): sube a ${fmtKg(next)} y vuelve a empezar desde ${lo}.` };
  }
  if (mid < lo) return { kind: 'hold', weight: cur, reps: lo, reason: `${text}. Aún por debajo del rango (${lo}–${hi}): mantén el peso hasta llegar a ${lo}.` };
  const target = Math.min(hi, Math.round(mid) + 1);
  return { kind: 'reps', weight: cur, reps: target, reason: `${text}. Mismo peso, intenta ${target} reps (tope ${hi}).` };
}
const fmtKg = n => `${String(round1(n)).replace('.', ',')} kg`;

// ---------- Resumen semanal ----------
export function weekSummary(sets, exercises, from) {
  const to = addDays(from, 6), live = new Map(exercises.filter(e => !e.deleted).map(e => [e.id, e]));
  const all = sets.filter(s => !s.deleted && live.has(s.exerciseId));
  const kg = (a, b) => Math.round(all.filter(s => s.date >= a && s.date <= b).reduce((t, s) => t + s.weight * s.reps, 0));
  const week = all.filter(s => s.date >= from && s.date <= to);
  const groups = zero();
  for (const s of week) groups[groupOf(live.get(s.exerciseId).muscle)]++;
  const byEx = new Map();
  for (const s of week) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) || []), s]);
  const prs = [], vol = [];
  for (const [id, list] of byEx) {
    const max = Math.max(...list.map(s => s.weight));
    const before = all.filter(s => s.exerciseId === id && s.date < from).map(s => s.weight);
    const prev = before.length ? Math.max(...before) : 0;
    if (prev > 0 && max > prev) prs.push({ name: live.get(id).name, weight: max, prev });
    vol.push({ name: live.get(id).name, kg: list.reduce((t, s) => t + s.weight * s.reps, 0) });
  }
  prs.sort((a, b) => b.weight / b.prev - a.weight / a.prev);
  return {
    from, to, kg: kg(from, to), total: kg('0000-01-01', to), prevKg: kg(addDays(from, -7), addDays(from, -1)), series: week.length,
    days: new Set(week.map(s => s.date)).size, groups, prs, top: vol.sort((a, b) => b.kg - a.kg)[0] || null
  };
}

// ---------- Físico (muñeco) ----------
// Series de referencia por grupo y semana. Las piernas suman cuatro músculos, por eso piden más.
export const TARGETS = { pecho: 10, espalda: 10, hombros: 10, biceps: 10, triceps: 10, piernas: 16, abdomen: 10 };
// Nivel de 0 a 1 de cada grupo: series de los últimos `days` días frente a la referencia semanal.
export function physique(rows, today = isoDate(), days = 7) {
  const from = addDays(today, -(days - 1)), weeks = days / 7;
  const out = {};
  for (const g of Object.keys(GROUPS)) out[g] = { series: 0, level: 0 };
  for (const r of rows) if (r.date >= from && r.date <= today) out[r.group].series++;
  for (const g in out) out[g].level = Math.min(1, out[g].series / (TARGETS[g] * weeks));
  return out;
}
export const levelName = l => l === 0 ? 'Sin entrenar' : l < 0.5 ? 'Flojo' : l < 1 ? 'Trabajando' : 'Fuerte';

// ---- Salud: texto que copia el Atajo del iPhone ----
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// Admite ISO 8601, 30/12/2026 8:05 y 30 dic 2026, 8:05. Se toma la hora local tal como viene escrita.
export function healthDate(text) {
  const t = norm(String(text));
  let m, y, mo, d;
  if ((m = t.match(/^(\d{4})-(\d\d)-(\d\d)/))) [, y, mo, d] = m;
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) [, d, mo, y] = m;
  else if ((m = t.match(/^(\d{1,2})(?: de)? ([a-z]{3})[a-z]*\.?(?: de)? (\d{4})/))) { d = m[1]; mo = MONTHS.indexOf(m[2]) + 1; y = m[3]; }
  else return null;
  if (String(y).length === 2) y = '20' + y;
  const time = t.slice(m[0].length).match(/(\d{1,2}):(\d\d)(?::\d\d)?/);
  const date = new Date(+y, mo - 1, +d, time ? +time[1] : 0, time ? +time[2] : 0);
  return date.getMonth() === mo - 1 && date.getDate() === +d ? date : null;
}

const healthNumber = text => {
  let s = String(text).trim().replace(/\s*[^\d.,\s]+.*$/, '').replace(/\s/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  const n = Number(s.replace(',', '.'));
  return s && Number.isFinite(n) && n >= 0 ? n : null;
};

// Devuelve { days: { fecha: {steps, hr, hrMin, hrMax, sleep} }, found: [...], problems: [...] }
export function parseHealth(text) {
  const blocks = {};
  let key = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#')) blocks[key = norm(line.slice(1))] = [];
    else if (key && line) blocks[key].push(line);
  }
  if (!Object.keys(blocks).some(k => /^(pasos|pulso|sueno)-/.test(k)))
    throw new Error('Esto no son datos del Atajo. Ejecuta el Atajo y vuelve a pegar.');

  const c = healthCollector();
  const pairs = (name, label) => {
    const dates = blocks[name + '-fecha'] || [], values = blocks[name + '-valor'] || [];
    if (dates.length !== values.length) { c.problems.push(`${label}: fechas y valores no cuadran`); return []; }
    const list = dates.map((d, i) => [d, values[i], i]).filter(([d, v]) => healthDate(d) && healthNumber(v) !== null);
    if (dates.length && !list.length) c.problems.push(`${label}: no entiendo el formato`);
    return list;
  };

  const steps = pairs('pasos', 'Pasos'), sources = blocks['pasos-origen'] || [];
  const bySource = steps.length && sources.length === (blocks['pasos-fecha'] || []).length;
  if (sources.length && steps.length && !bySource) c.problems.push('Pasos: el origen no cuadra, pueden salir duplicados');
  for (const [d, v, i] of steps) c.steps(d, v, bySource ? sources[i] : '');
  for (const [d, v] of pairs('pulso', 'Pulso')) c.pulse(d, v);

  const [from, to, stage] = ['inicio', 'fin', 'fase'].map(k => blocks['sueno-' + k] || []);
  if (from.length !== to.length || from.length !== stage.length) c.problems.push('Sueño: las listas no cuadran');
  else from.forEach((f, i) => c.sleep(f, to[i], stage[i]));
  return c.result();
}

// Acumula las muestras según llegan, para no guardar cientos de miles en memoria.
export function healthCollector() {
  const stepDays = {}, pulseDays = {}, nights = {}, problems = [];
  let sleepSamples = 0, sleepRead = 0;
  return {
    problems,
    steps(date, value, source = '') {
      const d = healthDate(date), v = healthNumber(value);
      if (!d || v === null) return;
      const s = stepDays[isoDate(d)] ||= {};
      s[source] = (s[source] || 0) + v;
    },
    pulse(date, value) {
      const d = healthDate(date), v = healthNumber(value);
      if (!d || v === null || v < 25 || v > 250) return;
      const p = pulseDays[isoDate(d)] ||= { sum: 0, n: 0, min: v, max: v };
      p.sum += v; p.n++; p.min = Math.min(p.min, v); p.max = Math.max(p.max, v);
    },
    sleep(start, end, stage) {
      sleepSamples++;
      const a = healthDate(start), b = healthDate(end);
      if (!a || !b || b <= a || b - a > 864e5) return;
      sleepRead++;
      if (/cama|bed|despiert|awake/.test(norm(stage))) return;
      // La noche cuenta en el día en que te despiertas (desde las 18:00, en el siguiente).
      const wake = isoDate(b);
      (nights[b.getHours() >= 18 ? addDays(wake, 1) : wake] ||= []).push([a.getTime(), b.getTime()]);
    },
    result() {
      const days = {}, found = [];
      // iPhone y reloj cuentan los mismos pasos: cada día se queda con el origen que más tiene.
      for (const [k, s] of Object.entries(stepDays)) (days[k] ||= {}).steps = Math.round(Math.max(...Object.values(s)));
      if (Object.keys(stepDays).length) found.push('pasos');
      for (const [k, p] of Object.entries(pulseDays))
        Object.assign(days[k] ||= {}, { hr: Math.round(p.sum / p.n), hrMin: Math.round(p.min), hrMax: Math.round(p.max) });
      if (Object.keys(pulseDays).length) found.push('pulso');
      // Se unen los tramos solapados para no contar dos veces el mismo rato.
      for (const [k, list] of Object.entries(nights)) {
        list.sort((x, y) => x[0] - y[0]);
        let total = 0, end = 0;
        for (const [a, b] of list) if (b > end) { total += b - Math.max(a, end); end = b; }
        (days[k] ||= {}).sleep = Math.round(total / 6e4);
      }
      if (Object.keys(nights).length) found.push('sueño');
      else if (sleepSamples) problems.push(sleepRead ? 'Sueño: solo hay tiempo en la cama o despierto' : 'Sueño: no entiendo el formato');
      return { days, found, problems };
    }
  };
}

// Junta lo importado con lo guardado. En el borde de la ventana de 14 días el dato llega recortado: manda el guardado.
export function mergeHealth(stored, incoming, today = isoDate(), complete = false) {
  // Una exportación completa no llega recortada: manda siempre.
  const edge = complete ? '' : addDays(today, -13);
  return Object.entries(incoming).map(([date, v]) => {
    const old = stored.get(date);
    const row = { ...old, id: date, date, ...(old && date <= edge ? { ...v, ...old } : v) };
    return { row, changed: !old || Object.keys(v).some(k => old[k] !== row[k]) };
  }).filter(x => x.changed).map(x => x.row);
}
