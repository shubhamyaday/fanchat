import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, TextInput, View } from 'react-native';
import { people, useStore } from '../../lib/store';
import { rpc, say } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import type { Host } from '../../lib/types';
import { Button, Empty, LiveTag, Portrait, T } from '../../ui/kit';

const status = (h: Host) => (h.live ? `Live, ${people(h.waiting)} in line` : h.waiting ? `${people(h.waiting)} in line` : 'No line yet');
export default function Hosts() {
  const { signedIn, state } = useStore(), [q, setQ] = useState(''), [list, setList] = useState<Host[] | null>(null), [error, setError] = useState(''), latest = useRef('');
  const load = useCallback(async (s = latest.current) => { latest.current = s; try { const r = await rpc<Host[]>('hosts', { q: s }); if (latest.current === s) { setList(r); setError(''); } } catch (e) { setError(say(e)); } }, []);
  useEffect(() => { const t = setTimeout(() => load(q), q ? 300 : 0); return () => clearTimeout(t); }, [q, signedIn, state?.blocked.length]);
  useFocusEffect(useCallback(() => { const t = setInterval(() => load(), 20000); load(); return () => clearInterval(t); }, []));
  const top = !q && list?.[0]?.live ? list[0] : null, rest = top ? list!.slice(1) : list ?? [];
  const open = (h: Host) => router.push(`/host/${h.handle}`);
  return <FlatList data={rest} numColumns={2} keyExtractor={(h) => h.id} style={{ backgroundColor: C.body }} contentContainerStyle={{ paddingBottom: 40 }} columnWrapperStyle={{ gap: 14, paddingHorizontal: 20, marginBottom: 22 }} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={false} onRefresh={() => load()} tintColor={C.white} />}
    ListHeaderComponent={<>
      <View style={{ backgroundColor: C.ink, padding: 20, paddingBottom: top ? 0 : 28, gap: 14 }}>
        <T v="hero" c={C.white}>Sixty seconds, face to face</T><T v="lead" c={C.onInk}>Join the line for free. Ask a question or just say hi. You both leave with a photo.</T>
        {top ? <><View><T v="h2" c={C.white}>{top.name}</T><T c={C.onInk}>{[top.topic, status(top)].filter(Boolean).join('. ')}.</T></View><Button label={`Get in line for ${top.name.split(' ')[0]}`} look="primary" style={{ alignSelf: 'flex-start' }} onPress={() => open(top)} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${top.name}`} onPress={() => open(top)} style={{ marginTop: 8 }}><Portrait who={top} w="100%" h={300} r={24} style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} /><LiveTag /></Pressable></>
          : signedIn === false && <Button label="Create an account" look="primary" style={{ alignSelf: 'flex-start' }} onPress={() => router.push('/join')} />}
      </View>
      <View style={{ padding: 20, gap: 12 }}><T v="h2">{q ? 'Results' : 'Hosts'}</T><TextInput accessibilityLabel="Search hosts" placeholder="Search by name or topic" placeholderTextColor="#8d7588" value={q} onChangeText={setQ} returnKeyType="search" style={{ minHeight: 48, borderWidth: 1.5, borderColor: '#b9a5b5', borderRadius: 12, paddingHorizontal: 14, fontFamily: F.body, fontSize: 16, color: C.ink, backgroundColor: C.white }} /></View></>}
    renderItem={({ item: h }) => <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}. ${h.topic}. ${status(h)}`} onPress={() => open(h)} style={({ pressed }) => ({ flex: 1, maxWidth: '50%', opacity: pressed ? 0.7 : 1 })}><View><Portrait who={h} w="100%" r={20} />{h.live && <LiveTag />}</View><T style={{ fontFamily: F.head, marginTop: 8 }}>{h.name}</T><T v="small" c={C.mute}>{h.topic || `@${h.handle}`}</T><T v="small" c={C.mute}>{status(h)}</T></Pressable>}
    ListEmptyComponent={error ? <Empty title="Hosts couldn't load" body={error} action={<Button label="Try again" onPress={() => load()} />} /> : list && !top ? q ? <Empty title={`No hosts match "${q}"`} body="Check the spelling, or search by topic." /> : <Empty title="No hosts yet" body="Create a host account to open the first line." action={signedIn ? undefined : <Button label="Become a host" onPress={() => router.push('/join?as=host')} />} /> : undefined} />;
}
