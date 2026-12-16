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
