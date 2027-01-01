// Names, teams and options. The sponsors are invented.
export const GAME = 'Volleydrome';

// Countries. Every team plays the same: only names, kits and players' looks differ. The kits are made up in national colours, not copies of real ones.
export const TEAMS = [
  { name: 'India', code: 'IND', main: '#1769d2', alt: '#ff9430', trim: '#ff9430', people: 'sb' },
  { name: 'Brazil', code: 'BRA', main: '#ffd60a', alt: '#0a7d3c', trim: '#0a7d3c', people: 'mix' },
  { name: 'Italy', code: 'ITA', main: '#1f8fe0', alt: '#f4f6fa', trim: '#ffffff', people: 'fair' },
  { name: 'Poland', code: 'POL', main: '#f5f5f7', alt: '#d4213d', trim: '#d4213d', people: 'fair' },
  { name: 'France', code: 'FRA', main: '#1c2f80', alt: '#f4f6fa', trim: '#e1303a', people: 'mix' },
  { name: 'United States', code: 'USA', main: '#22305c', alt: '#f4f5f7', trim: '#d3283a', people: 'mix' },
  { name: 'Japan', code: 'JPN', main: '#d0142c', alt: '#f7f7f9', trim: '#ffffff', people: 'east' },
  { name: 'Argentina', code: 'ARG', main: '#74b7e6', alt: '#1d2b57', trim: '#ffffff', people: 'fair' },
  { name: 'Iran', code: 'IRI', main: '#f4f5f7', alt: '#1b8f4a', trim: '#c8202f', people: 'west' },
  { name: 'Serbia', code: 'SRB', main: '#b3202c', alt: '#f0f3f8', trim: '#1d3a7a', people: 'fair' },
  { name: 'Turkey', code: 'TUR', main: '#e30a17', alt: '#f7f7f9', trim: '#ffffff', people: 'west' },
  { name: 'Germany', code: 'GER', main: '#1f2024', alt: '#f4f5f7', trim: '#f2c300', people: 'fair' },
  { name: 'Egypt', code: 'EGY', main: '#a8141f', alt: '#f4f5f7', trim: '#1b1b1f', people: 'west' },
  { name: 'Australia', code: 'AUS', main: '#f2b91d', alt: '#0b5a3c', trim: '#0b5a3c', people: 'fair' },
  { name: 'Cuba', code: 'CUB', main: '#8f1730', alt: '#f4f5f7', trim: '#2f62c9', people: 'mix' },
  { name: 'Canada', code: 'CAN', main: '#d8301f', alt: '#f4f5f7', trim: '#ffffff', people: 'mix' },
  { name: 'South Korea', code: 'KOR', main: '#f4f5f7', alt: '#1f3f94', trim: '#cd2e3a', people: 'east' },
  { name: 'China', code: 'CHN', main: '#d81e10', alt: '#f7f7f9', trim: '#ffd21f', people: 'east' },
  { name: 'Thailand', code: 'THA', main: '#2b2f7d', alt: '#f4f5f7', trim: '#d3283a', people: 'sea' },
  { name: 'Chinese Taipei', code: 'TPE', main: '#2457b8', alt: '#f4f5f7', trim: '#ffffff', people: 'east' },
];
// Mix of skin tones in a squad, by index in js/athlete.js. dark: black or dark brown hair and brown eyes.
export const PEOPLE = {
  sb: { tones: [0, 4, 1, 4, 0], dark: true }, west: { tones: [1, 4, 1, 2], dark: true }, east: { tones: [2, 1, 5], dark: true }, sea: { tones: [1, 4, 1, 2], dark: true }, fair: { tones: [2, 5, 5, 2, 1] }, mix: { tones: [0, 2, 3, 4, 5, 1] },
};
// Players, in rotation order, with the libero last. Everyday family names, made up into squads: not real athletes.
export const NAMES = {
  IND: ['Sharma', 'Reddy', 'Nair', 'Gill', 'Patil', 'Iyer', 'Das'], BRA: ['Moraes', 'Teixeira', 'Pacheco', 'Barros', 'Nogueira', 'Fonseca', 'Prado'],
  ITA: ['Conti', 'Marchetti', 'Ferri', 'Gallo', 'Bellini', 'Serra', 'Longo'], POL: ['Wrona', 'Zielinski', 'Mazur', 'Sikora', 'Krol', 'Pawlak', 'Dudek'],
  FRA: ['Moreau', 'Lambert', 'Girard', 'Chevalier', 'Renaud', 'Blanc', 'Picard'], USA: ['Walker', 'Hughes', 'Brooks', 'Carter', 'Reed', 'Coleman', 'Hayes'],
  JPN: ['Mori', 'Hayashi', 'Okada', 'Fujita', 'Endo', 'Ueda', 'Sakai'], ARG: ['Medina', 'Rojas', 'Acosta', 'Benitez', 'Ferreyra', 'Luna', 'Vega'],
  IRI: ['Karimi', 'Rahimi', 'Moradi', 'Jafari', 'Shirazi', 'Tehrani', 'Azizi'], SRB: ['Pavlovic', 'Ilic', 'Markovic', 'Savic', 'Tomic', 'Lukic', 'Babic'],
  TUR: ['Yilmaz', 'Kaya', 'Demir', 'Aydin', 'Arslan', 'Polat', 'Kurt'], GER: ['Becker', 'Vogel', 'Krause', 'Lorenz', 'Brandt', 'Seidel', 'Hahn'],
  EGY: ['Mansour', 'Farouk', 'Saleh', 'Nasser', 'Gamal', 'Rizk', 'Fathy'], AUS: ['Mitchell', 'Fraser', 'Doyle', 'Harris', 'Lawson', 'Burke', 'Nolan'],
  CUB: ['Valdes', 'Herrera', 'Duarte', 'Cabrera', 'Ortega', 'Salas', 'Pena'], CAN: ['Tremblay', 'Morrison', 'Gagnon', 'Sinclair', 'Roy', 'Campbell', 'Pelletier'],
  KOR: ['Kang', 'Yoon', 'Seo', 'Baek', 'Moon', 'Ryu', 'Noh'], CHN: ['Zhao', 'Sun', 'Liang', 'Xie', 'Tang', 'Feng', 'Cai'],
  THA: ['Srisuk', 'Chaiyo', 'Boonmee', 'Thongdee', 'Kaewta', 'Rattana', 'Suwan'], TPE: ['Hsieh', 'Tsai', 'Kuo', 'Chiu', 'Liao', 'Yeh', 'Hung'],
};
// The bench: each one is the reserve for the starter in the same place above. Made up too, as are the coaches.
export const BENCH = {
  IND: ['Verma', 'Menon', 'Rao', 'Bhatt', 'Joshi', 'Thakur'], BRA: ['Farias', 'Queiroz', 'Rezende', 'Torres', 'Amaral', 'Brito'], ITA: ['Greco', 'Villa', 'Fontana', 'Riva', 'Testa', 'Monti'], POL: ['Lis', 'Gorski', 'Wilk', 'Baran', 'Cieslak', 'Urban'],
  FRA: ['Garnier', 'Faure', 'Mercier', 'Perrin', 'Colin', 'Roussel'], USA: ['Foster', 'Bennett', 'Porter', 'Griffin', 'Wallace', 'Sutton'], JPN: ['Noda', 'Hirano', 'Kudo', 'Maeda', 'Ishii', 'Ogata'], ARG: ['Peralta', 'Molina', 'Ibarra', 'Funes', 'Correa', 'Bustos'],
  IRI: ['Bahrami', 'Kazemi', 'Sadeghi', 'Rostami', 'Hashemi', 'Nouri'], SRB: ['Kostic', 'Zivkovic', 'Matic', 'Vasic', 'Peric', 'Simic'], TUR: ['Sahin', 'Dogan', 'Aksoy', 'Tekin', 'Bulut', 'Erdem'], GER: ['Winkler', 'Kuhn', 'Busch', 'Ritter', 'Engel', 'Voss'],
  EGY: ['Hamdy', 'Shawky', 'Ezzat', 'Lotfy', 'Sabry', 'Younes'], AUS: ['Pearce', 'Barker', 'Quinn', 'Holt', 'Marsh', 'Dawson'], CUB: ['Acevedo', 'Leyva', 'Montero', 'Rivero', 'Zamora', 'Cuesta'], CAN: ['Fournier', 'Bouchard', 'Mackay', 'Lavoie', 'Fraser', 'Holden'],
  KOR: ['Ahn', 'Jang', 'Hwang', 'Song', 'Bae', 'Shim'], CHN: ['Deng', 'Pan', 'Cui', 'Jiang', 'Lu', 'Shao'], THA: ['Phanit', 'Wongsa', 'Intha', 'Somchai', 'Prasert', 'Yodrak'], TPE: ['Fang', 'Chung', 'Peng', 'Tseng', 'Lai', 'Kao'],
};
export const COACHES = { IND: 'Deshmukh', BRA: 'Monteiro', ITA: 'Bassani', POL: 'Zawada', FRA: 'Delorme', USA: 'Whitaker', JPN: 'Kuroda', ARG: 'Quiroga', IRI: 'Farahani', SRB: 'Radovic', TUR: 'Karaca', GER: 'Steinbach', EGY: 'Halim', AUS: 'Kirwan', CUB: 'Batista', CAN: 'Leblanc', KOR: 'Namgung', CHN: 'Ouyang', THA: 'Charoen', TPE: 'Chien' };
// The name of whoever a match player is just now.
export const called = (kits, p) => (p.libero ? kits[p.team].names[6] : (p.sub ? kits[p.team].bench : kits[p.team].names)[p.idx]);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), bright = (h) => { const [r, g, b] = rgb(h); return r * 0.3 + g * 0.59 + b * 0.11; };
export const gap = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const kit = (t, alt) => { const body = alt ? t.alt : t.main; return { body, trim: alt ? t.main : t.trim, shorts: bright(body) > 120 ? (gap(t.main, '#23262d') < 60 || alt ? '#1a1c22' : '#22252d') : '#eef0f3', code: t.code, ink: bright(body) > 140 ? '#14151a' : '#ffffff', name: t.name, names: NAMES[t.code], bench: BENCH[t.code], coach: COACHES[t.code], libero: bright(body) > 140 ? '#2b2f3a' : gap(body, '#ff9430') > 160 ? '#f59a23' : '#f2f3f5', people: PEOPLE[t.people] }; };
// The second side changes into its other shirt when the two would look alike.
export const pair = (a, b) => { const k = [kit(TEAMS[a]), kit(TEAMS[b])]; if (gap(k[0].body, k[1].body) < 130) k[1] = kit(TEAMS[b], true); return k; };

