import { View } from 'react-native';
import { act, useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { REASONS } from '../../lib/types';
import { Button, Empty, Page, Portrait, row, T } from '../../ui/kit';
export default function Safety() {
  const s = useStore().state?.safety; if (!s) return null;
  return <Page><T v="h1">Safety</T>{s.open.length ? s.open.map((r) => <View key={r.id} style={{ gap: 8, paddingVertical: 18, borderTopWidth: 1, borderColor: C.rule }}>
    <T v="h2">{r.name}</T><T c={C.mute}>@{r.handle}</T><View style={r.reason === 'child' && { backgroundColor: C.rasp, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}><T v="strong" c={r.reason === 'child' ? C.white : C.ink}>{REASONS[r.reason]}{r.duringCall ? ', during a call' : ''}</T></View>
    {!!r.details && <T>{r.details}</T>}{!!r.question && <T>Question in line: {r.question}</T>}<T v="small" c={C.mute}>{new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. {r.before ? `${r.before} other ${r.before === 1 ? 'report' : 'reports'} about them.` : 'First report about them.'}{r.gone ? ' They have deleted their account.' : ''}</T>
    <View style={row}>{!r.gone && <Button label="Suspend account" look="danger" onPress={() => act('close_report', { report: r.id, suspend: true })} />}<Button label="Close, no action" onPress={() => act('close_report', { report: r.id, suspend: false })} /></View></View>) : <Empty title="No open reports" body="You'll get an alert when someone sends one." />}
    {s.suspended.length > 0 && <><T v="h2">Suspended accounts</T>{s.suspended.map((u) => <View key={u.id} style={[row, { flexWrap: 'nowrap' }]}><Portrait who={u} w={40} h={48} /><T v="strong" style={{ flex: 1 }}>{u.name}</T><Button label="Restore" small onPress={() => act('restore_user', { who: u.id })} /></View>)}</>}</Page>;
}
