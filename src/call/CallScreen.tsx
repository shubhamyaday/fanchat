import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Flag, Mic, MicOff } from 'lucide-react-native';
import { router } from 'expo-router';
import { act, first, refresh, toast, useLeft, useStore } from '../lib/store';
import { db, rpc, say } from '../lib/supabase';
import type { Call, Face } from '../lib/types';
import { C, F } from '../lib/theme';
import { Button, IconButton, Portrait, row, Sheet, T } from '../ui/kit';
import { PhotoCard } from '../ui/print';
import { openReport } from '../ui/report';
import * as rtc from './rtc';

const buzz = (hard = false) => { if (Platform.OS !== 'web') hard ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); };

export function YourTurn({ call }: { call: Call }) {
  useKeepAwake();
  const left = useLeft(call.until), [error, setError] = useState('');
  useEffect(() => { buzz(true); const t = setInterval(() => buzz(), 1500); return () => clearInterval(t); }, []);
  return <SafeAreaView style={[StyleSheet.absoluteFill, s.center, { backgroundColor: C.rasp }]} accessibilityViewIsModal>
    <Portrait who={call.peer} w={180} r={24} /><T v="h1" c={C.white} center>{call.peer.name} is ready for you</T>
    <T v="lead" c={C.white} center>{error || (call.question ? `You asked: ${call.question}` : "You're just saying hi.")}</T>
    <Button label={error ? 'Try camera again' : `Join now (${Math.ceil(left / 1000)})`} look="flash" style={{ minWidth: 240 }} onPress={async () => { try { await rtc.prepare(); setError(''); await act('accept_call'); } catch (e) { setError(say(e)); } }} />
    <Button label="Skip my turn and leave the line" look="ghostWhite" onPress={() => act('hang_up')} />
  </SafeAreaView>;
}

export function CallScreen({ call, onPhoto }: { call: Call; onPhoto: (id: string) => void }) {
  useKeepAwake();
  const me = useStore().state!.me!, { width, height } = useWindowDimensions();
  const [here, setHere] = useState(false), [ready, setReady] = useState(false), [quiet, setQuiet] = useState(false), [ending, setEnding] = useState(false), [error, setError] = useState('');
  const live = call.phase === 'live', isHost = call.role === 'host', name = first(call.peer.name);
  const left = useLeft(call.until, 100), secs = Math.ceil(left / 1000), smile = live && secs <= 5, flash = live && left <= 0;
  const connected = useRef(false), shot = useRef(false), white = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let on = true;
    rtc.join(call.id, { onPeer: (h) => { if (!on) return; setHere(h); if (h && !connected.current) { connected.current = true; beat(); } } }).then(() => on && setReady(true), (e) => on && setError(say(e)));
    const beat = () => rpc('beat', { call: call.id, connected: connected.current }).then(() => { if (!live) refresh(); }, () => {});
    beat(); const t = setInterval(beat, 4000);
    return () => { on = false; clearInterval(t); rtc.leave(); };
  }, [call.id]);
  useEffect(() => { if (smile && !flash) buzz(); }, [smile && secs]);
  useEffect(() => { // the photo moment: both phones save what they see at zero
    if (!flash || shot.current) return;
    shot.current = true; onPhoto(call.id); buzz(true);
    white.setValue(1); Animated.timing(white, { toValue: 0, duration: 700, useNativeDriver: Platform.OS !== 'web' }).start();
    const mine = isHost ? 'host' : 'fan', other = isHost ? 'fan' : 'host';
    rtc.snap().then(async (f) => {
      const put = async (uri: string | null, file: string) => { if (!uri) return false; const { error } = await db.storage.from('moments').upload(`${call.id}/${file}.jpg`, await (await fetch(uri)).arrayBuffer(), { contentType: 'image/jpeg' }); if (error) console.warn(error); return !error; };
      const [own, peer] = await Promise.all([put(f.own, `${mine}-own`), put(f.peer, `${other}-peer`)]);
      if (own || peer) await rpc('add_photo', { call: call.id, own, peer });
      refresh();
    }).catch(console.warn);
  }, [flash]);

  const wide = width > height, bg = smile ? C.flash : C.ink, fg = smile ? C.ink : C.white;
  const tag = (t: string) => <View style={s.tag}><T v="small" c={C.white} style={{ fontFamily: F.mid }}>{t}</T></View>;
  return <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: bg, padding: 12, gap: 10 }]} accessibilityViewIsModal>
    <View style={{ flex: 1, gap: 8, flexDirection: wide ? 'row' : 'column' }}>
      <View style={s.pane}>{here ? <rtc.Theirs /> : <View style={s.center}><Portrait who={call.peer} w={88} />{error ? <T c={C.white} center>{error}</T> : <><ActivityIndicator color={C.white} /><T c={C.white} center>{live ? `Waiting for ${name} to come back` : `Connecting to ${name}`}</T></>}</View>}{tag(call.peer.name)}</View>
      <View style={[s.clock, wide && { width: 170, height: undefined, flexDirection: 'column' }]} accessibilityLiveRegion={smile ? 'assertive' : 'none'}>
        {smile ? <><T v="h1" c={fg}>{flash ? 'Got it!' : 'Smile!'}</T>{!flash && <T allowFontScaling={false} c={fg} style={s.big}>{secs}</T>}</> : live ? <T allowFontScaling={false} c={fg} accessibilityLabel={`${secs} seconds left`} style={s.num}>{secs}</T> : <T v="strong" c={fg} center>Your minute starts when you both connect</T>}
        {live && <View style={[s.bar, { backgroundColor: smile ? C.ink : C.flash, width: `${Math.min(100, (left / 60000) * 100)}%` }]} />}
      </View>
      <View style={s.pane}>{ready && <rtc.Mine />}{tag('You')}</View>
    </View>
    <View><T v="strong" c={fg}>{call.question ? (isHost ? `${name} asks` : 'You asked') : isHost ? `${name} is just saying hi` : 'Say hi!'}</T>{!!call.question && <T c={fg} numberOfLines={3}>{call.question}</T>}</View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <IconButton label={quiet ? 'Unmute' : 'Mute'} icon={quiet ? MicOff : Mic} bg={C.white} onPress={() => { rtc.mute(!quiet); setQuiet(!quiet); }} />
      <IconButton label={`Report ${name}`} icon={Flag} bg={C.white} onPress={() => openReport(call.peer)} />
      {isHost && live && !smile && <Button label="Finish with photo" look="white" small style={{ flexGrow: 1 }} onPress={() => act('wrap_up')} />}
      <Button label={isHost ? 'End call' : 'Leave'} look="danger" small style={{ flexGrow: 1 }} onPress={() => setEnding(true)} />
    </View>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.white, opacity: white }]} />
    <Sheet open={ending} onClose={() => setEnding(false)} title={isHost ? 'End this call now?' : 'Leave the call?'}>
      <T>{isHost ? `This ends the call without a photo. ${name} can't come back unless they join the line again.` : "You won't get a photo, and you'll need to join the line again for another turn."}</T>
      <Button label={isHost ? 'End now' : 'Leave now'} look="danger" wide onPress={() => act('hang_up')} />
      <Button label={`${isHost ? 'End' : 'Leave'} now and block ${name}`} wide onPress={() => act('block_user', { who: call.peer.id })} />
      <Button label="Stay on the call" look="ghost" wide onPress={() => setEnding(false)} />
    </Sheet>
  </SafeAreaView>;
}

