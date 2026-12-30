// Demo only: the real app inside a page that has no address of its own, plus messages to the frame around it.
import '@expo/metro-runtime';
import { registerRootComponent } from 'expo';
import { ExpoRoot, router } from 'expo-router';
import { callNow, skip, viewAs } from './supabase';
const ctx = (require as any).context('../src/app', true, /\.[jt]sx?$/);
registerRootComponent(() => <ExpoRoot context={ctx} location="/" />);
addEventListener('message', (e) => { if (e.source !== parent) return; if (e.data === 'skip') skip(); if (e.data === 'fan' || e.data === 'host') { viewAs(e.data); setTimeout(() => router.navigate(e.data === 'host' ? '/studio' : '/'), 150); } });
setInterval(() => { const c = callNow(); parent.postMessage({ call: c?.phase ?? '', left: c?.leftMs ?? 0 }, '*'); }, 300);
(globalThis as any).fanchatSave = (uri: string) => parent.postMessage({ save: uri }, '*');
