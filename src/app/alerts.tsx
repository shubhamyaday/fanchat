import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable } from 'react-native';
import { act, useStore } from '../lib/store';
import { C } from '../lib/theme';
import { Empty, Page, T } from '../ui/kit';
export default function Alerts() {
  const list = useStore().state?.notices ?? [];
  useEffect(() => () => { act('read_notices'); }, []);
  return <Page>{list.length ? list.map((n) => <Pressable key={n.id} accessibilityRole="button" onPress={() => n.link && router.navigate(`/${n.link}` as any)} style={{ borderBottomWidth: 1, borderColor: C.rule, paddingBottom: 14, gap: 2 }}><T v="strong" c={n.read ? C.ink : C.rasp}>{n.title}</T><T c={C.mute}>{n.body}</T><T v="small" c={C.mute}>{new Date(n.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</T></Pressable>) : <Empty title="Nothing yet" body="You'll get an alert here when your turn is close." />}</Page>;
}
