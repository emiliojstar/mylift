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
