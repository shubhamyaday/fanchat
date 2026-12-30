import { router } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Share, Switch, View } from 'react-native';
import * as rtc from '../../call/rtc';
import { act, first, people, toast, useLeft, useStore } from '../../lib/store';
import { say } from '../../lib/supabase';
import { C, F, paper } from '../../lib/theme';
import type { Studio as S } from '../../lib/types';
import { Button, IconButton, line, LiveTag, Page, row, Rows, Sheet, T } from '../../ui/kit';
import { openReport } from '../../ui/report';

export default function Studio() {
  const { state } = useStore(), s = state?.studio, me = state?.me, call = state?.call?.role === 'host' ? state.call : null;
  const [camera, setCamera] = useState(false), [error, setError] = useState(''), [stopping, setStopping] = useState(false), [pick, setPick] = useState<S['line'][number] | null>(null);
  const ring = useLeft(call?.phase === 'ringing' ? call.until : null), gap = useLeft(s?.nextAt);
  useEffect(() => { if (s?.live) rtc.prepare().then(() => { setCamera(true); setError(''); }, (e) => setError(say(e))); else setCamera(false); }, [s?.live]);
  if (!s || !me) return null;
  const next = s.line.find((e) => !e.busy) ?? s.line[0]; // someone on another host's call waits their turn
  const live = async () => { try { await rtc.prepare(); setError(''); await act('go_live'); } catch (e) { setError(say(e)); } };
  const invite = () => { const message = `I'm taking 60-second video calls on Fanchat. Search for @${me.handle} and join my line.`; Platform.OS === 'web' ? navigator.clipboard?.writeText(message).then(() => toast('Invite copied')) : Share.share({ message }); };
  const setting = (label: string, hint: string, value: boolean, set: (v: boolean) => void) => <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><View style={{ flex: 1 }}><T v="strong">{label}</T><T v="small" c={C.mute}>{hint}</T></View><Switch accessibilityLabel={label} value={value} onValueChange={set} trackColor={{ true: C.ink, false: '#a3a3a3' }} thumbColor={C.white} /></View>;
  return <Page>
    <View style={{ height: 330, marginHorizontal: -18, marginTop: -18, overflow: 'hidden', backgroundColor: C.ink, justifyContent: 'center', padding: 24 }}>{camera && !(call && call.phase !== 'ringing') ? <rtc.Mine /> : <T c={C.white} center>{error || (s.live ? 'Starting your camera' : 'Your camera is off. It turns on when you go live, and each fan sees you only during their own call.')}</T>}{s.live && <LiveTag />}</View>
    {!s.live ? <><T v="hero">{s.waiting ? `${people(s.waiting)} in line` : 'Nobody in line'}</T><T>{next ? `You'll start with ${next.fan.name}. Stop whenever you want. Everyone you don't reach keeps their place for next time.` : 'Fans can join before you go live. Send them an invite.'}</T>
      <View style={row}><Button label="Go live" look="primary" onPress={live} /><Button label="Invite fans" onPress={invite} /></View></>
    : <>{call?.phase === 'ringing' ? <View style={{ backgroundColor: paper(call.peer), padding: 16, gap: 2 }}><T v="h1">Calling {call.peer.name}</T><T>{call.question || 'Just saying hi'}</T><T style={{ fontFamily: F.bold }}>{Math.ceil(ring / 1000)} seconds left to answer</T></View>
      : next ? <View style={{ backgroundColor: paper(next.fan), padding: 16, gap: 2 }}><T v="h1">{s.nextAt ? `${next.fan.name} in ${Math.ceil(gap / 1000)} ${gap > 1000 ? 'seconds' : 'second'}` : `Next: ${next.fan.name}`}</T><T>{next.question || 'Just saying hi'}</T></View>
      : <><T v="hero">Nobody in line</T><T>You're still live. The next fan to join gets the call.</T></>}
      <View style={row}>{!call && next && <Button label={s.nextAt ? 'Call now' : `Call ${first(next.fan.name)}`} look="primary" onPress={() => act('call_next')} />}<Button label="Stop for now" onPress={() => setStopping(true)} /></View>
      {s.sessionServed > 0 && <T c={C.mute}>{s.sessionServed} {s.sessionServed === 1 ? 'call' : 'calls'} this session.</T>}</>}
    {s.line.length > 0 && <><T v="h2" style={{ marginTop: 12 }}>In line</T><Rows>{s.line.map((e, i) => <View key={e.id} style={line}><T v="h1" style={{ minWidth: 34 }}>{i + 1}</T><View style={{ flex: 1 }}><T v="strong">{e.fan.name}</T><T>{e.question || 'Just saying hi'}</T>{e.busy && <T v="small" c={C.mute}>On another call, keeps their place</T>}{e.missed > 0 && <T v="small" c={C.mute}>Missed one turn</T>}</View><IconButton label={`Options for ${e.fan.name}`} icon={Ellipsis} onPress={() => setPick(e)} /></View>)}{s.waiting > s.line.length && <T c={C.mute} style={{ paddingVertical: 12 }}>and {s.waiting - s.line.length} more</T>}</Rows></>}
    <T v="h2" style={{ marginTop: 12 }}>Line settings</T>
    {setting('Call the next fan automatically', 'There are 6 seconds between calls. Turn this off to start each call yourself.', s.auto, (v) => act('set_line', { auto: v }))}
    {setting('Let new people join', 'Turn this off when the line is long enough.', s.accepting, (v) => act('set_line', { accepting: v }))}
    <Button label="Edit your page" style={{ alignSelf: 'flex-start' }} onPress={() => router.push('/account')} />
    <Sheet open={stopping} onClose={() => setStopping(false)} title="Stop for now?"><T>{next || call ? `${people(s.waiting + (call?.phase === 'ringing' ? 1 : 0))} will keep their place. Next time you go live, you'll start with ${call?.phase === 'ringing' ? call.peer.name : next?.fan.name ?? 'whoever joins first'}.` : 'Fans can still join your line while you are away.'}</T><Button label="Stop for now" look="primary" wide onPress={async () => { await act('stop_live'); setStopping(false); }} /><Button label="Keep going" wide onPress={() => setStopping(false)} /></Sheet>
    <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.fan.name ?? ''}>{pick && <><Button label="Remove from line" wide onPress={async () => { await act('remove_fan', { entry: pick.id }); setPick(null); }} /><Button label="Remove and block" wide onPress={async () => { await act('remove_fan', { entry: pick.id, block: true }); setPick(null); }} /><Button label="Report" look="danger" wide onPress={() => { const f = pick.fan; setPick(null); setTimeout(() => openReport(f), 400); }} /></>}</Sheet>
  </Page>;
}
