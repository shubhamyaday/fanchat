// Video in a browser, through Agora. Used for the web version and for testing the app without phones.
import type { IAgoraRTCClient, ICameraVideoTrack, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { createElement, useEffect, useRef } from 'react';
import { fn, oops } from '../lib/supabase';
import type { Events, Frames } from './types';

const FAKE = process.env.EXPO_PUBLIC_FAKE_VIDEO === '1'; // test builds only
let client: IAgoraRTCClient | null = null, cam: ICameraVideoTrack | null = null, mic: IMicrophoneAudioTrack | null = null, mine: MediaStream | null = null, theirs: MediaStream | null = null;
const changed = new EventTarget(), tell = () => changed.dispatchEvent(new Event('x'));
const videos: Record<string, HTMLVideoElement | null> = {};
const sdk = async () => (await import('agora-rtc-sdk-ng')).default;

export async function prepare() {
  if (mine) return;
  if (FAKE) mine = fake('#1f6f63');
  else {
    try { const A = await sdk(); [mic, cam] = await A.createMicrophoneAndCameraTracks(); mine = new MediaStream([cam.getMediaStreamTrack()]); }
    catch { throw oops('Camera and microphone are blocked. Allow both in your browser settings, then try again.'); }
  }
  tell();
}
export async function join(call: string, ev: Events) {
  await prepare();
  if (FAKE) { setTimeout(() => { theirs = fake('#c8104e'); tell(); ev.onPeer(true); }, 600); return; }
  const A = await sdk(), { appId, token, uid } = await fn('call-token', { call });
  client = A.createClient({ mode: 'rtc', codec: 'vp8' });
  client.on('user-published', async (u, kind) => { await client!.subscribe(u, kind); if (kind === 'audio') u.audioTrack?.play(); else { theirs = new MediaStream([u.videoTrack!.getMediaStreamTrack()]); tell(); ev.onPeer(true); } });
  client.on('user-left', () => ev.onPeer(false));
  await client.join(appId, call, token, uid); await client.publish([mic!, cam!]);
}
export function leave() { theirs = null; client?.leave(); client = null; mic?.setMuted(false); tell(); }
export function stop() { leave(); cam?.close(); mic?.close(); mine?.getTracks().forEach((t) => t.stop()); cam = mic = mine = null; tell(); }
export function mute(on: boolean) { mic?.setMuted(on); }
export async function snap(): Promise<Frames> { return { own: grab(videos.mine), peer: grab(videos.theirs) }; }
function grab(v?: HTMLVideoElement | null) { if (!v?.videoWidth) return null; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); return c.toDataURL('image/jpeg', 0.9); }
function View({ which }: { which: 'mine' | 'theirs' }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const show = () => { const v = ref.current; if (!v) return; v.srcObject = which === 'mine' ? mine : theirs; v.play().catch(() => {}); }; videos[which] = ref.current; show(); changed.addEventListener('x', show); return () => changed.removeEventListener('x', show); }, []);
  return createElement('video', { ref, muted: true, playsInline: true, autoPlay: true, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: which === 'mine' ? 'scaleX(-1)' : undefined } });
}
export const Mine = () => createElement(View, { which: 'mine' });
export const Theirs = () => createElement(View, { which: 'theirs' });
function fake(color: string) {
  const c = document.createElement('canvas'); c.width = c.height = 480; const g = c.getContext('2d')!; const s = c.captureStream(15);
  const t = setInterval(() => { if (!s.active) return clearInterval(t); g.fillStyle = color; g.fillRect(0, 0, 480, 480); g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(240 + Math.sin(Date.now() / 600) * 40, 200, 90, 0, 7); g.fill(); g.fillRect(120, 330, 240, 200); }, 66);
  return s;
}
