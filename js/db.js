// Persistencia: IndexedDB con copia en memoria para que la interfaz sea instantánea.
// Cada registro lleva id único, updatedAt y borrado lógico: es lo que necesitará la sincronización.
export const STORES = ['exercises', 'sets', 'notes', 'body', 'health'];
import { MUSCLES } from './logic.js';

const DB_NAME = 'mylift';
const DB_VERSION = 2;
let db;
export const data = Object.fromEntries(STORES.map(s => [s, new Map()]));

export const uid = () => crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

export async function openDB() {
  db = await new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES)
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.onversionchange = () => db.close();
  for (const s of STORES) {
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction(s).objectStore(s).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    data[s] = new Map(rows.map(r => [r.id, r]));
  }
  navigator.storage?.persist?.().catch(() => {});
}

// Escribe varios registros en una sola transacción. Solo resuelve cuando está en disco.
function write(entries) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite', { durability: 'strict' });
    for (const [store, row] of entries) tx.objectStore(store).put(row);
    tx.oncomplete = () => {
      for (const [store, row] of entries) data[store].set(row.id, row);
      resolve();
    };
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function save(store, row) {
  const now = Date.now();
  const full = { ...row, id: row.id || uid(), createdAt: row.createdAt || now, updatedAt: now };
  await write([[store, full]]);
  return full;
}

export const remove = (store, id) => save(store, { ...data[store].get(id), deleted: true });
export const restore = (store, id) => save(store, { ...data[store].get(id), deleted: false });
export const all = store => [...data[store].values()].filter(r => !r.deleted);

export function snapshot() {
  return {
    app: 'mylift', version: DB_VERSION, exportedAt: new Date().toISOString(),
    ...Object.fromEntries(STORES.map(s => [s, [...data[s].values()]]))
  };
}

const isDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const validId = id => typeof id === 'string' && /^[\w|-]{1,100}$/.test(id);
const valid = {
  exercises: r => typeof r.name === 'string' && r.name.trim() && Object.hasOwn(MUSCLES, r.muscle),
  sets: r => validId(r.exerciseId) && num(r.order) && isDate(r.date) && num(r.weight) && num(r.reps),
  notes: r => typeof r.text === 'string',
  body: r => isDate(r.date) && num(r.weight),
  health: r => isDate(r.date) && ['steps', 'sleep', 'hr', 'hrMin', 'hrMax'].every(k => r[k] === undefined || num(r[k]))
};

// Fusiona una copia: mismo id = mismo registro (gana el más reciente), así nunca se duplica.
export async function merge(backup) {
  // Las copias de la versión 1 no tienen datos de salud.
  if (backup?.version === 1) backup = { health: [], ...backup };
  if (backup?.app !== 'mylift' || !STORES.every(s => Array.isArray(backup[s])))
    throw new Error('El archivo no es una copia de seguridad de MY LIFT.');
  if (backup.version > DB_VERSION)
    throw new Error('La copia es de una versión más nueva. Actualiza la app.');
  const changes = [];
  let added = 0, updated = 0;
  for (const store of STORES) {
    for (const row of backup[store]) {
      if (!row || !validId(row.id) || !valid[store](row))
        throw new Error('La copia tiene registros dañados. No se ha importado nada.');
      const mine = data[store].get(row.id);
      if (!mine) added++;
      else if ((row.updatedAt || 0) > (mine.updatedAt || 0)) updated++;
      else continue;
      changes.push([store, row]);
    }
  }
  if (changes.length) await write(changes);
  return { added, updated };
}
