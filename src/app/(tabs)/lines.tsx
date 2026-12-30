import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useStore, wait } from '../../lib/store';
import { C, paper } from '../../lib/theme';
import { Button, Empty, Page, T } from '../../ui/kit';
export default function Lines() {
  const tickets = useStore().state?.tickets ?? [];
  return <Page><T v="h1">My tickets</T>{tickets.length ? tickets.map((t) => <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/ticket/${t.host.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: paper(t.host), opacity: pressed ? 0.7 : 1 })}><T style={{ fontFamily: 'SofiaSansExtraCondensed_800ExtraBold', fontSize: 76, lineHeight: 78, minWidth: 44 }}>{t.ahead + 1}</T><View style={{ flex: 1 }}><T v="h2">{t.host.name}</T><T>{!t.host.live ? 'Not live. Your place is saved.' : t.ahead ? `Your turn in ${wait(t.waitMs)}` : "Live. You're next."}</T></View></Pressable>)
    : <Empty title="No tickets" body="When you join a host's line, your place in it shows here." action={<Button label="See hosts" look="primary" onPress={() => router.navigate('/')} />} />}</Page>;
}
