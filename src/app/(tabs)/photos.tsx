import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import type { Moment } from '../../lib/types';
import { Button, Empty, Page, Sheet, T } from '../../ui/kit';
import { PhotoCard, Print } from '../../ui/print';
export default function Photos() {
  const list = useStore().state?.moments ?? [], [open, setOpen] = useState<Moment | null>(null), width = Math.min(useWindowDimensions().width, 640), w = (width - 54) / 2;
  return <Page><T v="h1">Photos</T>{list.length ? <><T c={C.mute}>One from every call you finish.</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{list.map((m) => <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Open photo of ${m.host.name} and ${m.fan.name}`} onPress={() => setOpen(m)} style={{ borderRadius: 6, overflow: 'hidden', boxShadow: '0 8px 20px -10px #2b0f2680' }}><Print m={m} w={w} /></Pressable>)}</View></>
    : <Empty title="No photos yet" body="Fanchat takes one at the end of every call and saves it here." action={<Button label="See hosts" look="primary" onPress={() => router.navigate('/')} />} />}
    <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `${open.host.name} and ${open.fan.name}` : ''}>{open && <PhotoCard m={open} w={Math.min(width - 60, 340)} />}</Sheet></Page>;
}
