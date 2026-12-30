import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import * as rtc from '../../call/rtc';
import { alerts as read, register, type Alerts } from '../../lib/push';
import { act, first, useStore, wait } from '../../lib/store';
import { say } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import { Button, Empty, Field, LineView, Note, Page, row, Sheet, T } from '../../ui/kit';
export default function TicketPage() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>(), { state } = useStore(), t = state?.tickets.find((x) => x.host.id === id);
  const [camera, setCamera] = useState(false), [error, setError] = useState(''), [alerts, setAlerts] = useState<Alerts | null>(null), [draft, setDraft] = useState<string | null>(null), [leaving, setLeaving] = useState(false);
  useEffect(() => { read().then(setAlerts); const s = AppState.addEventListener('change', (a) => a === 'active' && read().then(setAlerts)); return () => s.remove(); }, []);
  useEffect(() => { if (state?.call) setCamera(false); }, [!!state?.call]);
  if (!state) return <Page>{null}</Page>;
  if (!t) return <Page><Empty title="You're not in this line" body="Your turn is over, or you left the line." action={<Button label="See all hosts" look="primary" onPress={() => router.navigate('/')} />} /></Page>;
  const { host, ahead } = t, name = first(host.name), next = host.live && ahead === 0;
  return <Page>
    <View style={{ backgroundColor: next ? C.rasp : C.ink, margin: -20, marginBottom: 6, padding: 20 }}><T c={next ? C.white : C.onInk}>Your place in line for {host.name}</T>
      <T v="hero" c={C.white}>{ahead ? <><T v="hero" c={C.white} style={{ fontFamily: F.display, fontSize: 60, lineHeight: 66 }}>{ahead}</T> ahead of you</> : "You're next"}</T><LineView host={host} ahead={ahead} total={t.total} />
      <T c={C.white}>{!host.live ? `${name} isn't live right now. Your place is saved, even overnight. We'll alert you when the line starts moving.` : ahead ? `Your turn is in ${wait(t.waitMs)}. You can leave this screen and we'll alert you when you're close.` : 'Keep this screen open. Your call can start any moment.'}</T></View>
    {alerts === 'off' && <Note title="Get an alert when you're close" body="We'll tell you at 3rd place, when you're next, and when it's your turn." action={<Button label="Turn on alerts" look="white" small onPress={async () => setAlerts(await register(true))} />} />}
    {alerts === 'blocked' && <Note title="Alerts are blocked" body="Allow notifications for Fanchat in your phone settings, or keep this screen open." action={<Button label="Open settings" look="white" small onPress={() => Linking.openSettings()} />} />}
    {alerts === 'unsupported' && <Note title="This device can't show alerts" body="Keep this screen open so you don't miss your turn." />}
    <T v="h2">Check your camera</T><View style={{ aspectRatio: 4 / 3, borderRadius: 20, overflow: 'hidden', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>{camera ? <rtc.Mine /> : <><T c={C.mute} center>{error || `See how you'll look to ${name}. Nobody else can see this.`}</T><Button label={error ? 'Try again' : 'Turn on camera'} look="white" onPress={async () => { try { await rtc.prepare(); setError(''); setCamera(true); } catch (e) { setError(say(e)); } }} /></>}</View>
    <T v="h2">{t.question ? 'Your question' : "You're just saying hi"}</T>
    {draft === null ? <>{!!t.question && <T v="lead">{t.question}</T>}<View style={row}><Button label={t.question ? 'Edit question' : 'Add a question'} onPress={() => setDraft(t.question)} /><Button label="Leave the line" look="ghost" onPress={() => setLeaving(true)} /></View></>
      : <><Field label={`Your question for ${name}`} value={draft} onChange={setDraft} max={140} lines={3} autoFocus /><View style={row}><Button label="Save question" look="primary" onPress={async () => { if (await act('edit_question', { host: id, question: draft })) setDraft(null); }} /><Button label="Cancel" look="ghost" onPress={() => setDraft(null)} /></View></>}
    <Sheet open={leaving} onClose={() => setLeaving(false)} title="Leave the line?"><T>You'll lose your place. If you join again, you'll start at the end of {name}'s line.</T><Button label="Leave the line" look="danger" wide onPress={async () => { setLeaving(false); if (await act('leave_line', { host: id })) router.navigate('/lines'); }} /><Button label="Stay in line" look="ghost" wide onPress={() => setLeaving(false)} /></Sheet>
  </Page>;
}
