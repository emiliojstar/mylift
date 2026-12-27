// Muñeco: figura plana, sin camiseta. Cada grupo se colorea y crece según lo entrenado.
import { GROUPS } from './logic.js';

const SKIN = '#b98a6c', SKIN_DARK = '#9a7156', HAIR = '#1b1a1f', BEARD = '#2a2622', SHORTS = '#262a33';
const C = 110; // eje de simetría

// Un lado a la izquierda y su reflejo a la derecha.
const both = svg => `${svg}<g transform="matrix(-1 0 0 1 ${C * 2} 0)">${svg}</g>`;
// Músculo: color del grupo, más intenso y más grande cuanto más entrenado. (cx, cy) es el centro del escalado.
const muscle = (g, k, cx, cy, shape) => {
  const s = 0.86 + 0.26 * k;
  return `<g transform="translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})" fill="${GROUPS[g][1]}" fill-opacity="${(0.1 + 0.9 * k).toFixed(2)}">${shape}</g>`;
};

// Emblema del antebrazo izquierdo (dibujado en una caja de 100 x 100).
const TATTOO = `<g fill="none" stroke="#14110f" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 56A44 44 0 0 0 94 56Z"/><path d="M40 56A10 10 0 0 1 60 56"/>
  <path d="M50 72V92M34 70L28 88M66 70L72 88M22 64L14 78M78 64L86 78"/>
  <path d="M68 56L66 30M66 30Q54 24 46 34M66 30Q78 22 88 32M66 30Q66 16 58 12"/>
  <path d="M30 52V16Q30 8 37 8Q44 8 44 16V52M30 38H21V24"/></g>`;

function front(L) {
  return `
  <ellipse cx="${C}" cy="38" rx="19" ry="23" fill="${SKIN}"/>
  <rect x="101" y="58" width="18" height="20" fill="${SKIN_DARK}"/>
  <path d="M62 84Q${C} 70 158 84L150 130Q142 170 136 205L142 232H78L84 205Q78 170 70 130Z" fill="${SKIN}"/>
  ${both(`<ellipse cx="52" cy="125" rx="11" ry="36" fill="${SKIN}" transform="rotate(4 52 125)"/><ellipse cx="48" cy="196" rx="9" ry="35" fill="${SKIN}"/><ellipse cx="46" cy="240" rx="7" ry="11" fill="${SKIN}"/>
    <ellipse cx="92" cy="300" rx="19" ry="62" fill="${SKIN}"/><ellipse cx="91" cy="392" rx="12" ry="40" fill="${SKIN}"/><ellipse cx="89" cy="440" rx="12" ry="6" fill="${SKIN_DARK}"/>`)}
  ${both(muscle('hombros', L.hombros, 60, 92, '<ellipse cx="60" cy="92" rx="13" ry="14"/>'))}
  ${both(muscle('pecho', L.pecho, 90, 106, `<path d="M108 88C96 84 80 86 72 98C70 112 84 128 108 126Z"/>`))}
  ${muscle('abdomen', L.abdomen, C, 166, `<rect x="95" y="130" width="30" height="74" rx="9"/>`)}
  <path d="M97 150H123M97 168H123M97 186H123M${C} 132V202" stroke="${SKIN_DARK}" stroke-width="1.6" opacity=".55" fill="none"/>
  ${both(muscle('biceps', L.biceps, 53, 122, '<ellipse cx="53" cy="122" rx="10" ry="26" transform="rotate(4 53 122)"/>'))}
  ${both(muscle('piernas', L.piernas, 92, 300, '<ellipse cx="92" cy="298" rx="17" ry="52"/><ellipse cx="91" cy="392" rx="11" ry="36"/>'))}
  <path d="M78 208H142L150 264L116 270L110 252L104 270L70 264Z" fill="${SHORTS}"/>
  <path d="M85 40C86 58 95 64 ${C} 64C125 64 134 58 135 40C131 50 124 52 ${C} 52C96 52 89 50 85 40Z" fill="${BEARD}"/>
  <path d="M101 56Q${C} 59 119 56" stroke="${SKIN_DARK}" stroke-width="2" fill="none"/>
  <path d="M83 34C81 14 94 8 104 9C117 9 124 18 122 34C119 26 114 22 ${C} 22C98 22 86 27 83 34Z" fill="${HAIR}"/>
  <ellipse cx="85" cy="38" rx="3" ry="8" fill="${HAIR}" opacity=".55"/><ellipse cx="135" cy="38" rx="3" ry="8" fill="${HAIR}" opacity=".55"/>
  <circle cx="102" cy="39" r="1.8" fill="${HAIR}"/><circle cx="118" cy="39" r="1.8" fill="${HAIR}"/>
  <g class="tattoo" transform="translate(163 181) scale(.17)">${TATTOO}</g>`;
}

function back(L) {
  return `
  <ellipse cx="${C}" cy="38" rx="19" ry="23" fill="${HAIR}"/><ellipse cx="${C}" cy="52" rx="14" ry="12" fill="${SKIN}" opacity=".9"/>
  <rect x="101" y="58" width="18" height="20" fill="${SKIN_DARK}"/>
  <path d="M62 84Q${C} 70 158 84L150 130Q142 170 136 205L142 232H78L84 205Q78 170 70 130Z" fill="${SKIN}"/>
  ${both(`<ellipse cx="52" cy="125" rx="11" ry="36" fill="${SKIN}" transform="rotate(4 52 125)"/><ellipse cx="48" cy="196" rx="9" ry="35" fill="${SKIN}"/><ellipse cx="46" cy="240" rx="7" ry="11" fill="${SKIN}"/>
    <ellipse cx="92" cy="300" rx="19" ry="62" fill="${SKIN}"/><ellipse cx="91" cy="392" rx="12" ry="40" fill="${SKIN}"/><ellipse cx="89" cy="440" rx="12" ry="6" fill="${SKIN_DARK}"/>`)}
  ${both(muscle('espalda', L.espalda, 90, 130, `<path d="M108 84C92 80 76 86 70 98C68 132 82 172 108 192Z"/>`))}
  ${both(muscle('hombros', L.hombros, 60, 92, '<ellipse cx="60" cy="92" rx="13" ry="14"/>'))}
  ${both(muscle('triceps', L.triceps, 53, 122, '<ellipse cx="53" cy="122" rx="10" ry="26" transform="rotate(4 53 122)"/>'))}
  ${both(muscle('piernas', L.piernas, 92, 290, '<ellipse cx="97" cy="232" rx="19" ry="20"/><ellipse cx="92" cy="298" rx="16" ry="44" transform="translate(0 6)"/><ellipse cx="91" cy="390" rx="11" ry="34"/>'))}
  <path d="M78 208H142L150 264L116 270L110 252L104 270L70 264Z" fill="${SHORTS}" opacity=".0"/>
  <path d="M78 214H142L150 258L116 262L110 248L104 262L70 258Z" fill="${SHORTS}"/>
  <path d="M${C} 70V210" stroke="${SKIN_DARK}" stroke-width="1.6" opacity=".5"/>`;
}

export function avatarSvg(levels, view = 'front') {
  const L = Object.fromEntries(Object.keys(GROUPS).map(g => [g, levels[g]?.level ?? 0]));
  return `<svg class="avatar-svg" viewBox="0 0 220 450" role="img" aria-label="Muñeco con tus músculos según lo entrenado, vista ${view === 'front' ? 'frontal' : 'de espalda'}">${view === 'front' ? front(L) : back(L)}</svg>`;
}
