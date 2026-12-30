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
import { C, F, paper } from '../lib/theme';
import { Button, IconButton, Portrait, row, Sheet, T } from '../ui/kit';
import { PhotoCard } from '../ui/print';
import { openReport } from '../ui/report';
import * as rtc from './rtc';

const buzz = (hard = false) => { if (Platform.OS !== 'web') hard ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); };

export function YourTurn({ call }: { call: Call }) {
  useKeepAwake();
  const left = useLeft(call.until), [error, setError] = useState('');
  useEffect(() => { buzz(true); const t = setInterval(() => buzz(), 1500); return () => clearInterval(t); }, []);
  const short = useWindowDimensions().height < 700; // the button stays in view on small phones: there are only 30 seconds to press it
  return <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: paper(call.peer) }]} accessibilityViewIsModal><View style={{ flex: 1, padding: 20, gap: 10, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
    <ScrollView contentContainerStyle={{ gap: 14 }}>{!!call.peer.photo && <Portrait who={call.peer} w={short ? 84 : 132} h={short ? 105 : 165} />}<T v={short ? 'h1' : 'hero'}>{call.peer.name} is ready for you</T><T v="lead">{error || call.question || "No question. You're just saying hi."}</T></ScrollView>
    <T allowFontScaling={false} accessibilityLabel={`${Math.ceil(left / 1000)} seconds to join`} style={{ fontFamily: F.display, fontSize: short ? 90 : 150, lineHeight: short ? 86 : 142 }}>{Math.ceil(left / 1000)}</T>
    <Button label={error ? 'Try camera again' : 'Join the call'} look="primary" wide onPress={async () => { try { await rtc.prepare(); setError(''); await act('accept_call'); } catch (e) { setError(say(e)); } }} /><Button label="Skip and leave the line" look="text" wide onPress={() => act('hang_up')} />
  </View></SafeAreaView>;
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

  // For the countdown the screen goes white around both pictures, so the phone lights the faces for the photo.
  const wide = width > height, bg = smile ? C.white : C.ink, fg = smile ? C.ink : C.white;
  const pane = (kids: any, who: string) => <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#1f1f1f' }}>{kids}<View style={s.tag}><T v="small" c={C.white} style={{ fontFamily: F.bold }}>{who}</T></View></View>;
  return <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: bg }]} accessibilityViewIsModal>
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', paddingHorizontal: smile ? 26 : 0, paddingTop: smile ? 14 : 0 }}>
      {pane(here ? <rtc.Theirs /> : <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 10 }}><T v="h1" c={C.white}>{call.peer.name}</T><T c={C.white}>{error || (live ? `Waiting for ${name} to come back` : 'Connecting')}</T></View>, call.peer.name)}
      <View style={[s.clock, wide && { width: 170, height: undefined, flexDirection: 'column' }]} accessibilityLiveRegion={smile ? 'assertive' : 'none'}>
        {smile ? <><T v="hero" c={fg}>{flash ? 'Photo taken' : 'Smile'}</T>{!flash && <T allowFontScaling={false} c={fg} style={s.num}>{secs}</T>}</> : live ? <T allowFontScaling={false} c={fg} accessibilityLabel={`${secs} seconds left`} style={s.num}>{secs}</T> : <T c={fg} center>The 60 seconds start when you can both see each other</T>}
      </View>
      {pane(ready && <rtc.Mine />, 'You')}
    </View>
    <View style={{ padding: 14, gap: 12 }}><T c={fg} numberOfLines={3}>{call.question || (isHost ? `${name} is just saying hi` : 'You had no question')}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <IconButton label={quiet ? 'Unmute' : 'Mute'} icon={quiet ? MicOff : Mic} color={fg} onPress={() => { rtc.mute(!quiet); setQuiet(!quiet); }} />
      <IconButton label={`Report ${name}`} icon={Flag} color={fg} onPress={() => openReport(call.peer)} />
      {isHost && live && !smile && <Button label="Photo and end" look="invert" small style={{ flexGrow: 1 }} onPress={() => act('wrap_up')} />}
      <Button label={isHost ? 'End' : 'Leave'} look={smile ? 'plain' : 'outline'} small style={{ flexGrow: 1 }} onPress={() => setEnding(true)} />
    </View></View>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.white, opacity: white }]} />
    <Sheet open={ending} onClose={() => setEnding(false)} title={isHost ? 'End this call now?' : 'Leave the call?'}>
      <T>{isHost ? `This ends the call without a photo. ${name} can't come back unless they join the line again.` : "You won't get a photo, and you'll need to join the line again for another turn."}</T>
      <Button label={isHost ? 'End now' : 'Leave now'} look="danger" wide onPress={() => act('hang_up')} />
      <Button label={`${isHost ? 'End' : 'Leave'} now and block ${name}`} wide onPress={() => act('block_user', { who: call.peer.id })} />
      <Button label="Stay on the call" wide onPress={() => setEnding(false)} />
    </Sheet>
  </SafeAreaView>;
}

export function AfterCall({ id, host, onClose }: { id: string; host: Face; onClose: () => void }) {
  const m = useStore().state!.moments.find((x) => x.id === id), { width, height } = useWindowDimensions(), w = Math.min(width - 72, 340, (height * 0.5) / 1.25), [late, setLate] = useState(false);
  useEffect(() => { const p = setInterval(refresh, 2000), t = setTimeout(() => setLate(true), 15000); return () => { clearInterval(p); clearTimeout(t); }; }, []);
  return <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: C.wall }]} accessibilityViewIsModal><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 18, width: '100%', maxWidth: 500, alignSelf: 'center' }}>
    {!m && <T v="h1">{late ? 'The photo is taking a while' : 'Getting your photo'}</T>}
    {m ? <PhotoCard m={m} w={w} /> : late ? <T>If it arrives, it will be in your Photos.</T> : <ActivityIndicator color={C.ink} size="large" style={{ alignSelf: 'flex-start' }} />}
    {m && <T center>A copy is in your Photos.</T>}
    <View style={[row, { justifyContent: 'center', gap: 24 }]}><Button label={m ? 'Done' : 'Close'} look="text" onPress={() => { onClose(); router.navigate(m ? '/photos' : '/'); }} /><Button label={`Report ${first(host.name)}`} look="text" onPress={() => openReport(host)} /></View>
  </ScrollView></SafeAreaView>;
}
/** Tells the fan why a call stopped when there was no photo. */
export const ended = (c: Call) => toast(`Your call with ${c.peer.name} ended.`);

const s = StyleSheet.create({
  tag: { position: 'absolute', left: 0, bottom: 0, backgroundColor: C.ink, paddingHorizontal: 10, paddingVertical: 4 },
  clock: { height: 88, flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, num: { fontFamily: F.display, fontSize: 92, lineHeight: 88 },
});
