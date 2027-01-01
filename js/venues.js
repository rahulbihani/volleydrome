// Ten well-known arenas in ten countries, and one that is made up. The names and cities are real.
// The looks are this game's own impressions, not measured copies, and carry no logos.
// upper: rows in the top tier. full: how many seats are taken. roof: see roofs in js/arena.js. floor: free zone, back court, front court, border.
export const VENUES = [
  { name: 'Indira Gandhi Arena', city: 'New Delhi', code: 'IND', upper: 11, full: 0.95, roof: 'dome', ribs: 32, tone: '#8a7f74', line: '#d8c7ac', seats: ['#d9772b', '#1f7a4d'], wall: '#3a2a20', lamp: '#fff1dc', floor: ['#2f5fae', '#e08a3c', '#cf6f24'], band: '#1f7a4d' },
  { name: 'Ariake Arena', city: 'Tokyo', code: 'JPN', upper: 11, full: 0.97, roof: 'dip', ribs: 26, tone: '#7d8189', line: '#eceff4', seats: ['#2b2f3a', '#8f959f'], wall: '#23262e', lamp: '#f6f8ff', floor: ['#b9384a', '#e9b98a', '#dba06a'], band: '#e8e9ee' },
  { name: 'Maracanãzinho', city: 'Rio de Janeiro', code: 'BRA', upper: 9, full: 0.97, roof: 'dome', ribs: 48, tone: '#5c6f63', line: '#cfe3c8', seats: ['#0f8a4a', '#e6c229'], wall: '#123524', lamp: '#fff6df', floor: ['#1c7a4c', '#f0a24a', '#e2892e'], band: '#e6c229' },
  { name: 'Spodek', city: 'Katowice', code: 'POL', upper: 10, full: 0.98, roof: 'saucer', ribs: 60, tone: '#3d4048', line: '#b9c2d2', seats: ['#b3202c', '#d9dce2'], wall: '#1b1d23', lamp: '#eef3ff', floor: ['#a3202f', '#e6a05e', '#d68a45'], band: '#eceef2' },
  { name: 'Palazzo dello Sport', city: 'Rome', code: 'ITA', upper: 10, full: 0.93, roof: 'dome', ribs: 72, tone: '#b3aca0', line: '#f1ece1', seats: ['#2a6fb5', '#7fb2dc'], wall: '#4a4640', lamp: '#fff3e0', floor: ['#3b8fd0', '#e2b184', '#d29763'], band: '#1d4f86' },
  { name: 'Bercy Arena', city: 'Paris', code: 'FRA', upper: 11, full: 0.98, roof: 'truss', tone: '#22252e', seats: ['#3a2f55', '#5b4a86'], wall: '#14131c', lamp: '#f4f0ff', floor: ['#4b3a86', '#e3a06f', '#d5864e'], band: '#e84f7d' },
  { name: 'The Pyramid', city: 'Long Beach', code: 'USA', upper: 3, full: 0.9, roof: 'pyramid', ribs: 14, tone: '#1f3f78', line: '#7fa5dd', seats: ['#1d1f26', '#d9a520'], wall: '#101a30', lamp: '#fdf8ea', floor: ['#1c1e25', '#d8a262', '#c98c48'], band: '#d9a520' },
  { name: 'Belgrade Arena', city: 'Belgrade', code: 'SRB', upper: 13, full: 0.98, roof: 'truss', tone: '#4a4f5c', seats: ['#24407c', '#b3202c'], wall: '#161a26', lamp: '#f2f5ff', floor: ['#27457f', '#dc9a68', '#cb8049'], band: '#b3202c' },
  { name: 'Capital Indoor Stadium', city: 'Beijing', code: 'CHN', upper: 11, full: 0.96, roof: 'flat', ribs: 20, tone: '#6d6f76', line: '#f0e3c0', seats: ['#c4281c', '#e3b341'], wall: '#33191a', lamp: '#fff4dd', floor: ['#c23a2c', '#eab27a', '#dc985a'], band: '#e3b341' },
  { name: 'Indoor Stadium Huamark', city: 'Bangkok', code: 'THA', upper: 5, full: 0.97, roof: 'dome', ribs: 40, tone: '#55507a', line: '#c9c2ea', seats: ['#34307c', '#d8d9e4'], wall: '#1d1a3a', lamp: '#fbf6ff', floor: ['#39348a', '#e8a25c', '#d98a40'], band: '#d3283a' },
  { name: 'Volleydrome Arena', city: 'Harbour City', upper: 11, full: 0.95, roof: 'truss', tone: '#1a1d25', seats: ['#234a92', '#1c3a72'], wall: '#0d1526', lamp: '#fff8ee', floor: null, band: null },
];
