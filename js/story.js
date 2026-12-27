import * as db from './db.js';
import { weekSummary, toDate } from './logic.js';
import { $, esc, fmt, sheet, toast } from './ui.js';

// Imagen para historias: solo lo bueno, en grande y de un vistazo. Sin desglose por músculo ni cifras negativas.
const W = 1080, H = 1920, GOLD = '#ffc933', CORAL = '#ff6b5e', GREEN = '#4fd18b';
const day = iso => toDate(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const thousands = n => Math.round(n).toLocaleString('es-ES');
const tons = kg => kg >= 10000 ? `${(kg / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} t` : `${thousands(kg)} kg`;
const TROPHY = new Path2D('M7 4h10v5a5 5 0 0 1-10 0V4z');
const TROPHY_LINES = new Path2D('M7 6H4v1a4 4 0 0 0 3 3.9M17 6h3v1a4 4 0 0 1-3 3.9M12 14v4M8 20h8');

// Comparaciones con pesos conocidos (aproximados): coche medio 1,5 t; moto 200 kg.
function compare(kg) {
  if (kg >= 3000) return `Como levantar ${(kg / 1500).toLocaleString('es-ES', { maximumFractionDigits: 1 })} coches`;
  if (kg >= 400) return `Como levantar ${Math.round(kg / 200)} motos`;
  return '';
}

export async function drawStory(sum) {
  await Promise.all(['700 100px "Barlow C"', '600 40px "Barlow C"', '600 40px Barlow'].map(f => document.fonts.load(f)));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const font = (w, px, fam = 'Barlow C') => g.font = `${w} ${px}px "${fam}"`;
  const text = (t, x, y, color = '#fff', align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  const pill = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
  const glow = (color, blur, fn) => { g.save(); g.shadowColor = color; g.shadowBlur = blur; fn(); g.restore(); };

  // Fondo: negro con resplandores y rayas diagonales
  g.fillStyle = '#0d0e11'; g.fillRect(0, 0, W, H);
  for (const [x, y, r, col] of [[860, 420, 900, 'rgba(255,107,94,.55)'], [120, 1500, 800, 'rgba(255,201,51,.30)'], [900, 1800, 600, 'rgba(165,121,245,.30)']]) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  g.save(); g.rotate(-0.35); g.fillStyle = 'rgba(255,255,255,.045)';
  for (let i = -6; i < 12; i++) g.fillRect(-600, i * 210, 3000, 70);
  g.restore();

  // Cabecera
  pill(70, 84, 270, 84, GOLD); font(700, 58); text('MY LIFT', 205, 144, '#14110f', 'center');
  font(600, 48); text(`${day(sum.from)} – ${day(sum.to)}`, W - 70, 142, 'rgba(255,255,255,.85)', 'right');

  // Kilos movidos, lo principal
  font(700, 72); text('Esta semana he movido', 70, 330);
  const num = thousands(sum.kg);
  let size = 420;
  font(700, size);
  while (g.measureText(num).width > 800 && size > 200) { size -= 10; font(700, size); }
  const nw = g.measureText(num).width, base = 330 + size * 0.88;
  const grad = g.createLinearGradient(0, base - size * 0.8, 0, base);
  grad.addColorStop(0, GOLD); grad.addColorStop(1, CORAL);
  glow('rgba(255,107,94,.8)', 70, () => text(num, 60, base, grad));
  font(700, 130); text('kg', 90 + nw, base, '#fff');

  let y = base + 90;
  const comp = compare(sum.kg);
  if (comp) {
    font(700, 64); const w = g.measureText(comp).width + 80;
    pill(70, y - 70, w, 104, 'rgba(255,255,255,.14)'); text(comp, 110, y, '#fff'); y += 130;
  }
  if (sum.prevKg > 0 && sum.kg > sum.prevKg) {
    const t = `▲ +${Math.round((sum.kg - sum.prevKg) / sum.prevKg * 100)} % que la semana pasada`;
    font(700, 56); const w = g.measureText(t).width + 80;
    pill(70, y - 62, w, 92, GREEN); text(t, 110, y, '#0d0e11'); y += 110;
  }

  // Cifras
  const prsN = sum.prs.length;
  const tiles = [[String(sum.days), sum.days === 1 ? 'entreno' : 'entrenos'], [String(sum.series), sum.series === 1 ? 'serie' : 'series'],
    prsN ? [String(prsN), prsN === 1 ? 'récord' : 'récords'] : [tons(sum.total), 'en total']];
  const ty = Math.max(y + 50, 960);
  tiles.forEach(([n, label], i) => {
    const x = 70 + i * 316, tw = 292;
    g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.roundRect(x, ty, tw, 250, 36); g.fill();
    g.strokeStyle = i === 2 && prsN ? GOLD : 'rgba(255,255,255,.18)'; g.lineWidth = 3; g.stroke();
    let sz = 140; font(700, sz); while (g.measureText(n).width > tw - 40 && sz > 60) { sz -= 6; font(700, sz); }
    text(n, x + tw / 2, ty + 150, i === 2 && prsN ? GOLD : '#fff', 'center');
    font(600, 46); text(label, x + tw / 2, ty + 214, 'rgba(255,255,255,.72)', 'center');
  });

  // Récords o mejor ejercicio
  const by = ty + 330;
  // Recorta el nombre al ancho disponible para que no pise la cifra.
  const name = (n, px = 48, max = 560) => { font(600, px, 'Barlow'); while (n.length > 4 && g.measureText(n).width > max) n = n.slice(0, -2).trimEnd() + '…'; return n; };
  if (prsN) {
    sum.prs.slice(0, 2).forEach((p, i) => {
      const yy = by + i * 150;
      g.fillStyle = 'rgba(255,201,51,.14)'; g.beginPath(); g.roundRect(70, yy, W - 140, 126, 36); g.fill();
      g.save(); g.translate(104, yy + 25); g.scale(3.2, 3.2); g.fillStyle = GOLD; g.strokeStyle = GOLD; g.lineWidth = 2; g.lineCap = 'round'; g.fill(TROPHY); g.stroke(TROPHY_LINES); g.restore();
      const nm = name(p.name); font(600, 48, 'Barlow'); text(nm, 200, yy + 58, '#fff');
      font(600, 38, 'Barlow'); text(`Récord · antes ${fmt(p.prev)} kg`, 200, yy + 104, 'rgba(255,255,255,.65)');
      font(700, 72); text(`${fmt(p.weight)} kg`, W - 100, yy + 82, GOLD, 'right');
    });
  } else if (sum.top) {
    g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.roundRect(70, by, W - 140, 150, 36); g.fill();
    font(600, 38, 'Barlow'); text('Mi ejercicio estrella', 110, by + 54, 'rgba(255,255,255,.65)');
    font(600, 52, 'Barlow'); text(name(sum.top.name, 52, 600), 110, by + 118, '#fff');
    font(700, 68); text(`${thousands(sum.top.kg)} kg`, W - 100, by + 108, GOLD, 'right');
  }

  // Total acumulado
  font(600, 50); text('Desde que empecé llevo', W / 2, H - 190, 'rgba(255,255,255,.75)', 'center');
  const tot = tons(sum.total);
  font(700, 150);
  const tg = g.createLinearGradient(0, H - 160, 0, H - 40); tg.addColorStop(0, GOLD); tg.addColorStop(1, CORAL);
  glow('rgba(255,201,51,.6)', 50, () => text(tot, W / 2, H - 56, tg, 'center'));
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
