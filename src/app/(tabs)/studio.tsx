import { router } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Share, Switch, View } from 'react-native';
import * as rtc from '../../call/rtc';
import { act, first, people, toast, useLeft, useStore } from '../../lib/store';
import { say } from '../../lib/supabase';
import { C } from '../../lib/theme';
import type { Studio as S } from '../../lib/types';
import { Button, Empty, IconButton, LiveTag, Page, Portrait, row, Sheet, T } from '../../ui/kit';
import { openReport } from '../../ui/report';

export default function Studio() {
  const { state } = useStore(), s = state?.studio, me = state?.me, call = state?.call?.role === 'host' ? state.call : null;
  const [camera, setCamera] = useState(false), [error, setError] = useState(''), [stopping, setStopping] = useState(false), [pick, setPick] = useState<S['line'][number] | null>(null);
  const ring = useLeft(call?.phase === 'ringing' ? call.until : null), gap = useLeft(s?.nextAt);
  useEffect(() => { if (s?.live) rtc.prepare().then(() => { setCamera(true); setError(''); }, (e) => setError(say(e))); else setCamera(false); }, [s?.live]);
  if (!s || !me) return null;
  const next = s.line.find((e) => !e.busy) ?? s.line[0]; // someone on another host's call waits their turn
  const live = async () => { try { await rtc.prepare(); setError(''); await act('go_live'); } catch (e) { setError(say(e)); } };
  const invite = () => { const message = `Get in line to video call me on Fanchat. Search for @${me.handle}.`; Platform.OS === 'web' ? navigator.clipboard?.writeText(message).then(() => toast('Invite copied')) : Share.share({ message }); };
  const setting = (label: string, hint: string, value: boolean, set: (v: boolean) => void) => <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><View style={{ flex: 1 }}><T v="strong">{label}</T><T v="small" c={C.mute}>{hint}</T></View><Switch accessibilityLabel={label} value={value} onValueChange={set} trackColor={{ true: C.rasp, false: '#b9a5b5' }} thumbColor={C.white} /></View>;
  return <Page>
    <View style={{ backgroundColor: C.ink, margin: -20, marginBottom: 8, padding: 20, gap: 14 }}>
      <View style={{ aspectRatio: 4 / 3, borderRadius: 20, overflow: 'hidden', backgroundColor: C.plum, justifyContent: 'center', padding: 24 }}>{camera && !(call && call.phase !== 'ringing') ? <rtc.Mine /> : <T c={C.onInk} center>{error || (s.live ? 'Starting your camera' : 'Your camera turns on when you go live. Fans only see you during their own call.')}</T>}{s.live && <LiveTag />}</View>
      {!s.live ? <><T v="h1" c={C.white}>{s.waiting ? `${people(s.waiting)} waiting for you` : 'Your line is empty'}</T><T c={C.onInk}>{next ? `You'll start with ${next.fan.name}. Take as many calls as you like, then stop. Everyone else keeps their place for next time.` : 'Invite fans to get in line, even before you go live.'}</T>
        <View style={row}><Button label="Go live" look="primary" onPress={live} /><Button label="Invite fans" look="white" onPress={invite} /></View></>
      : <>{call?.phase === 'ringing' ? <View style={{ flexDirection: 'row', gap: 14 }}><Portrait who={call.peer} w={72} h={90} /><View style={{ flex: 1, gap: 4 }}><T v="h2" c={C.white}>Calling {call.peer.name}</T><T c={C.onInk}>{call.question || 'Just saying hi'}</T><T v="small" c={C.onInk}>{Math.ceil(ring / 1000)} seconds to answer</T></View></View>
        : <View style={{ gap: 6 }}><T v="h1" c={C.white}>{!next ? 'Nobody in line' : s.nextAt ? `${next.fan.name} is up in ${Math.ceil(gap / 1000)}` : `${next.fan.name} is next`}</T><T c={C.onInk}>{next ? next.question || 'Just saying hi' : "Stay live. We'll call the next fan as soon as they join."}</T></View>}
        <View style={row}>{!call && next && <Button label={s.nextAt ? 'Call now' : `Call ${first(next.fan.name)}`} look="primary" onPress={() => act('call_next')} />}<Button label="Stop for now" look="white" onPress={() => setStopping(true)} /></View>
        <T v="small" c={C.onInk}>{s.sessionServed ? `${s.sessionServed} ${s.sessionServed === 1 ? 'call' : 'calls'} this session.` : 'No calls yet this session.'}</T></>}
    </View>
    <T v="h2">In line: {s.waiting}</T>
    {s.line.length ? <View>{s.line.map((e, i) => <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: C.rule }}><T v="strong" c={C.mute} style={{ width: 24, textAlign: 'right' }}>{i + 1}</T><Portrait who={e.fan} w={40} h={48} /><View style={{ flex: 1 }}><T v="strong">{e.fan.name}</T><T v="small" c={C.mute}>{e.question || 'Just saying hi'}</T>{e.busy && <T v="small" c={C.mute}>On another call right now, keeps their place</T>}{e.missed > 0 && <T v="small" c={C.mute}>Missed one turn</T>}</View><IconButton label={`Options for ${e.fan.name}`} icon={Ellipsis} onPress={() => setPick(e)} /></View>)}{s.waiting > s.line.length && <T c={C.mute}>and {s.waiting - s.line.length} more</T>}</View>
      : <Empty title="Nobody in line yet" body="Fans who join show up here in order, with their question." />}
    <T v="h2">How your line works</T>
    {setting('Call the next fan automatically', "There's a short pause between calls. Turn this off to start each call yourself.", s.auto, (v) => act('set_line', { auto: v }))}
    {setting('Let new people join', 'Turn this off when the line is long enough.', s.accepting, (v) => act('set_line', { accepting: v }))}
    <Button label="Edit your page" onPress={() => router.push('/account')} />
    <Sheet open={stopping} onClose={() => setStopping(false)} title="Stop for now?"><T>{next || call ? `${people(s.waiting + (call?.phase === 'ringing' ? 1 : 0))} will keep their place. Next time you go live, you'll start with ${call?.phase === 'ringing' ? call.peer.name : next?.fan.name ?? 'whoever joins first'}.` : 'Fans can still join your line while you are away.'}</T><Button label="Stop for now" look="primary" wide onPress={async () => { await act('stop_live'); setStopping(false); }} /><Button label="Keep going" look="ghost" wide onPress={() => setStopping(false)} /></Sheet>
    <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.fan.name ?? ''}>{pick && <><Button label="Remove from line" wide onPress={async () => { await act('remove_fan', { entry: pick.id }); setPick(null); }} /><Button label="Remove and block" wide onPress={async () => { await act('remove_fan', { entry: pick.id, block: true }); setPick(null); }} /><Button label="Report" look="danger" wide onPress={() => { const f = pick.fan; setPick(null); setTimeout(() => openReport(f), 400); }} /></>}</Sheet>
  </Page>;
}
