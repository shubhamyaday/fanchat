import { Stack } from 'expo-router';
import { View } from 'react-native';
import { PAGES, UPDATED } from '../lib/legal';
import { C } from '../lib/theme';
import { Page, T } from './kit';

export function Legal({ name }: { name: keyof typeof PAGES }) {
  const p = PAGES[name];
  return <Page><Stack.Screen options={{ title: p.title }} /><T v="h1">{p.title}</T><T v="small" c={C.mute}>Last updated {UPDATED}</T>
    {p.body.map((b, i) => typeof b === 'string' ? <T key={i}>{b}</T> : 'h' in b ? <T key={i} v="h2" style={{ marginTop: 10 }}>{b.h}</T> : <View key={i} style={{ gap: 8 }}>{b.li.map((l, j) => <View key={j} style={{ flexDirection: 'row', gap: 10 }}><T>•</T><T style={{ flex: 1 }}>{l}</T></View>)}</View>)}</Page>;
}