export function AfterCall({ id, host, onClose }: { id: string; host: Face; onClose: () => void }) {
  const m = useStore().state!.moments.find((x) => x.id === id), { width, height } = useWindowDimensions(), w = Math.min(width - 72, 340, (height * 0.5) / 1.25), [late, setLate] = useState(false);
  useEffect(() => { const p = setInterval(refresh, 2000), t = setTimeout(() => setLate(true), 15000); return () => { clearInterval(p); clearTimeout(t); }; }, []);
  return <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: C.ink }]} accessibilityViewIsModal><ScrollView contentContainerStyle={[s.center, { flex: undefined, flexGrow: 1 }]}>
    <T v="h1" c={C.white} center>{m ? `You met ${host.name}` : late ? 'Your photo is taking a while' : 'Making your photo'}</T>
    {m ? <PhotoCard m={m} w={w} dark /> : <View style={{ width: w, height: w * 1.25, backgroundColor: C.white, borderRadius: 6, alignItems: 'center', justifyContent: 'center', padding: 20 }}>{late ? <T center>If it arrives, it will be in your Photos.</T> : <ActivityIndicator color={C.rasp} size="large" />}</View>}
    {m && <T c={C.onInk}>It's saved in your Photos too.</T>}
    <View style={row}><Button label={m ? 'Done' : 'Close'} look="ghostWhite" onPress={() => { onClose(); router.navigate(m ? '/photos' : '/'); }} /><Button label={`Report ${first(host.name)}`} look="ghostWhite" onPress={() => openReport(host)} /></View>
  </ScrollView></SafeAreaView>;
}
/** Tells the fan why a call stopped when there was no photo. */
export const ended = (c: Call) => toast(`Your call with ${c.peer.name} ended.`);

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }, pane: { flex: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: C.plum },
  tag: { position: 'absolute', left: 12, bottom: 10, backgroundColor: '#2b0f26cc', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  clock: { height: 76, flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'center' }, num: { fontFamily: F.display, fontSize: 56, lineHeight: 64 }, big: { fontFamily: F.display, fontSize: 72, lineHeight: 78 }, bar: { position: 'absolute', left: 0, bottom: 0, height: 5, borderRadius: 5 },
});
