import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const set = (date, weight, reps, order = 0) => ({ date, weight, reps, order, createdAt: order });

test('1RM de Epley', () => {
  assert.equal(L.e1rm(100, 1), 100);
  assert.equal(L.e1rm(60, 10), 80);
  assert.equal(L.e1rm(60, 20), 0);
  assert.equal(L.e1rm(0, 10), 0);
});
test('números con coma y entradas no válidas', () => {
  assert.equal(L.parseNum('62,5'), 62.5);
  for (const bad of ['', '-3', '1e3', 'abc', '1,2,3']) assert.equal(L.parseNum(bad), null);
});
test('búsqueda sin tildes y en cualquier orden', () => {
  assert.ok(L.matches('Curl bíceps polea', 'polea biceps'));
  assert.ok(!L.matches('Curl bíceps polea', 'mancuerna'));
});
test('sesiones y récords', () => {
  const s = L.sessions([set('2026-02-01', 65, 9, 1), set('2026-01-01', 60, 12), set('2026-02-01', 65, 10, 0)]);
  assert.deepEqual(s.map(x => x.date), ['2026-01-01', '2026-02-01']);
  assert.deepEqual(s[1].sets.map(x => x.reps), [10, 9]);
  assert.equal(L.records(s).weight.reps, 10);
});
test('tendencias', () => {
  const run = w => L.trend(L.sessions(w.map((kg, i) => set(`2026-12-0${i + 1}`, kg, 8))), '2026-12-16').status;
  assert.equal(run([50, 50, 50, 55, 55, 55]), 'up');
  assert.equal(run([55, 55, 55, 50, 50, 50]), 'down');
  assert.equal(run([50, 50, 50, 50]), 'flat');
  assert.equal(run([50, 50]), 'nodata');
  assert.equal(L.trend(L.sessions([set('2026-01-01', 50, 8)]), '2026-12-16').status, 'inactive');
});
test('fechas y peso corporal', () => {
  assert.equal(L.monthsAgo(1, '2026-03-31'), '2026-02-28');
  const s = L.bodyStats([{ date: '2026-11-16', weight: 80 }, { date: '2026-12-16', weight: 78.5 }], '2026-12-16');
  assert.equal(s.month, -1.5);
  assert.equal(s.m6, null);
});

test('volumen semanal y frecuencia sin contar dos veces', () => {
  const exercises = [{ id: 'a', muscle: 'cuadriceps' }, { id: 'b', muscle: 'gemelos' }, { id: 'c', muscle: 'pecho' }, { id: 'x', muscle: 'pecho', deleted: true }];
  const s = (exerciseId, date, extra) => ({ exerciseId, date, ...extra });
  const rows = L.statRows([s('a', '2026-12-14'), s('a', '2026-12-14'), s('b', '2026-12-14'), s('c', '2026-12-20'),
    s('c', '2026-12-13'), s('c', '2026-12-14', { deleted: true }), s('x', '2026-12-15')], exercises);
  const w = L.weekSets(rows, '2026-12-16');
  assert.deepEqual([w.from, w.to, w.total, w.groups.piernas, w.groups.pecho], ['2026-12-14', '2026-12-20', 4, 3, 1]);
  const f = L.frequency(rows, '2026-12');
  assert.deepEqual([f.total, f.groups.piernas, f.groups.pecho], [3, 1, 2]);
});

test('fuerza relativa usa el peso corporal más cercano', () => {
  const list = L.sessions([set('2026-12-01', 60, 10), set('2026-12-10', 66, 10), set('2026-12-12', 100, 20)]);
  const body = [{ date: '2026-11-28', weight: 75 }, { date: '2026-12-09', weight: 80 }];
  const r = L.relativeStrength(list, body);
  assert.equal(r.length, 2);
  assert.equal(r[0].bw, 75);
  assert.equal(r[1].bw, 80);
  assert.ok(Math.abs(r[1].value - 88 / 80 * 100) < 1e-9);
  assert.equal(L.relativeStrength(list, [{ date: '2026-01-01', weight: 75 }]).length, 0);
});

