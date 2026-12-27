import * as db from './db.js';
import { GROUPS, weekSummary, toDate } from './logic.js';
import { $, esc, fmt, sheet, toast } from './ui.js';

const W = 1080, H = 1920, BG = '#141518', TEXT = '#f3f2ee', MUTED = '#a2a5ae', CARD = '#1e2025', GOLD = '#ffc933';
const day = iso => toDate(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const thousands = n => Math.round(n).toLocaleString('es-ES');

// Comparaciones reales con pesos conocidos (aprox.): el coche medio, 1,5 t; la moto, 200 kg.
function compare(kg) {
  if (kg >= 3000) return `Como levantar ${(kg / 1500).toFixed(1).replace('.', ',')} coches`;
  if (kg >= 400) return `Como levantar ${Math.round(kg / 200)} motos`;
  return '';
}

export async function drawStory(sum) {
  await Promise.all(['700 100px "Barlow C"', '600 40px "Barlow C"', '500 40px Barlow', '600 40px Barlow'].map(f => document.fonts.load(f)));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (w, px, fam = 'Barlow C') => g.font = `${w} ${px}px "${fam}"`;
  const text = (t, x, y, color = TEXT, align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  g.fillStyle = BG; g.fillRect(0, 0, W, H);

  // Cabecera
  font(700, 56); text('MY LIFT', 80, 130);
  font(600, 44); text(`${day(sum.from)} – ${day(sum.to)}`, W - 80, 130, MUTED, 'right');

  // Kilos movidos
  font(600, 52); text('Esta semana he movido', 80, 330, MUTED);
  font(700, 330); text(thousands(sum.kg), 70, 620);
  const w = g.measureText(thousands(sum.kg)).width;
  font(700, 96); text('kg', 90 + w, 620, MUTED);
  let y = 700;
  if (sum.prevKg > 0 && sum.kg > 0) {
    const pct = Math.round((sum.kg - sum.prevKg) / sum.prevKg * 100);
    font(700, 60); text(`${pct >= 0 ? '▲ +' : '▼ −'}${Math.abs(pct)} % que la semana anterior`, 80, y, pct >= 0 ? '#4fd18b' : '#ff7a6e');
    y += 76;
  }
  const comp = compare(sum.kg);
  if (comp) { font(500, 46, 'Barlow'); text(comp, 80, y, MUTED); }

  // Tres cifras
  const tiles = [[sum.days, sum.days === 1 ? 'entreno' : 'entrenos'], [sum.series, sum.series === 1 ? 'serie' : 'series'], [sum.prs.length, sum.prs.length === 1 ? 'récord' : 'récords']];
  tiles.forEach(([n, label], i) => {
    const x = 80 + i * 296, tw = 272, ty = 860;
    g.fillStyle = CARD; g.beginPath(); g.roundRect(x, ty, tw, 210, 28); g.fill();
    font(700, 110); text(String(n), x + tw / 2, ty + 125, i === 2 && n ? GOLD : TEXT, 'center');
    font(600, 40); text(label, x + tw / 2, ty + 180, MUTED, 'center');
  });

  // Series por grupo
  const keys = Object.keys(GROUPS), max = Math.max(...keys.map(k => sum.groups[k]), 1);
  font(700, 60); text('Series por grupo', 80, 1190);
  keys.forEach((k, i) => {
    const by = 1232 + i * 60, n = sum.groups[k];
    font(600, 40, 'Barlow'); text(GROUPS[k][0], 80, by + 40, n ? TEXT : MUTED);
    g.fillStyle = CARD; g.beginPath(); g.roundRect(290, by + 6, 600, 38, 19); g.fill();
    if (n) { g.fillStyle = GROUPS[k][1]; g.beginPath(); g.roundRect(290, by + 6, Math.max(38, 600 * n / max), 38, 19); g.fill(); }
    font(700, 44); text(String(n), W - 80, by + 42, n ? TEXT : MUTED, 'right');
  });

  // Récords
  if (sum.prs.length) {
    font(700, 60); text('Récords', 80, 1760);
    sum.prs.slice(0, 2).forEach((p, i) => {
      font(600, 42, 'Barlow'); text(p.name.length > 30 ? p.name.slice(0, 29) + '…' : p.name, 80, 1820 + i * 56, TEXT);
      font(700, 44); text(`${fmt(p.weight)} kg`, W - 80, 1820 + i * 56, GOLD, 'right');
    });
  } else if (sum.top) {
    font(700, 60); text('Ejercicio con más carga', 80, 1760);
    font(600, 42, 'Barlow'); text(sum.top.name.length > 30 ? sum.top.name.slice(0, 29) + '…' : sum.top.name, 80, 1820, TEXT);
    font(700, 44); text(`${thousands(sum.top.kg)} kg`, W - 80, 1820, MUTED, 'right');
  }
  return c;
}

export async function shareWeek(from) {
  const sum = weekSummary(db.all('sets'), db.all('exercises'), from);
  if (!sum.series) return toast('Esa semana no tiene series');
  const canvas = await drawStory(sum);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], `mylift-semana-${from}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const d = sheet(`<h2>Resumen de la semana</h2>
    <img class="story-img" alt="Resumen semanal: ${esc(thousands(sum.kg))} kg movidos, ${sum.series} series" src="${url}">
    <button class="btn primary" data-share>Compartir</button><button class="btn ghost" data-close>Cerrar</button>`);
  d.addEventListener('close', () => URL.revokeObjectURL(url));
  $('[data-share]', d).onclick = async () => {
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch {} return; }
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  };
}
