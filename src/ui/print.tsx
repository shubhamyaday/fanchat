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
  return <View ref={innerRef} collapsable={false} accessible accessibilityLabel={`Photo of ${m.host.name} and ${m.fan.name}`} style={{ width: w, height: w * 1.25, backgroundColor: C.white, padding: 40 * k, gap: 20 * k }}>
    {[0, 1].map((i) => <View key={i} style={{ height: 560 * k, borderRadius: 20 * k, overflow: 'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>{src?.[i] ? <Image source={src[i]!} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={{ top: '35%', left: '50%' }} onLoad={done} onError={() => setBad(true)} /> : bad && i === 0 ? <T v="small" c={C.white} center>Couldn't load this photo</T> : null}</View>)}
    <View style={{ flex: 1, justifyContent: 'center' }}><Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.head, fontSize: 52 * k, color: C.ink }}>{m.host.name} & {m.fan.name}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text allowFontScaling={false} style={{ fontFamily: F.body, fontSize: 30 * k, color: C.mute }}>{new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</Text><Text allowFontScaling={false} style={{ fontFamily: F.head, fontSize: 30 * k, color: C.rasp }}>Fanchat</Text></View></View>
  </View>;
}
export function PhotoCard({ m, w, dark }: { m: Moment; w: number; dark?: boolean }) {
  const ref = useRef<any>(null), [ready, setReady] = useState(false);
  const make = () => captureRef(ref, { format: 'jpg', quality: 0.95, width: 1080, height: 1350, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
  const run = (f: (uri: string) => Promise<any>) => async () => { try { await f(await make()); } catch (e) { console.warn(e); toast("The photo couldn't be saved. Try again."); } };
  const save = run(async (uri) => {
    if (Platform.OS === 'web') { const a = document.createElement('a'); a.href = uri; a.download = 'Fanchat photo.jpg'; a.click(); return; }
    if (Platform.OS === 'ios' || Number(Platform.Version) < 29) { const p = await requestPermissionsAsync(true); if (!p.granted) return toast('Allow photo access in your phone settings to save this.'); }
    await Asset.create(uri.startsWith('file://') ? uri : `file://${uri}`); toast('Saved to your phone.');
  });
  return <View style={{ alignItems: 'center', gap: 18 }}><View style={{ borderRadius: 6, overflow: 'hidden' }}><Print m={m} w={w} innerRef={ref} onReady={() => setReady(true)} /></View>
    <View style={[row, { justifyContent: 'center' }]}><Button label="Save photo" look="primary" busy={!ready} onPress={save} />{Platform.OS !== 'web' && ready && <Button label="Share" look={dark ? 'white' : 'plain'} onPress={run((uri) => Sharing.shareAsync(uri.startsWith('file://') ? uri : `file://${uri}`, { mimeType: 'image/jpeg', dialogTitle: 'Share your photo' }))} />}</View></View>;
}
