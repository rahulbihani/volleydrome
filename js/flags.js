// Small flags, drawn simply so they look the same on every computer. Each is 30 by 20.
const box = (x, y, w, h, c) => `<path fill="${c}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`, dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const rows = (...c) => c.map((f, i) => box(0, (20 / c.length) * i, 30, 20 / c.length, f)).join(''), cols = (...c) => c.map((f, i) => box((30 / c.length) * i, 0, 30 / c.length, 20, f)).join('');
const star = (x, y, r, c) => `<path fill="${c}" d="M${[...Array(10).keys()].map((i) => { const a = (i * Math.PI) / 5, q = i % 2 ? r * 0.4 : r; return `${(x + Math.sin(a) * q).toFixed(2)} ${(y - Math.cos(a) * q).toFixed(2)}`; }).join('L')}z"/>`;
const jack = '<path fill="#fff" d="M0 0h15v10H0z"/><path fill="#012169" d="M0 0h15v10H0z"/><path stroke="#fff" stroke-width="2" d="M0 0l15 10M15 0L0 10"/><path stroke="#c8102e" stroke-width=".8" d="M0 0l15 10M15 0L0 10"/><path stroke="#fff" stroke-width="3.4" d="M7.500 0v10M0 5h15"/><path stroke="#c8102e" stroke-width="2" d="M7.500 0v10M0 5h15"/>';
const FLAGS = {
  IND: rows('#ff9933', '#fff', '#138808') + `<g stroke="#000080" fill="none" stroke-width=".6"><circle cx="15" cy="10" r="2.600"/><path stroke-width=".35" d="${[...Array(12).keys()].map((i) => { const a = (i * Math.PI) / 12, x = Math.cos(a) * 2.6, y = Math.sin(a) * 2.6; return `M${(15 - x).toFixed(2)} ${(10 - y).toFixed(2)}L${(15 + x).toFixed(2)} ${(10 + y).toFixed(2)}`; }).join('')}"/></g>`,
  BRA: box(0, 0, 30, 20, '#009739') + '<path fill="#fedd00" d="M15 2l12 8-12 8L3 10z"/>' + dot(15, 10, 4.2, '#012169') + '<path stroke="#fff" fill="none" d="M11 9q4.500-.8 7.900 2.600"/>',
  ITA: cols('#008c45', '#f4f5f0', '#cd212a'), FRA: cols('#0055a4', '#fff', '#ef4135'), POL: rows('#fff', '#dc143c'), GER: rows('#000', '#dd0000', '#ffce00'),
  USA: rows(...Array.from({ length: 13 }, (_, i) => (i % 2 ? '#fff' : '#b22234'))) + box(0, 0, 13, 10.77, '#3c3b6e') + [2, 5.4, 8.8].map((y) => [2, 5, 8, 11].map((x) => dot(x, y, 0.65, '#fff')).join('')).join(''),
  JPN: box(0, 0, 30, 20, '#fff') + dot(15, 10, 6, '#bc002d'), ARG: rows('#74acdf', '#fff', '#74acdf') + dot(15, 10, 2.1, '#f6b40e'),
  IRI: rows('#239f40', '#fff', '#da0000') + '<path stroke="#da0000" fill="none" d="M15 7.700v4.600M13.300 8.400q-1.200 2.300 1 3.800M16.700 8.400q1.200 2.300-1 3.800"/>',
  SRB: rows('#c6363c', '#0c4076', '#fff') + '<path fill="#c6363c" stroke="#fff" stroke-width=".6" d="M8 5.500h6v5.500q0 3-3 4-3-1-3-4z"/><path stroke="#fff" stroke-width="1.200" d="M11 7v6M9 9.500h4"/>',
  TUR: box(0, 0, 30, 20, '#e30a17') + dot(10.5, 10, 5, '#fff') + dot(11.8, 10, 4, '#e30a17') + star(17.3, 10, 2.5, '#fff'),
  EGY: rows('#ce1126', '#fff', '#000') + '<path fill="#c09300" d="M15 7.300l2.500 1-.5 3.500-2 1.200-2-1.200-.5-3.500z"/>',
  AUS: box(0, 0, 30, 20, '#012169') + jack + star(7.5, 15, 2.4, '#fff') + [[22.5, 3.5], [26, 7.5], [19, 9], [22.5, 16]].map(([x, y]) => star(x, y, 1.4, '#fff')).join(''),
  CUB: rows('#002a8f', '#fff', '#002a8f', '#fff', '#002a8f') + '<path fill="#cf142b" d="M0 0l16 10L0 20z"/>' + star(5.5, 10, 3, '#fff'),
  KOR: box(0, 0, 30, 20, '#fff') + '<path fill="#cd2e3a" d="M10 10a5 5 0 0 1 10 0z"/><path fill="#0047a0" d="M10 10a5 5 0 0 0 10 0z"/>' + dot(12.5, 10, 2.5, '#cd2e3a') + dot(17.5, 10, 2.5, '#0047a0') + '<path stroke="#000" stroke-width="2.6" stroke-dasharray=".75 .4" d="M5.5 5.200l2.400 1.600M22 13.200l2.400 1.600M22 6.800l2.400-1.600M5.500 14.800l2.400-1.600"/>',
  CHN: box(0, 0, 30, 20, '#de2910') + star(6, 6, 3.2, '#ffde00') + [[11, 2.6], [13.2, 5], [13.2, 8.2], [11, 10.6]].map(([x, y]) => star(x, y, 1.1, '#ffde00')).join(''),
  THA: rows('#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'),
  TPE: box(0, 0, 30, 20, '#fff') + [0, 1, 2, 3, 4].map((i) => dot(15 + Math.sin(i * 1.2566) * 3.6, 10 - Math.cos(i * 1.2566) * 3.6, 2.9, '#c8102e')).join('') + [0, 1, 2, 3, 4].map((i) => dot(15 + Math.sin(i * 1.2566) * 3.4, 10 - Math.cos(i * 1.2566) * 3.4, 2.4, '#fff')).join('') + dot(15, 10, 3.6, '#1b4fa8') + star(15, 10, 2.6, '#fff'),
  CAN: box(0, 0, 30, 20, '#fff') + box(0, 0, 7.5, 20, '#d80621') + box(22.5, 0, 7.5, 20, '#d80621') + '<path fill="#d80621" d="M15 3.500l1.400 2.500 1.500-.7-.6 3.500 1.900-1.900.5 1.200 1.900-.3-.8 2 .9.600-3.300 2.700.4 1.200-3.400-.5v2.700h-.8v-2.700l-3.400.5.400-1.200-3.300-2.700.9-.6-.8-2 1.900.3.500-1.200 1.900 1.900-.6-3.500 1.500.7z"/>',
};
export const flag = (code) => `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${FLAGS[code] || ''}</svg>`;
