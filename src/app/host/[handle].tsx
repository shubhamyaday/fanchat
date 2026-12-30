import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { act, first, people, useStore, wait } from '../../lib/store';
import { rpc, say } from '../../lib/supabase';
import { C } from '../../lib/theme';
import type { Host } from '../../lib/types';
import { Button, Choice, Empty, Field, LiveTag, Page, Portrait, T } from '../../ui/kit';
import { openReport } from '../../ui/report';
export default function HostPage() {
  const { handle } = useLocalSearchParams<{ handle: string }>(), { state } = useStore(), me = state?.me;
  const [host, setHost] = useState<Host | null | undefined>(undefined), [failed, setFailed] = useState(''), [kind, setKind] = useState<'ask' | 'hi'>('ask'), [question, setQuestion] = useState(''), [error, setError] = useState('');
  const load = useCallback(() => rpc<Host | null>('host_page', { h: handle }).then((h) => { setHost(h); setFailed(''); }, (e) => setFailed(say(e))), [handle]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  if (failed && !host) return <Page><Empty title="This page couldn't load" body={failed} action={<Button label="Try again" onPress={load} />} /></Page>;
  if (host === undefined) return <Page>{null}</Page>;
  if (!host) return <Page><Empty title="No host with that name" body="The link may be mistyped, or the host has left Fanchat." action={<Button label="See all hosts" onPress={() => router.navigate('/')} />} /></Page>;
  const name = first(host.name), mine = me?.id === host.id, inLine = state?.tickets.some((t) => t.host.id === host.id), blocked = state?.blocked.some((b) => b.id === host.id);
  async function join() {
    if (kind === 'ask' && !question.trim()) return setError('Type your question, or choose "Just say hi".');
    if (!me) return router.push('/join');
    if (await act('join_line', { host: host!.id, question: kind === 'ask' ? question : '' })) router.replace(`/ticket/${host!.id}`);
  }
  return <Page>
    <View><Portrait who={host} w="100%" h={320} r={24} />{host.live && <LiveTag />}</View>
    <View><T v="h1">{host.name}</T><T c={C.mute}>{[host.topic, `@${host.handle}`].filter(Boolean).join(', ')}</T></View>{!!host.bio && <T v="lead">{host.bio}</T>}
    {!blocked && <T>{host.waiting ? `${people(host.waiting)} in line. ${host.live ? `If you join now, your turn is in ${wait(host.waiting * 70000)}.` : `${name} isn't live yet, so you'll get an alert when the line starts moving.`}` : host.live ? `${name} is live and the line is empty. You'd be next.` : `Be the first in line. You'll get an alert when ${name} goes live.`}</T>}
    {mine ? <Button label="Open your studio" look="primary" wide onPress={() => router.navigate('/studio')} />
      : blocked ? <><T v="strong">You blocked {name}.</T><Button label={`Unblock ${name}`} onPress={() => act('unblock_user', { who: host.id })} /></>
      : inLine ? <Button label="See your place in line" look="primary" wide onPress={() => router.push(`/ticket/${host.id}`)} />
      : !host.accepting ? <T v="strong">This line is closed to new people right now. Check back later.</T>
      : <View style={{ gap: 14, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.rule, padding: 18 }}><T v="h2">What's your minute for?</T><Choice label="What's your minute for?" value={kind} onChange={(k) => { setKind(k); setError(''); }} options={[['ask', 'Ask a question'], ['hi', 'Just say hi']]} />
          {kind === 'ask' && <Field label={`Your question for ${name}`} hint={`${name} sees this before and during your call.`} value={question} onChange={(v) => { setQuestion(v); setError(''); }} max={140} lines={3} error={error} />}<Button label="Join the line for free" look="primary" wide onPress={join} /></View>}
    {!mine && me && <Button label={`Report ${name}`} look="ghost" onPress={() => openReport(host)} />}
  </Page>;
}
