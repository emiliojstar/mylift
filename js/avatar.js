// Muñeco realista (ilustración anatómica): cada grupo muscular toma su color y crece según lo entrenado.
import { GROUPS } from './logic.js';

const INK = '#2b2f3c', LINE = '#6b3d27';
// Emblema del antebrazo izquierdo (caja de 100 x 100).
const TATTOO = `<g fill="none" stroke="${INK}" stroke-opacity=".88" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 56A44 44 0 0 0 94 56Z"/><path d="M40 56A10 10 0 0 1 60 56"/><path d="M50 72V92M34 70L28 88M66 70L72 88M22 64L14 78M78 64L86 78"/>
  <path d="M68 56L66 30M66 30Q54 24 46 34M66 30Q78 22 88 32M66 30Q66 16 58 12"/><path d="M30 52V16Q30 8 37 8Q44 8 44 16V52M30 38H21V24"/></g>`;

// Se dibuja la mitad izquierda y se refleja la derecha (eje x = 120).
const mir = s => `${s}<g transform="matrix(-1 0 0 1 240 0)">${s}</g>`;
const line = (d, o = .3, w = 1.2) => `<path d="${d}" fill="none" stroke="${LINE}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
// Músculo con volumen: piel con luz, tinte del grupo y contorno; más grande y marcado cuanto más entrenado.
const mus = (g, k, cx, cy, d, extra = '') => {
  const s = 0.93 + 0.17 * k;
  return `<g transform="translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})">
    <path d="${d}" fill="url(#avVol)"/><path d="${d}" fill="${GROUPS[g][1]}" fill-opacity="${(g === 'espalda' ? 0.04 + 0.3 * k : 0.1 + 0.42 * k).toFixed(2)}" style="mix-blend-mode:${g === 'espalda' ? 'normal' : 'multiply'}"/>
    <path d="${d}" fill="none" stroke="${LINE}" stroke-opacity="${(0.28 + 0.3 * k).toFixed(2)}" stroke-width="1.3" stroke-linejoin="round"/>${extra}</g>`;
};

const DEFS = `<defs>
  <linearGradient id="avSkin" x1="0" x2="1"><stop offset="0" stop-color="#b9805c"/><stop offset=".45" stop-color="#e3a97f"/><stop offset="1" stop-color="#c98d66"/></linearGradient>
  <radialGradient id="avVol" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#f1bd96"/><stop offset=".6" stop-color="#dba076"/><stop offset="1" stop-color="#b87b57"/></radialGradient>
  <linearGradient id="avFace" x1="0" x2="1"><stop offset="0" stop-color="#d79d75"/><stop offset=".5" stop-color="#efba92"/><stop offset="1" stop-color="#d4996f"/></linearGradient>
  <linearGradient id="avShorts" x1="0" x2="1"><stop offset="0" stop-color="#1f2330"/><stop offset=".5" stop-color="#343a4d"/><stop offset="1" stop-color="#1f2330"/></linearGradient>
  <linearGradient id="avShoe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfaf7"/><stop offset="1" stop-color="#c9c6bf"/></linearGradient></defs>`;

const BASE = mir(`
  <path d="M120 82L106 80C96 88 82 90 68 94C60 98 58 106 60 114L72 134C78 156 82 180 86 214C86 232 84 246 82 262L120 272Z" fill="url(#avSkin)"/>
  <path d="M58 98C46 106 42 130 42 150C41 162 42 172 44 180L62 182C66 160 68 140 70 126C70 114 66 104 58 98Z" fill="url(#avVol)"/>
  <path d="M44 174C38 196 34 222 36 252L50 254C54 232 58 206 62 180Z" fill="url(#avVol)"/>
  <path d="M36 252C32 266 32 282 36 292C40 300 50 298 52 290C54 280 54 266 50 254Z" fill="url(#avVol)"/>
  <path d="M84 262C76 290 74 330 80 366L108 368C114 330 118 296 120 270Z" fill="url(#avVol)"/>
  <path d="M80 366C78 380 80 392 84 410C88 430 88 444 90 458L104 458C104 440 106 420 108 404C112 390 112 380 108 368Z" fill="url(#avVol)"/>
  <path d="M82 456H108C112 468 114 478 108 488H76C74 474 78 464 82 456Z" fill="url(#avShoe)" stroke="#8d8a83" stroke-width="1.2"/><path d="M78 482H108" stroke="#8d8a83" stroke-width="1.5"/>`);

const SHORTS = `<path d="M80 232H160L168 332L122 342L120 300L118 342L72 332Z" fill="url(#avShorts)"/><path d="M80 232H160V246H80Z" fill="#161a24"/>
  ${line('M120 246V300', .6, 1.5)}<path d="M100 264C104 280 106 300 104 320M140 264C136 280 134 300 136 320" stroke="#10131b" stroke-opacity=".5" stroke-width="1.5" fill="none"/>`;

const NECK = '<path d="M104 62H136V84L146 90H94L104 84Z" fill="url(#avSkin)"/>';
const EARS = '<ellipse cx="96" cy="42" rx="4.5" ry="8" fill="#d3976d"/><ellipse cx="144" cy="42" rx="4.5" ry="8" fill="#d3976d"/>';

function front(L) {
  const trap = mir(mus('hombros', L.hombros * .5, 100, 88, 'M120 80L106 78C98 86 84 90 68 94C82 98 98 96 112 90Z'));
  const delt = mir(mus('hombros', L.hombros, 58, 112, 'M68 94C56 94 46 102 44 116C44 128 50 138 58 140C66 132 72 118 72 102Z', line('M52 112C56 120 60 128 62 136')));
  const pec = mir(mus('pecho', L.pecho, 96, 118, 'M120 96C108 92 90 96 76 106C70 118 76 134 90 142C102 147 114 145 120 141Z', line('M80 132C94 140 108 140 118 138', .45, 1.5)));
  const obl = mir(mus('abdomen', L.abdomen * .8, 94, 180, 'M86 150C90 172 94 196 98 214L106 214C106 190 104 164 100 148Z'));
  const ab = mir([0, 1, 2].map(i => mus('abdomen', L.abdomen, 112, 156 + i * 22, `M107 ${148 + i * 22}H119V${166 + i * 22}H107Q105 ${157 + i * 22} 107 ${148 + i * 22}Z`)).join('')) + line('M120 100V220', .4, 1.4);
  const bic = mir(mus('biceps', L.biceps, 54, 140, 'M50 112C44 124 42 148 46 168C52 172 60 168 64 160C68 144 68 124 62 112C58 108 54 108 50 112Z', line('M52 120C50 134 50 150 52 164', .25)));
  const fore = mir(mus('biceps', L.biceps * .5, 46, 214, 'M46 178C40 196 38 220 40 246L50 248C54 228 58 206 60 182Z'));
  const quad = mir(mus('piernas', L.piernas, 98, 316, 'M88 272C80 298 80 332 86 360L108 362C112 332 116 298 116 276Z', `<ellipse cx="102" cy="346" rx="7" ry="13" fill="#fff" fill-opacity=".1"/>${line('M96 290C94 312 94 336 96 356', .3)}`));
  const calf = mir(mus('piernas', L.piernas * .9, 96, 410, 'M84 380C80 398 84 420 90 442L102 444C108 422 110 398 108 382Z'));
  // Antebrazo izquierdo de él = lado derecho del espectador.
  const tattoo = `<g class="tattoo" transform="translate(${240 - 53} 205) scale(.2)">${TATTOO}</g>`;
  const head = `${NECK}${EARS}
    <path d="M96 40C96 22 107 12 120 12C133 12 144 22 144 40C144 56 134 70 120 72C106 70 96 56 96 40Z" fill="url(#avFace)"/>
    <path d="M97 46C98 64 108 74 120 74C132 74 142 64 143 46C140 56 134 58 128 56C124 54 116 54 112 56C106 58 100 56 97 46Z" fill="#2d2420"/>
    <path d="M108 61Q120 66 132 61" fill="none" stroke="#c98a68" stroke-width="2.4" stroke-linecap="round"/><path d="M110 58Q120 56 130 58" fill="none" stroke="#2d2420" stroke-width="3" stroke-linecap="round"/>
    <path d="M93 40C84 10 106 -4 124 -1C144 2 152 20 147 40C144 30 140 21 132 17C124 12 110 12 102 20C98 27 96 34 93 40Z" fill="#1f1b21"/>
    <path d="M95 44L94 30L99 30L99 46Z" fill="#1f1b21" opacity=".6"/><path d="M145 44L146 30L141 30L141 46Z" fill="#1f1b21" opacity=".6"/>
    <path d="M104 36Q110 33 116 36Q110 40 104 36ZM124 36Q130 33 136 36Q130 40 124 36Z" fill="#fff"/><circle cx="110" cy="36" r="2.5" fill="#2b1a12"/><circle cx="130" cy="36" r="2.5" fill="#2b1a12"/>
    <path d="M102 30Q110 27 117 30M123 30Q130 27 138 30" fill="none" stroke="#1f1b21" stroke-width="3" stroke-linecap="round"/>
    <path d="M118 38C117 46 115 50 112 52Q120 55 128 52C125 50 123 46 122 38" fill="none" stroke="#b97d5a" stroke-width="1.6" stroke-linecap="round"/>`;
  return `${BASE}${trap}${delt}${pec}${obl}${ab}${bic}${fore}${quad}${calf}${SHORTS}${tattoo}${head}`;
}

function back(L) {
  const trap = mir(mus('espalda', L.espalda, 100, 98, 'M120 70L106 74C96 82 84 88 70 94C86 112 104 120 120 124Z', line('M120 74C108 84 96 94 84 100', .25)));
  const lat = mir(mus('espalda', L.espalda, 96, 150, 'M70 100C68 128 78 160 94 184L120 200V126C100 124 84 114 70 100Z', line('M82 118C88 140 98 164 112 184', .3)));
  const lumbar = mir(mus('espalda', L.espalda * .8, 112, 196, 'M120 170L108 174C106 188 108 202 112 214L120 216Z'));
  const delt = mir(mus('hombros', L.hombros, 58, 112, 'M68 94C56 94 46 102 44 116C44 128 50 138 58 140C66 132 72 118 72 102Z', line('M52 112C56 120 60 128 62 136')));
  const tri = mir(mus('triceps', L.triceps, 54, 140, 'M50 112C44 124 42 148 46 168C52 172 60 168 64 160C68 144 68 124 62 112C58 108 54 108 50 112Z', line('M56 118C60 134 58 150 54 164', .35)));
  const fore = mir(mus('triceps', L.triceps * .5, 46, 214, 'M46 178C40 196 38 220 40 246L50 248C54 228 58 206 60 182Z'));
  const ham = mir(mus('piernas', L.piernas, 98, 316, 'M88 272C80 298 80 332 86 360L108 362C112 332 116 298 116 276Z', line('M100 290C98 312 98 336 100 356', .3)));
  const calf = mir(mus('piernas', L.piernas, 96, 408, 'M84 378C78 398 84 424 90 442L102 444C110 424 112 398 108 380C102 372 90 372 84 378Z', line('M97 388C95 408 97 428 99 440', .3)));
  const head = `${NECK}${EARS}
    <path d="M96 40C96 22 107 12 120 12C133 12 144 22 144 40C144 56 134 70 120 72C106 70 96 56 96 40Z" fill="#d79d75"/>
    <path d="M93 40C84 10 106 -4 124 -1C144 2 152 20 147 40C146 54 138 64 130 66L110 66C102 64 94 54 93 40Z" fill="#1f1b21"/>
    <path d="M98 52C104 62 112 66 120 66C128 66 136 62 142 52C138 58 130 60 120 60C110 60 102 58 98 52Z" fill="#8a5a43" opacity=".55"/>`;
  return `${BASE}${trap}${lat}${lumbar}${delt}${tri}${fore}${ham}${calf}${SHORTS}${head}`;
}

export function avatarSvg(levels, view = 'front') {
  const L = Object.fromEntries(Object.keys(GROUPS).map(g => [g, levels[g]?.level ?? 0]));
  return `<svg class="avatar-svg" viewBox="0 -10 240 510" role="img" aria-label="Muñeco con tus músculos según lo entrenado, vista ${view === 'front' ? 'frontal' : 'de espalda'}">${DEFS}${view === 'front' ? front(L) : back(L)}</svg>`;
}
