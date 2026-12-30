import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import type { Moment } from '../../lib/types';
import { Button, Empty, Page, Sheet, T } from '../../ui/kit';
import { PhotoCard, Print } from '../../ui/print';
export default function Photos() {
  const list = useStore().state?.moments ?? [], [open, setOpen] = useState<Moment | null>(null), width = Math.min(useWindowDimensions().width, 600), w = (width - 36 - 32 - 14) / 2;
  return <Page><T v="h1">Photos</T>{list.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, backgroundColor: C.wall, padding: 16 }}>{list.map((m) => <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Open photo of ${m.host.name} and ${m.fan.name}`} onPress={() => setOpen(m)}><Print m={m} w={w} /></Pressable>)}</View>
    : <Empty title="No photos yet" body="Fanchat takes one at the end of each call and keeps it here." action={<Button label="See hosts" look="primary" onPress={() => router.navigate('/')} />} />}
    <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `${open.host.name} and ${open.fan.name}` : ''}>{open && <View style={{ backgroundColor: C.wall, padding: 18 }}><PhotoCard m={open} w={Math.min(width - 72, 320)} /></View>}</Sheet></Page>;
}
