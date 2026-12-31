// Lee la exportación de la app Salud (.zip o .xml) por trozos: puede ocupar cientos de MB.
import { healthCollector, addDays, isoDate } from './logic.js';

// Localiza el XML principal dentro del zip (export.xml o exportar.xml) sin cargarlo entero.
async function xmlStream(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) return file.stream();
  const bad = () => new Error('No se puede leer el .zip. Vuelve a exportar desde Salud.');
  const tailAt = Math.max(0, file.size - 66000);
  const tail = new DataView(await file.slice(tailAt).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad();
  const size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true);
  if (start === 0xffffffff) throw new Error('La exportación es demasiado grande para leerla aquí.');
  const dir = new DataView(await file.slice(start, start + size).arrayBuffer());
  let best = null;
  for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
    const n = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, n));
    const entry = { name, method: dir.getUint16(p + 10, true), packed: dir.getUint32(p + 20, true), full: dir.getUint32(p + 24, true), at: dir.getUint32(p + 42, true) };
    if (/\.xml$/i.test(name) && !/_cda\.xml$/i.test(name) && (!best || entry.full > best.full)) best = entry;
    p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  if (!best || best.packed === 0xffffffff) throw bad();
  const local = new DataView(await file.slice(best.at, best.at + 30).arrayBuffer());
  const from = best.at + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  const body = file.slice(from, from + best.packed).stream();
  if (best.method === 0) return body;
  if (best.method !== 8) throw bad();
  return body.pipeThrough(new DecompressionStream('deflate-raw'));
}

const TYPES = { HKQuantityTypeIdentifierStepCount: 'steps', HKQuantityTypeIdentifierHeartRate: 'pulse', HKCategoryTypeIdentifierSleepAnalysis: 'sleep' };
const attr = (tag, name) => {
  const i = tag.indexOf(` ${name}="`);
  if (i < 0) return '';
  const from = i + name.length + 3;
  return tag.slice(from, tag.indexOf('"', from));
};

export async function readHealthFile(file, { today = isoDate(), days = 90, progress } = {}) {
  const c = healthCollector(), since = addDays(today, 1 - days);
  const reader = (await xmlStream(file)).getReader();
  const decoder = new TextDecoder();
  let rest = '', read = 0, seen = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    read += value.length;
    progress?.(read);
    const text = rest + decoder.decode(value, { stream: true });
    let pos = 0;
    for (;;) {
      const a = text.indexOf('<Record ', pos);
      if (a < 0) { pos = Math.max(pos, text.length - 8); break; }
      const b = text.indexOf('>', a);
      if (b < 0) { pos = a; break; }
      const tag = text.slice(a, b);
      pos = b + 1;
      seen = true;
      const kind = TYPES[attr(tag, 'type')];
      if (!kind) continue;
      const start = attr(tag, 'startDate'), stop = attr(tag, 'endDate');
      if (stop.slice(0, 10) < since) continue;
      if (kind === 'sleep') c.sleep(start, stop, attr(tag, 'value').replace('HKCategoryValueSleepAnalysis', ''));
      else if (start.slice(0, 10) >= since) c[kind](start, attr(tag, 'value'), attr(tag, 'sourceName'));
    }
    rest = text.slice(pos);
  }
  if (!seen) throw new Error('Este archivo no es una exportación de la app Salud.');
  return c.result();
}
