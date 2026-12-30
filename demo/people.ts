// Drawn, invented people for the demo.
export type Look = { name: string; handle: string; category?: string; bio?: string; asks?: string; skin: string; hair: string; style: 'long' | 'short' | 'bun' | 'curly' | 'crop'; top: string; bg: string; prop: string; glasses?: boolean; beard?: boolean };
export const SAMPLE_HOSTS: Look[] = [
  { name: 'Meher Vasant', handle: 'mehersings', category: 'Singer', bio: 'Indie pop from Pune. Ask me about songwriting, or make me hum your ringtone.', skin: '#c98d62', hair: '#241018', style: 'long', top: '#ffd21f', bg: '#c8104e', prop: '#8f0a37' },
  { name: 'Dev Raghunath', handle: 'devdoesjokes', category: 'Stand-up comedian', bio: 'I will roast your playlist in under 60 seconds.', skin: '#a96b42', hair: '#17100e', style: 'short', top: '#f4f0ea', bg: '#1f6f63', prop: '#144e46', beard: true },
  { name: 'Lina Okafor', handle: 'linalifts', category: 'Fitness creator', bio: 'Form checks, first pull-ups and honest rest days.', skin: '#7b4a2e', hair: '#1a0f0c', style: 'bun', top: '#2d5fd0', bg: '#f39a3d', prop: '#d67a1c' },
  { name: 'Arjun Thakkar', handle: 'arjuncooks', category: 'Home chef', bio: 'Weeknight dinners with six ingredients.', skin: '#bd8157', hair: '#2a1a14', style: 'curly', top: '#fff', bg: '#7fb7e6', prop: '#5a97cb', glasses: true },
  { name: 'Sofia Lindqvist', handle: 'sofiadraws', category: 'Illustrator', bio: 'Sketchbook tours and pencil opinions.', skin: '#edc4a4', hair: '#b5542a', style: 'crop', top: '#2b0f26', bg: '#cdbcf2', prop: '#a893dd', glasses: true },
];
const F = (name: string, asks: string, skin: string, hair: string, style: Look['style'], top: string, bg: string, x: Partial<Look> = {}): Look => ({ name, handle: name.toLowerCase().replace(/\W+/g, '_'), asks, skin, hair, style, top, bg, prop: '#00000018', ...x });
export const SAMPLE_FANS: Look[] = [
  F('Riya Menon', 'What was the first song you ever wrote about?', '#c08457', '#1f1210', 'long', '#1f6f63', '#ffe3a1'),
  F('Kabir Anand', '', '#b17749', '#1b1311', 'short', '#c8104e', '#bcd9ee', { beard: true }),
  F('Zoya Farhan', 'How do you stay calm before going on stage?', '#d6a27c', '#3a2018', 'bun', '#2d5fd0', '#f7c5d3'),
  F('Tomás Rivera', 'Any advice for someone posting their first video?', '#c99368', '#2b1a12', 'curly', '#f39a3d', '#c4e3d0'),
  F('Ishaan Deol', '', '#a3683f', '#120c0b', 'short', '#6d4bc4', '#f1dcc1', { glasses: true }),
  F('Nora Whitfield', "What's one thing fans get wrong about your job?", '#efcbb0', '#8a5a2b', 'long', '#2b0f26', '#cfe0a8'),
  F('Amara Nwosu', 'Can you say happy birthday to my sister Ada?', '#6f4229', '#17100d', 'curly', '#ffd21f', '#e3c4ea'),
  F('Pranav Joshi', '', '#b67d53', '#191110', 'crop', '#1c7ba8', '#ffd0b5', { glasses: true }),
  F('Mei Tanaka', 'Which city should you visit next?', '#e8be98', '#15100f', 'crop', '#d0453a', '#bfe2e2'),
];
export const YOU: Look = { name: 'You', handle: 'you', skin: '#c79064', hair: '#33201a', style: 'short', top: '#c8104e', bg: '#ffe9b8', prop: '#f5cf77' };

