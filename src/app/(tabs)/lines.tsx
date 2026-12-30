import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useStore, wait } from '../../lib/store';
import { C, F } from '../../lib/theme';
import { Button, Empty, Page, Portrait, T } from '../../ui/kit';
export default function Lines() {
  const tickets = useStore().state?.tickets ?? [];
  return <Page><T v="h1">My lines</T>{tickets.length ? <View>{tickets.map((t, i) => <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/ticket/${t.host.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: C.rule }}><Portrait who={t.host} w={52} h={64} /><View style={{ flex: 1 }}><T v="strong">{t.host.name}</T><T v="small" c={C.mute}>{t.host.live ? `Live, your turn is in ${wait(t.waitMs)}` : 'Not live. Your place is saved.'}</T></View><T style={{ fontFamily: F.head }}>{t.ahead ? `${t.ahead} ahead` : 'Next'}</T></Pressable>)}</View>
    : <Empty title="You're not in any lines" body="Pick a host, join their line, and your place shows up here." action={<Button label="See hosts" look="primary" onPress={() => router.navigate('/')} />} />}</Page>;
}
