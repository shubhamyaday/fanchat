import { SofiaSans_400Regular } from '@expo-google-fonts/sofia-sans/400Regular'; // one weight at a time, so the app doesn't ship all 36
import { SofiaSans_600SemiBold } from '@expo-google-fonts/sofia-sans/600SemiBold';
import { SofiaSans_700Bold } from '@expo-google-fonts/sofia-sans/700Bold';
import { SofiaSansExtraCondensed_800ExtraBold } from '@expo-google-fonts/sofia-sans-extra-condensed/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AfterCall, CallScreen, ended, YourTurn } from '../call/CallScreen';
import * as rtc from '../call/rtc';
import { EMAIL } from '../lib/legal';
import { onTap, register } from '../lib/push';
import { act, hideToast, onNotice, refresh, toast, useStore, useToast } from '../lib/store';
import { db, ready, rpc } from '../lib/supabase';
import { C, F } from '../lib/theme';
import type { Face } from '../lib/types';
import { Agree } from '../ui/agree';
import { Button, Page, T } from '../ui/kit';
import { ReportSheet } from '../ui/report';

SplashScreen.preventAutoHideAsync();
const open = (link: string) => { if (/^(ticket|host)\/[\w.-]+$|^(photos|safety|lines|studio)$/.test(link)) router.navigate(`/${link}` as any); };
const PUBLIC = ['/privacy', '/terms', '/child-safety', '/delete-account'];

export default function Layout() {
  const [fonts, failed] = useFonts({ SofiaSans_400Regular, SofiaSans_600SemiBold, SofiaSans_700Bold, SofiaSansExtraCondensed_800ExtraBold });
  useEffect(() => { if (fonts || failed) SplashScreen.hideAsync(); }, [fonts, failed]);
  if (!fonts && !failed) return null;
  return <SafeAreaProvider><StatusBar style="dark" />
    <Stack screenOptions={{ headerStyle: { backgroundColor: C.white }, headerTintColor: C.ink, headerTitleStyle: { fontFamily: F.bold }, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: C.white }, title: '' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="join" options={{ title: '' }} /><Stack.Screen name="account" options={{ title: 'Your account' }} /><Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
    </Stack><Over /><ReportSheet /><Toast /></SafeAreaProvider>;
}

/** Everything that sits on top of the pages: calls, the photo, and the few things that must be dealt with first. */
function Over() {
  const { state, signedIn } = useStore(), path = usePathname(), call = state?.call ?? null, me = state?.me;
  const [after, setAfter] = useState<{ id: string; host: Face } | null>(null), last = useRef(call), shot = useRef('');
  const here = useRef(path); here.current = path;
  const onCall = useRef(false); onCall.current = !!call;

  useEffect(() => onNotice((n) => {
    if (n.type === 'turn' || onCall.current || (n.type === 'photo' && shot.current)) return;      // already on screen
    if ((n.type === 'near' || n.type === 'next') && here.current === `/${n.link}`) return;
    toast(n.body, n.title);
  }), []);
  useEffect(() => onTap(open), []);
  useEffect(() => { if (me?.id) register(); }, [me?.id]);
  // the camera is on only while it is needed
  const camera = !!call || !!state?.studio?.live || path.startsWith('/ticket/');
  useEffect(() => { if (!camera) rtc.stop(); }, [camera]);
  useEffect(() => {
    const was = last.current; last.current = call;
    if (was && was.phase !== 'ringing' && !call && was.role === 'fan' && shot.current !== was.id && state) ended(was);
    if (call) { hideToast(); setAfter(null); }
  }, [call?.id, call?.phase]);
  useEffect(() => { if (!call || Platform.OS !== 'android') return; const b = BackHandler.addEventListener('hardwareBackPress', () => true); return () => b.remove(); }, [!!call]);
  // a new sign-in with no profile yet finishes on the account page
  useEffect(() => { if (state && !me && !PUBLIC.includes(path) && path !== '/join') router.navigate('/join'); }, [state, me, path]);

  const cover = (kids: any) => <View style={[StyleSheet.absoluteFill, { backgroundColor: C.white }]}><Page center>{kids}</Page></View>;
  if (!ready && !PUBLIC.includes(path)) return cover(<><T v="h1">No database connected</T><T>Add the Supabase address and key, then build again. The steps are in README.md.</T></>);
  if (!signedIn || !me || PUBLIC.includes(path)) return null;
  if (me.suspended) return cover(<><T v="h1">Your account is suspended</T><T>We suspended it for breaking our terms. To appeal, write to {EMAIL}.</T><Button label="Sign out" onPress={() => db.auth.signOut()} /><Button label="Delete my account" look="text" onPress={() => router.navigate('/delete-account')} /></>);
  if (!me.accepted) return cover(<AcceptAgain />);
  if (call?.role === 'fan' && call.phase === 'ringing') return <YourTurn call={call} />;
  if (call && call.phase !== 'ringing') return <CallScreen key={call.id} call={call} onPhoto={(id) => { shot.current = id; if (call.role === 'fan') setAfter({ id, host: call.peer }); }} />;
  if (after) return <AfterCall {...after} onClose={() => { setAfter(null); shot.current = ''; }} />;
  return null;
}
function AcceptAgain() {
  const [ok, setOk] = useState(false), [error, setError] = useState('');
  return <><T v="h1">Our terms have changed</T><T>Please read and accept them to keep using Fanchat. Your places in line are safe.</T><Agree on={ok} onChange={() => { setOk(!ok); setError(''); }} />{!!error && <T c={C.red}>{error}</T>}
    <Button label="Accept and continue" look="primary" wide onPress={async () => { if (!ok) return setError('Tick the box to continue.'); await act('accept_terms'); }} /><Button label="Sign out" look="text" wide onPress={() => db.auth.signOut()} /></>;
}
function Toast() {
  const m = useToast(), { top } = useSafeAreaInsets(); if (!m) return null;
  return <Pressable onPress={hideToast} accessibilityRole="alert" accessibilityHint="Tap to close" style={{ position: 'absolute', top: top + 8, left: 12, right: 12, maxWidth: 520, alignSelf: 'center', backgroundColor: C.ink, padding: 16 }}>{m.title && <T v="strong" c={C.white}>{m.title}</T>}<T c={C.white}>{m.body}</T></Pressable>;
}