import { records, newRecord, suggest, repRange, loadStep, weekSummary, parseHealth, mergeHealth } from '../js/logic.js';
const ses = (date, ...pairs) => ({ date, sets: pairs.map(([weight, reps]) => ({ weight, reps })), maxWeight: Math.max(...pairs.map(p => p[0])) });
test('récord: solo con historial previo y solo si supera', () => {
  const before = records([{ date: 'x', sets: [{ weight: 60, reps: 10 }], volume: 600 }]);
  assert.equal(newRecord(before, 62.5, 5).weight, true);
  assert.equal(newRecord(before, 60, 10).any, false);
  assert.equal(newRecord(records([]), 100, 5).any, false);
});
test('progresión: multipower sube 2,5 al llegar al tope', () => {
  const ex = { name: 'Press Banca Plano Multipower' };
  const list = [ses('2026-12-01', [60, 10], [60, 10], [60, 9])];
  const s = suggest(list, ex, '2026-12-08');
  assert.equal(s.kind, 'up'); assert.equal(s.weight, 62.5); assert.equal(s.reps, 6);
});
test('progresión: lateral con mancuernas pide confirmar un salto grande', () => {
  const ex = { name: 'Elevaciones Laterales Mancuerna', step: 2 };
  const first = suggest([ses('2026-12-01', [6, 15], [6, 15], [6, 14])], ex, '2026-12-08');
  assert.equal(first.kind, 'confirm'); assert.equal(first.weight, 6);
  const second = suggest([ses('2026-12-01', [6, 15], [6, 15], [6, 15]), ses('2026-12-08', [6, 15], [6, 15], [6, 15])], ex, '2026-12-15');
  assert.equal(second.kind, 'up'); assert.equal(second.weight, 8);
});
test('progresión: si no llegas al tope, mismo peso y una repetición más', () => {
  const s = suggest([ses('2026-12-01', [80, 8], [80, 7], [80, 6])], { name: 'Press Pecho Basic Fit' }, '2026-12-08');
  assert.equal(s.kind, 'reps'); assert.equal(s.weight, 80); assert.equal(s.reps, 8);
});
test('progresión: usa el siguiente peso que ya has usado y respeta el rango fijado', () => {
  const list = [ses('2026-11-01', [20.3, 8]), ses('2026-12-01', [22.5, 12], [22.5, 12], [22.5, 12])];
  assert.equal(suggest(list, { name: 'Remo Alto Banco Polea', repMin: 8, repMax: 12 }, '2026-12-08').kind, 'confirm');
  const two = [ses('2026-11-01', [22.5, 12], [22.5, 12], [22.5, 12]), ses('2026-12-01', [22.5, 12], [22.5, 12], [22.5, 12])];
  assert.equal(suggest(two, { name: 'Remo Alto Banco Polea', repMin: 8, repMax: 12 }, '2026-12-08').weight, 24.8);
  assert.equal(loadStep([], { step: 1 }), 1);
  assert.deepEqual(repRange({ name: 'Curl Alterno' }), [10, 15]);
  assert.deepEqual(repRange({ name: 'Curl Alterno', repMin: 6, repMax: 8 }), [6, 8]);
  assert.equal(suggest([], {}), null);
  assert.equal(suggest([ses('2026-12-01', [0, 8])], {}), null);
  assert.equal(suggest([ses('2026-10-01', [60, 12])], { name: 'Press' }, '2026-12-08').kind, 'hold');
});
test('resumen semanal: kilos, series, días y récords', () => {
  const ex = [{ id: 'a', name: 'Press', muscle: 'pecho' }, { id: 'b', name: 'Curl', muscle: 'biceps' }];
  const set = (exerciseId, date, weight, reps) => ({ exerciseId, date, weight, reps });
  const sets = [set('a', '2026-12-10', 60, 10), set('a', '2026-12-21', 65, 10), set('a', '2026-12-21', 65, 8), set('b', '2026-12-23', 10, 10), set('b', '2026-12-15', 10, 10)];
  const r = weekSummary(sets, ex, '2026-12-21');
  assert.equal(r.kg, 65 * 10 + 65 * 8 + 100); assert.equal(r.prevKg, 100);
  assert.equal(r.total, 1970); assert.equal(r.series, 3); assert.equal(r.days, 2); assert.equal(r.groups.pecho, 2); assert.equal(r.groups.biceps, 1);
  assert.deepEqual(r.prs, [{ name: 'Press', weight: 65, prev: 60 }]);
  assert.equal(r.top.name, 'Press');
});