// Listed in rotation order: positions 1 to 6. The setter and the opposite stand three places apart.
export const ROLES = ['S', 'OH', 'MB', 'OP', 'OH', 'MB'];
export const NUMBERS = [[7, 11, 4, 9, 14, 2, 3], [5, 12, 8, 1, 17, 10, 6]], RESERVES = [[13, 10, 6, 1, 8, 15], [9, 18, 16, 13, 11, 20]];

export const LEVELS = [
  { name: 'Amateur', pass: 0.54, set: 0.58, hit: 0.44, sd: 0.22, block: 0.3, react: 0.32, serve: 0.11, power: 0.62, speed: 0.84, judge: 0.5 },
  { name: 'Club', pass: 0.73, set: 0.76, hit: 0.68, sd: 0.17, block: 0.6, react: 0.26, serve: 0.075, power: 0.74, speed: 0.93, judge: 0.75 },
  { name: 'Pro', pass: 0.86, set: 0.88, hit: 0.84, sd: 0.11, block: 0.9, react: 0.2, serve: 0.05, power: 0.81, speed: 1, judge: 0.95 },
];

export const LENGTHS = [
  { name: 'Official, best of 5', sets: 5 },
  { name: 'Short, best of 3', sets: 3 },
  { name: 'Shorter, one set', sets: 1 },
];

