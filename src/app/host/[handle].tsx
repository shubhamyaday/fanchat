import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { act, first, useStore, wait } from '../../lib/store';
import { rpc, say } from '../../lib/supabase';
import { C, paper } from '../../lib/theme';
import type { Host } from '../../lib/types';
import { Button, Empty, Field, LiveTag, Page, Portrait, T } from '../../ui/kit';
import { openReport } from '../../ui/report';
export default function HostPage() {
  const { handle } = useLocalSearchParams<{ handle: string }>(), { state } = useStore(), me = state?.me;
  const [host, setHost] = useState<Host | null | undefined>(undefined), [failed, setFailed] = useState(''), [question, setQuestion] = useState('');
  const load = useCallback(() => rpc<Host | null>('host_page', { h: handle }).then((h) => { setHost(h); setFailed(''); }, (e) => setFailed(say(e))), [handle]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  if (failed && !host) return <Page><Empty title="This page couldn't load" body={failed} action={<Button label="Try again" onPress={load} />} /></Page>;
  if (host === undefined) return <Page>{null}</Page>;
  if (!host) return <Page><Empty title="No host with that name" body="The link may be mistyped, or the host has left Fanchat." action={<Button label="See all hosts" onPress={() => router.navigate('/')} />} /></Page>;
  const name = first(host.name), mine = me?.id === host.id, inLine = state?.tickets.some((t) => t.host.id === host.id), blocked = state?.blocked.some((b) => b.id === host.id);
  async function join() {
    if (!me) return router.push('/join');
    if (await act('join_line', { host: host!.id, question })) router.replace(`/ticket/${host!.id}`);
  }
  const turn = host.live ? (host.waiting ? `If you join now, your turn is in ${wait(host.waiting * 70000)}.` : "You'd be next.") : `${name} isn't live. You can join now, keep your place, and get an alert when the line starts moving.`;
  return <Page>
    <View style={{ marginHorizontal: -18, marginTop: -18 }}><Portrait who={host} w="100%" h={380} />{host.live && <LiveTag />}</View>
    <View><T v="hero">{host.name}</T><T c={C.mute}>{[host.topic, `@${host.handle}`].filter(Boolean).join(', ')}</T></View>{!!host.bio && <T v="lead">{host.bio}</T>}
    {mine ? <Button label="Open your studio" look="primary" wide onPress={() => router.navigate('/studio')} />
      : blocked ? <><T v="strong">You blocked {name}.</T><Button label={`Unblock ${name}`} onPress={() => act('unblock_user', { who: host.id })} /></>
      : inLine ? <Button label="See your ticket" look="primary" wide onPress={() => router.push(`/ticket/${host.id}`)} />
      : <View style={{ backgroundColor: paper(host), marginHorizontal: -18, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>{host.waiting > 0 && <T v="hero">{host.waiting}</T>}<T style={{ flex: 1 }}><T v="strong">{host.waiting === 1 ? 'person in line. ' : host.waiting ? 'people in line. ' : 'Nobody in line yet. '}</T>{host.accepting && turn}</T></View>
          {host.accepting ? <><Field label={`Ask ${name} something`} hint="Leave it empty if you just want to say hi." value={question} onChange={setQuestion} max={140} lines={3} /><Button label="Join the line" look="primary" wide onPress={join} /></> : <T>{name} has closed the line to new people for now.</T>}</View>}
    {!mine && me && <Button label={`Report ${name}`} look="text" style={{ alignSelf: 'flex-start' }} onPress={() => openReport(host)} />}
  </Page>;
}