import { physique, levelName } from '../js/logic.js';
test('físico: series de la ventana frente a la referencia', () => {
  const rows = [...Array(5).fill({ date: '2026-12-27', group: 'pecho' }), { date: '2026-12-20', group: 'pecho' }, ...Array(12).fill({ date: '2026-12-22', group: 'espalda' })];
  const w = physique(rows, '2026-12-27', 7), m = physique(rows, '2026-12-27', 30);
  assert.equal(w.pecho.series, 5); assert.equal(w.pecho.level, 0.5); assert.equal(w.espalda.level, 1); assert.equal(w.piernas.level, 0);
  assert.equal(m.pecho.series, 6); assert.ok(Math.abs(m.pecho.level - 6 / (10 * 30 / 7)) < 1e-9);
  assert.equal(levelName(0), 'Sin entrenar'); assert.equal(levelName(0.49), 'Flojo'); assert.equal(levelName(0.5), 'Trabajando'); assert.equal(levelName(1), 'Fuerte');
});

test('salud: pasos, pulso y sueño desde el texto del Atajo', () => {
  const r = parseHealth(`#pasos-fecha
2026-12-30T09:00:00+01:00
30 dic 2026, 18:00
#pasos-valor
1.200
800
#pulso-fecha
30/12/2026 10:00
30/12/2026 11:00
#pulso-valor
60 ppm
80
#sueno-inicio
2026-12-29T23:30:00+01:00
2026-12-29T23:30:00+01:00
2026-12-30T03:00:00+01:00
#sueno-fin
2026-12-30T07:30:00+01:00
2026-12-30T03:00:00+01:00
2026-12-30T03:30:00+01:00
#sueno-fase
En la cama
Profundo
Despierto`);
  assert.deepEqual(r.days['2026-12-30'], { steps: 2000, hr: 70, hrMin: 60, hrMax: 80, sleep: 210 });
  assert.deepEqual(r.found, ['pasos', 'pulso', 'sueño']);
  assert.deepEqual(r.problems, []);
});

test('salud: texto ajeno, listas descuadradas y borde de la ventana', () => {
  assert.throws(() => parseHealth('hola'), /Atajo/);
  assert.equal(parseHealth('#pasos-fecha\n2026-12-30\n#pasos-valor\n').problems.length, 1);
  const stored = new Map([['2026-12-17', { id: '2026-12-17', date: '2026-12-17', steps: 9000 }], ['2026-12-30', { id: '2026-12-30', date: '2026-12-30', steps: 100 }]]);
  const rows = mergeHealth(stored, { '2026-12-17': { steps: 50 }, '2026-12-30': { steps: 5000 } }, '2026-12-30');
  assert.deepEqual(rows.map(r => [r.date, r.steps]), [['2026-12-30', 5000]]);
});

test('salud: pasos de iPhone y reloj no se suman', () => {
  const f = '#pasos-fecha\n2026-12-30T09:00\n2026-12-30T10:00\n2026-12-30T09:00\n#pasos-valor\n3000\n2000\n4200\n';
  assert.equal(parseHealth(f + '#pasos-origen\nReloj\nReloj\niPhone').days['2026-12-30'].steps, 5000);
  assert.equal(parseHealth(f).days['2026-12-30'].steps, 9200);
});
