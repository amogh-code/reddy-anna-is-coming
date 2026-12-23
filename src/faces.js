// Painted sticker portraits. The mouth group .mo is scaled by the voice level.
import { CAST, FOLK } from './people.js';
const T = (d, f, s = '') => `<path d="${d}" fill="${f}" ${s}/>`;
const P = { p1: { ...FOLK[8] }, p2: { ...FOLK[1] }, p3: { ...FOLK[3] }, manja: { shirt: '#b08d57', skin: '#8a5a3c', tash: 1 }, rj: { female: 1, shirt: '#e0336d', skin: '#a86f48', head: 1 } };
export const look = w => CAST[w] || P[w] || FOLK[+String(w).replace('folk', '')] || FOLK[0];
export function face(w) {
  const o = look(w), sk = o.skin || '#8d5a3a', hr = w === 'chintu' || w === 'cop' ? '#17120f' : o.hair || '#17120f', wd = 24 + (o.belly || 0) * 34, ink = 'stroke="#120c08" stroke-width="3" stroke-linejoin="round"'; let s = '';
  if (o.female) s += T(`M${50 - wd - 5} 46 Q50 -8 ${50 + wd + 5} 46 L${50 + wd + 3} 84 L${50 - wd - 3} 84Z`, hr, ink);
  s += T('M6 104 Q10 80 36 77 L64 77 Q90 80 94 104Z', o.saree || o.shirt, ink); if (o.saree) s += T('M52 77 L66 77 Q92 81 94 104 L70 104Z', o.border || '#e0b030', ink); else s += T('M38 76 L50 90 L62 76 L56 73 L44 73Z', '#0002');
  s += T('M41 62 L41 80 Q50 88 59 80 L59 62Z', sk, ink); if (o.gold) s += `<path d="M34 77 Q50 104 66 77" fill="none" stroke="#120c08" stroke-width="7"/><path d="M34 77 Q50 104 66 77" fill="none" stroke="#f4c531" stroke-width="4"/>`; if (o.lanyard) s += `<path d="M39 78 L50 100 L61 78" fill="none" stroke="#2a6fd0" stroke-width="3.5"/>`;
  s += T(`M${50 - wd} 40 Q${50 - wd - 6} 38 ${50 - wd - 3} 48 L${50 - wd + 2} 53Z M${50 + wd} 40 Q${50 + wd + 6} 38 ${50 + wd + 3} 48 L${50 + wd - 2} 53Z`, sk, ink);
  s += T(`M${50 - wd} 36 Q50 10 ${50 + wd} 36 L${50 + wd - 2} 54 Q${50 + wd - 7} 73 50 75 Q${50 - wd + 7} 73 ${50 - wd + 2} 54Z`, sk, ink);
  s += T(`M50 40 L55 55 Q50 59 46 55Z`, '#0003');
  if (o.cap) s += T(w === 'cop' ? `M${50 - wd - 5} 31 L${50 - wd - 1} 12 Q50 2 ${50 + wd + 1} 12 L${50 + wd + 5} 31 Q50 23 ${50 - wd - 5} 31Z` : `M${50 - wd - 1} 33 Q${50 - wd} 8 50 8 Q${50 + wd} 8 ${50 + wd + 1} 33 L${50 + wd + 20} 37 Q50 27 ${50 - wd - 1} 33Z`, w === 'cop' ? '#f1f1ee' : '#b3202a', ink) + (w === 'cop' ? T(`M${50 - wd - 5} 31 Q50 23 ${50 + wd + 5} 31 L${50 + wd + 3} 36 Q50 28 ${50 - wd - 3} 36Z`, '#7a2020', ink) : '');
  else s += T(`M${50 - wd - 1} 40 Q${50 - wd - 5} 8 50 9 Q${50 + wd + 5} 8 ${50 + wd + 1} 40 Q${50 + wd - 4} 27 ${o.female ? '50 24' : '62 26 Q50 22 38 28'} Q${50 - wd + 4} 27 ${50 - wd - 1} 40Z`, hr, ink);
  if (o.flower) s += [0, 1, 2, 3].map(i => `<circle cx="${50 + wd + 3 - i}" cy="${40 + i * 8}" r="5.5" fill="#fff6df" stroke="#120c08" stroke-width="2"/>`).join('');
  if (o.shades) s += T(`M${50 - wd + 2} 39 L48 39 Q48 53 38 53 Q29 53 ${50 - wd + 2} 39Z M52 39 L${50 + wd - 2} 39 Q71 53 62 53 Q52 53 52 39Z`, '#0b0b10', ink) + `<path d="M34 42l6 6M58 42l6 6" stroke="#8fb7ff" stroke-width="2.5"/>`; else s += `<g class="ey"><ellipse cx="40" cy="44" rx="5" ry="4.4" fill="#fff" stroke="#120c08" stroke-width="2"/><ellipse cx="60" cy="44" rx="5" ry="4.4" fill="#fff" stroke="#120c08" stroke-width="2"/><circle cx="41" cy="44.5" r="2.4"/><circle cx="61" cy="44.5" r="2.4"/></g><path class="br" d="M33 36 Q40 32 46 36 M54 36 Q60 32 67 36" fill="none" stroke="#17120f" stroke-width="3.6" stroke-linecap="round"/>`;
  if (o.female && w !== 'p1') s += '<circle cx="50" cy="33" r="2.6" fill="#c3152b"/>'; if (w === 'anna') s += `<path d="M46 20 v8 M50 19 v10 M54 20 v8" stroke="#fff" stroke-width="2.4"/><path d="M50 21v8" stroke="#d11f1f" stroke-width="2.4"/>`;
  s += `<g class="mo"><path d="M41 63 Q50 60 59 63 Q58 72 50 72 Q42 72 41 63Z" fill="#5b1212" stroke="#120c08" stroke-width="2.4"/><path d="M43 63.6 Q50 61.5 57 63.6 L56 66 L44 66Z" fill="#fff"/></g>`;
  if (o.tash) s += T(w === 'anna' ? 'M50 56 Q40 52 27 62 Q29 53 24 50 Q30 68 50 62 Q70 68 76 50 Q71 53 73 62 Q60 52 50 56Z' : 'M50 56.5 Q41 54 34 62 Q42 64 50 61 Q58 64 66 62 Q59 54 50 56.5Z', '#17120f', 'stroke="#120c08" stroke-width="1.5" stroke-linejoin="round"');
  if (o.head) s += `<path d="M22 44 Q22 6 50 6 Q78 6 78 44" fill="none" stroke="#ffd23f" stroke-width="5"/><rect x="15" y="38" width="12" height="20" rx="5" fill="#ffd23f" stroke="#120c08" stroke-width="3"/><rect x="73" y="38" width="12" height="20" rx="5" fill="#ffd23f" stroke="#120c08" stroke-width="3"/>`;
  return `<svg viewBox="0 0 100 100" class="face">${s}</svg>`;
}
