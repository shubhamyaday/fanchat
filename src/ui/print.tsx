// The finished photo: both frames, both names, the date. Saved at 1080 x 1350, the size of a tall Instagram post.
import { Image } from 'expo-image';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { C, F } from '../lib/theme';
import { toast } from '../lib/store';
import { frameUrl } from '../lib/supabase';
import type { Moment } from '../lib/types';
import { Button, row, T } from './kit';

const paths = (m: Moment) => [m.hostFrame && `${m.id}/host-${m.hostFrame}.jpg`, m.fanFrame && `${m.id}/fan-${m.fanFrame}.jpg`];
export function Print({ m, w, onReady, innerRef }: { m: Moment; w: number; onReady?: () => void; innerRef?: any }) {
  const [src, setSrc] = useState<(string | null)[] | null>(null), [bad, setBad] = useState(false), loaded = useRef(0), k = w / 1080;
  useEffect(() => { let on = true; Promise.all(paths(m).map((p) => (p ? frameUrl(p) : null))).then((u) => { if (on) { setSrc(u); if (!u.some(Boolean)) onReady?.(); } }, () => on && setBad(true)); return () => { on = false; }; }, [m.id]);
  const done = () => { if (++loaded.current >= (src?.filter(Boolean).length ?? 9)) onReady?.(); };
  return <View ref={innerRef} collapsable={false} accessible accessibilityLabel={`Photo of ${m.host.name} and ${m.fan.name}`} style={{ width: w, height: w * 1.25, backgroundColor: C.white, padding: 40 * k, gap: 14 * k }}>
    {[0, 1].map((i) => <View key={i} style={{ height: 560 * k, overflow: 'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>{src?.[i] ? <Image source={src[i]!} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={{ top: '35%', left: '50%' }} onLoad={done} onError={() => setBad(true)} /> : bad && i === 0 ? <T v="small" c={C.white} center>Couldn't load this photo</T> : null}</View>)}
    <View style={{ flex: 1, justifyContent: 'center' }}><Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.display, fontSize: 82 * k, lineHeight: 82 * k, color: C.ink }}>{m.host.name} & {m.fan.name}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text allowFontScaling={false} style={{ fontFamily: F.body, fontSize: 30 * k, color: C.mute }}>{new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</Text><Text allowFontScaling={false} style={{ fontFamily: F.bold, fontSize: 30 * k, color: C.ink }}>Fanchat</Text></View></View>
  </View>;
}
export function PhotoCard({ m, w }: { m: Moment; w: number }) {
  const ref = useRef<any>(null), [ready, setReady] = useState(false);
  const make = () => (Platform.OS === 'web' ? drawForWeb(m) : captureRef(ref, { format: 'jpg', quality: 0.95, width: 1080, height: 1350, result: 'tmpfile' }));
  const run = (f: (uri: string) => Promise<any>) => async () => { try { await f(await make()); } catch (e) { console.warn(e); toast("The photo couldn't be saved. Try again."); } };
  const save = run(async (uri) => {
    if (Platform.OS === 'web') { if ((globalThis as any).fanchatSave) return (globalThis as any).fanchatSave(uri); const a = document.createElement('a'); a.href = uri; a.download = 'Fanchat photo.jpg'; a.click(); return; }
    if (Platform.OS === 'ios' || Number(Platform.Version) < 29) { const p = await requestPermissionsAsync(true); if (!p.granted) return toast('Allow photo access in your phone settings to save this.'); }
    await Asset.create(uri.startsWith('file://') ? uri : `file://${uri}`); toast('Saved to your phone.');
  });
  return <View style={{ alignItems: 'center', gap: 18 }}><Print m={m} w={w} innerRef={ref} onReady={() => setReady(true)} />
    <View style={[row, { justifyContent: 'center' }]}><Button label="Save photo" look="primary" busy={!ready} onPress={save} />{Platform.OS !== 'web' && ready && <Button label="Share" onPress={run((uri) => Sharing.shareAsync(uri.startsWith('file://') ? uri : `file://${uri}`, { mimeType: 'image/jpeg', dialogTitle: 'Share your photo' }))} />}</View></View>;
}

/** Browsers can't photograph a view reliably, so the web version draws the same print on a canvas. Keep it in step with Print. */
async function drawForWeb(m: Moment): Promise<string> {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d')!; g.fillStyle = C.white; g.fillRect(0, 0, 1080, 1350);
  for (const [i, path] of paths(m).entries()) {
    const y = 40 + i * 574; g.fillStyle = C.ink; g.fillRect(40, y, 1000, 560); if (!path) continue;
    const img = document.createElement('img'); img.crossOrigin = 'anonymous'; img.src = await frameUrl(path); await img.decode();
    const k = Math.max(1000 / img.width, 560 / img.height), sw = 1000 / k, sh = 560 / k; g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.35, sw, sh, 40, y, 1000, 560);
  }
  let size = 82; const names = `${m.host.name} & ${m.fan.name}`; g.fillStyle = C.ink; do g.font = `${size}px ${F.display}`; while (g.measureText(names).width > 1000 && --size > 30); g.fillText(names, 40, 1258);
  g.font = `30px ${F.bold}`; g.textAlign = 'right'; g.fillText('Fanchat', 1040, 1308); g.font = `30px ${F.body}`; g.textAlign = 'left'; g.fillStyle = C.mute; g.fillText(new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 40, 1308);
  return c.toDataURL('image/jpeg', 0.95);
}