function draw(g: CanvasRenderingContext2D, l: Look, t: number, smile: number, talk: number) {
  const W = 960, H = 720; g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = l.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = l.prop; g.beginPath(); g.roundRect(70, 60, 210, 270, 14); g.fill(); g.beginPath(); g.arc(800, 190, 95, 0, 7); g.fill(); g.fillRect(0, 590, W, 130);
  const seed = l.name.length, sway = Math.sin(t / 1400 + seed) * 7, bob = Math.sin(t / 900 + seed) * 4;
  g.translate(480 + sway, 370 + bob); g.rotate(sway / 420);
  const skin = l.skin, dark = '#2b0f26', E = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  if (l.style === 'long') { g.fillStyle = l.hair; g.beginPath(); g.roundRect(-172, -190, 344, 440, [170, 170, 60, 60]); g.fill(); }
  if (l.style === 'bun') E(0, -230, 72, 66, l.hair);
  if (l.style === 'curly') for (let i = 0; i < 11; i++) { const a = Math.PI + (i / 10) * Math.PI; E(Math.cos(a) * 142, -70 + Math.sin(a) * 125, 62, 62, l.hair); }
  g.fillStyle = l.top; g.beginPath(); g.moveTo(-290, 420); g.bezierCurveTo(-280, 220, -170, 190, -70, 170); g.lineTo(70, 170); g.bezierCurveTo(170, 190, 280, 220, 290, 420); g.fill();
  g.fillStyle = skin; g.beginPath(); g.roundRect(-56, 90, 112, 120, [0, 0, 56, 56]); g.fill(); g.fillStyle = '#00000022'; g.beginPath(); g.ellipse(0, 128, 56, 26, 0, 0, Math.PI); g.fill();
  E(-134, -20, 24, 34, skin); E(134, -20, 24, 34, skin); E(0, -24, 134, 164, skin);
  g.fillStyle = l.hair;
  if (l.beard) { g.beginPath(); g.moveTo(-133, -10); g.bezierCurveTo(-130, 190, 130, 190, 133, -10); g.bezierCurveTo(100, 40, 60, 34, 0, 34); g.bezierCurveTo(-60, 34, -100, 40, -133, -10); g.fill(); }
  g.beginPath();
  if (l.style === 'crop') { g.moveTo(-142, 20); g.bezierCurveTo(-180, -280, 180, -280, 142, 20); g.bezierCurveTo(126, -60, 110, -84, 60, -92); g.lineTo(-110, -78); g.bezierCurveTo(-130, -50, -134, -20, -142, 20); }
  else if (l.style === 'long') { g.moveTo(-140, 10); g.bezierCurveTo(-178, -272, 178, -272, 140, 10); g.bezierCurveTo(120, -70, 70, -120, 10, -132); g.bezierCurveTo(-50, -120, -118, -70, -140, 10); }
  else { g.moveTo(-138, -40); g.bezierCurveTo(-176, -262, 176, -262, 138, -40); g.bezierCurveTo(120, -96, 90, -118, 40, -122); g.lineTo(-70, -116); g.bezierCurveTo(-110, -104, -126, -80, -138, -40); }
  g.fill();
  const blink = (t + seed * 700) % 3900 < 130 ? 0.12 : 1 - smile * 0.35;
  for (const x of [-52, 52]) { E(x, -22, 13, 16 * blink, dark); g.strokeStyle = l.hair; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 24, -62 - smile * 8); g.quadraticCurveTo(x, -76 - smile * 10, x + 24, -62 - smile * 8); g.stroke(); }
  if (l.glasses) { g.strokeStyle = dark; g.lineWidth = 6; for (const x of [-52, 52]) { g.beginPath(); g.arc(x, -20, 38, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-14, -22); g.lineTo(14, -22); g.stroke(); }
  g.strokeStyle = '#0000002e'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(16, 22, -2, 26); g.stroke();
  if (smile) { g.globalAlpha = smile * 0.35; E(-86, 26, 24, 16, '#e0506a'); E(86, 26, 24, 16, '#e0506a'); g.globalAlpha = 1; }
  const w = 34 + smile * 30, open = Math.max(talk * 20, smile * 38);
  g.fillStyle = '#6d1328'; g.strokeStyle = l.beard ? '#e6a79a' : '#8c2a3a'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(-w, 62); g.quadraticCurveTo(0, 70 + smile * 8, w, 62); g.quadraticCurveTo(0, 74 + open * 1.7, -w, 62); g.fill();
  if (smile > 0.5) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-w + 8, 66); g.quadraticCurveTo(0, 74, w - 8, 66); g.quadraticCurveTo(0, 96, -w + 8, 66); g.fill(); }
  else if (open < 4) { g.beginPath(); g.moveTo(-w, 62); g.quadraticCurveTo(0, 80, w, 62); g.stroke(); }
}
export function still(l: Look) {
  const c = document.createElement('canvas'); c.width = 960; c.height = 720; draw(c.getContext('2d')!, l, 0, 0.75, 0);
  const o = document.createElement('canvas'); o.width = 512; o.height = 640; o.getContext('2d')!.drawImage(c, 192, 0, 576, 720, 0, 0, 512, 640);
  return o.toDataURL('image/jpeg', 0.85);
}
export function faceStream(l: Look, speaks: boolean, call: () => any): MediaStream {
  const c = document.createElement('canvas'); c.width = 960; c.height = 720; const g = c.getContext('2d')!;
  let smile = 0;
  const frame = () => {
    const t = performance.now(), k = call(), grin = k?.phase === 'live' && k.until - t < 5000;
    smile += ((grin ? 1 : 0.15) - smile) * 0.12;
    draw(g, l, t, smile, speaks && k?.phase === 'live' && !grin ? Math.max(0, Math.sin(t / 90) * Math.sin(t / 700)) : 0);
  };
  frame();
  const stream = c.captureStream(24), timer = setInterval(() => { stream.active ? frame() : clearInterval(timer); }, 42);
  return stream;
}
