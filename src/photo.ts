import type { Backend, Moment } from './types';

/** Copies the current picture from a video element. */
export function grab(video: HTMLVideoElement | null): string | null {
  if (!video?.videoWidth) return null;
  const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement('canvas');
  c.width = video.videoWidth * k; c.height = video.videoHeight * k;
  c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Shrinks a chosen picture to a square-ish portrait for a profile. */
export async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await load(url).catch(() => { throw new Error("That picture couldn't be read. Try a JPG or PNG."); });
  URL.revokeObjectURL(url);
  const c = document.createElement('canvas'); c.width = 640; c.height = 800;
  cover(c.getContext('2d')!, img, 0, 0, 640, 800);
  return c.toDataURL('image/jpeg', 0.85);
}

function cover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.35, sw, sh, x, y, w, h);
}

const cache = new Map<string, Promise<string>>();
/** Draws the finished print: both frames, both names, the date. 1080 x 1350, ready for a post. */
export function print(api: Backend, m: Moment): Promise<string> {
  if (!cache.has(m.id)) {
    const p = draw(api, m); cache.set(m.id, p); p.catch(() => cache.delete(m.id));
  }
  return cache.get(m.id)!;
}
async function draw(api: Backend, m: Moment) {
  await Promise.all([document.fonts.load("700 60px 'Anybody Variable'"), document.fonts.load("500 30px 'Instrument Sans Variable'")]);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1080, 1350);
  let y = 40;
  for (const side of ['host', 'fan'] as const) {
    g.save(); g.beginPath(); g.roundRect(40, y, 1000, 560, 20); g.clip();
    g.fillStyle = '#2b0f26'; g.fillRect(40, y, 1000, 560);
    if (m.frames[side]) { const src = await api.frame(m.id, side); cover(g, await load(src), 40, y, 1000, 560); }
    g.restore(); y += 580;
  }
  g.fillStyle = '#2b0f26'; g.textBaseline = 'alphabetic';
  const names = `${m.host.name} & ${m.fan.name}`;
  let size = 56; do g.font = `700 ${size}px 'Anybody Variable'`; while (g.measureText(names).width > 1000 && --size > 22);
  g.fillText(names, 40, 1262);
  g.font = "500 30px 'Instrument Sans Variable'"; g.fillStyle = '#6a5065';
  g.fillText(new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 40, 1310);
  g.textAlign = 'right'; g.fillStyle = '#c8104e'; g.font = "700 30px 'Anybody Variable'"; g.fillText('Fanchat', 1040, 1310);
  return c.toDataURL('image/jpeg', 0.92);
}
export const fileName = (m: Moment) => `Fanchat ${m.host.name} and ${m.fan.name}.jpg`.replace(/[^\p{L}\p{N} ._-]/gu, '');
