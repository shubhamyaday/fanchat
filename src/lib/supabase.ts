import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const ready = !!url && !!key;
export const db = createClient(url || 'http://localhost', key || 'missing', { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } });
if (Platform.OS !== 'web') AppState.addEventListener('change', (s) => (s === 'active' ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh()));

/** The database writes its own plain messages (code P0001). Anything else gets a general one. */
export function say(e: any): string {
  if (e?.code === 'P0001') return e.message;
  const m = String(e?.message ?? '');
  if (/invalid login/i.test(m)) return "That email and password don't match.";
  if (/already registered/i.test(m)) return 'There is already an account with that email. Sign in instead.';
  if (/not confirmed/i.test(m)) return 'Confirm your email first. Check your inbox for our link.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a few minutes, then try again.';
  if (/password/i.test(m) || e?.friendly) return m;
  if (/fetch|network/i.test(m)) return "Can't reach Fanchat. Check your connection.";
  console.warn(e);
  return 'Something went wrong. Try again.';
}
export const oops = (message: string) => Object.assign(new Error(message), { friendly: true });
export async function rpc<T = any>(name: string, args?: Record<string, any>): Promise<T> { const { data, error } = await db.rpc(name, args); if (error) throw error; return data as T; }
export async function fn<T = any>(name: string, body: any = {}): Promise<T> {
  const { data, error } = await db.functions.invoke(name, { body });
  if (error) { const m = await (error as any).context?.json?.().catch(() => null); throw m?.error ? oops(m.error) : error; }
  return data as T;
}
export const faceUrl = (photo: string) => db.storage.from('faces').getPublicUrl(photo).data.publicUrl;
const links = new Map<string, { url: string; until: number }>();
export async function frameUrl(path: string) {
  const hit = links.get(path); if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await db.storage.from('moments').createSignedUrl(path, 3600); if (error) throw error;
  links.set(path, { url: data.signedUrl, until: Date.now() + 3e6 }); return data.signedUrl;
}
