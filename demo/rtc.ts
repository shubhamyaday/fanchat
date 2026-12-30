// Demo only: stands in for src/call/rtc. Drawn people on canvas instead of cameras.
import { createElement, useEffect, useRef } from 'react';
import { faceStream } from './people';
import { callNow, looks, viewing } from './supabase';
let mine: MediaStream | null = null, theirs: MediaStream | null = null; const videos: Record<string, HTMLVideoElement | null> = {}, bus = new EventTarget(), tell = () => bus.dispatchEvent(new Event('x'));
const now = () => { const c = callNow(); return c && { phase: c.phase, until: performance.now() + c.leftMs }; };
const end = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
export async function prepare() { mine ??= faceStream(looks.get(viewing())!, false, now); tell(); }
export async function join(_call: string, ev: { onPeer: (h: boolean) => void }) { await prepare(); const who = callNow().peer.id; setTimeout(() => { theirs = faceStream(looks.get(who)!, true, now); tell(); ev.onPeer(true); }, 900); }
export function leave() { end(theirs); theirs = null; } export function stop() { leave(); end(mine); mine = null; } export function mute() {}
const grab = (v?: HTMLVideoElement | null) => { if (!v?.videoWidth) return null; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); return c.toDataURL('image/jpeg', 0.9); };
export const snap = async () => ({ own: grab(videos.mine), peer: grab(videos.theirs) });
function View({ which }: { which: 'mine' | 'theirs' }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = ref.current!, show = () => { v.srcObject = which === 'mine' ? mine : theirs; v.play().catch(() => {}); }; videos[which] = v; show(); bus.addEventListener('x', show); return () => bus.removeEventListener('x', show); }, []);
  return createElement('video', { ref, muted: true, playsInline: true, autoPlay: true, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: which === 'mine' ? 'scaleX(-1)' : undefined } });
}
export const Mine = () => createElement(View, { which: 'mine' }); export const Theirs = () => createElement(View, { which: 'theirs' });
