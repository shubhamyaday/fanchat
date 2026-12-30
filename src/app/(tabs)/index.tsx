import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { people, useStore, wait } from '../../lib/store';
import { rpc, say } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import type { Host } from '../../lib/types';
import { Button, Empty, line, LiveTag, Portrait, Rows, T } from '../../ui/kit';

const open = (h: Host) => router.push(`/host/${h.handle}`);
const queue = (h: Host) => (h.waiting ? `${people(h.waiting)} in line, ${wait(h.waiting * 70000)}` : 'Nobody in line');
export default function Hosts() {
  const { signedIn, state } = useStore(), [q, setQ] = useState(''), [list, setList] = useState<Host[] | null>(null), [error, setError] = useState(''), latest = useRef('');
  const load = useCallback(async (s = latest.current) => { latest.current = s; try { const r = await rpc<Host[]>('hosts', { q: s }); if (latest.current === s) { setList(r); setError(''); } } catch (e) { setError(say(e)); } }, []);
  useEffect(() => { const t = setTimeout(() => load(q), q ? 300 : 0); return () => clearTimeout(t); }, [q, signedIn, state?.blocked.length]);
  useFocusEffect(useCallback(() => { const t = setInterval(() => load(), 20000); load(); return () => clearInterval(t); }, []));
  const live = q ? [] : (list ?? []).filter((h) => h.live), rest = q ? list ?? [] : (list ?? []).filter((h) => !h.live);
  return <ScrollView style={{ backgroundColor: C.white }} contentContainerStyle={{ paddingBottom: 40, width: '100%', maxWidth: 600, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => load()} />}>
    {signedIn === false && <View style={{ padding: 18, gap: 14 }}><T v="lead">Get in line for a 60-second video call with a host. It's free, and you both get a photo of the call.</T><Button label="Create an account" look="primary" style={{ alignSelf: 'flex-start' }} onPress={() => router.push('/join')} /></View>}
    {live.map((h) => <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}, live now. ${queue(h)}`} onPress={() => open(h)} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, marginBottom: 26 })}>
      <View><Portrait who={h} w="100%" h={330} /><LiveTag /></View>
      <View style={{ paddingHorizontal: 18, paddingTop: 10 }}><T v="h1">{h.name}</T><T>{[h.topic, queue(h)].filter(Boolean).join('. ')}</T></View>
    </Pressable>)}
    <View style={{ padding: 18, gap: 14 }}>
      <TextInput accessibilityLabel="Search hosts" placeholder="Search hosts" placeholderTextColor="#767676" value={q} onChangeText={setQ} returnKeyType="search" style={{ minHeight: 50, borderBottomWidth: 2, borderColor: C.ink, fontFamily: F.body, fontSize: 19, color: C.ink }} />
      {rest.length ? <View>{rest.map((h) => <Pressable key={h.id} accessibilityRole="button" onPress={() => open(h)} style={({ pressed }) => [line, { opacity: pressed ? 0.6 : 1 }]}><Portrait who={h} w={64} h={80} /><View style={{ flex: 1 }}><T v="h2">{h.name}</T><T v="small" c={C.mute}>{h.topic || `@${h.handle}`}</T>{h.live && <T v="small" c={C.red} style={{ fontFamily: F.bold }}>Live now</T>}</View>
        {h.waiting > 0 && <View style={{ alignItems: 'flex-end' }}><T v="h1">{h.waiting}</T><T v="small" c={C.mute}>in line</T></View>}</Pressable>)}</View>
        : error ? <Empty title="Hosts couldn't load" body={error} action={<Button label="Try again" onPress={() => load()} />} />
        : list && q ? <Empty title={`No host called "${q}"`} body="Check the spelling, or search by topic." />
        : list && !live.length ? <Empty title="No hosts yet" body="Sign up as a host to open the first line." /> : null}
    </View></ScrollView>;
}