export const SPONSORS = ['KITEWORKS', 'Halden Tea', 'NORDLUFT AIR', 'pebble & pine', 'OCTAVO BANK', 'Juniper Springs', 'TALLYHO TOOLS'];

export const TIPS = [
  'Press as the ring on the floor closes onto the ball. The closer you are, the truer the hit.',
  'Hold a direction as you hit. It decides where the ball goes.',
  'A ring marked OUT is landing outside the lines. Let it drop and take the point.',
  'Jump to block just as the other side swings, not before.',
  'If the block is set in front of you, tip the ball over it.',
  'Stop the serve meter in the yellow band. Past it, the ball flies long.',
  'Back-row players may only spike from behind the three metre line.',
  'The player in the odd shirt is the libero: a passing specialist who may not serve, block or spike.',
  'You have eight seconds to serve after the whistle.',
  'Each team has two time-outs a set. Call one while the ball is dead.',
  'Tired players run slower. Bring on their reserve between rallies: six substitutions a set.',
];

// Places to watch from. Those marked solo look along the court, so they are for one player.
export const CAMERAS = [
  { id: 'tv', name: 'Television' }, { id: 'high', name: 'High above' }, { id: 'low', name: 'Courtside' }, { id: 'net', name: 'At the net' },
  { id: 'end', name: 'Behind your team', solo: true }, { id: 'chase', name: 'Behind your player', solo: true },
];
