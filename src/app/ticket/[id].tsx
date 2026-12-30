import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import * as rtc from '../../call/rtc';
import { alerts as read, register, type Alerts } from '../../lib/push';
import { act, first, useStore, wait } from '../../lib/store';
import { say } from '../../lib/supabase';
import { C } from '../../lib/theme';
import { Button, Empty, Field, Page, row, Sheet, T, Ticket } from '../../ui/kit';
export default function TicketPage() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>(), { state } = useStore(), t = state?.tickets.find((x) => x.host.id === id);
  const [camera, setCamera] = useState(false), [error, setError] = useState(''), [alerts, setAlerts] = useState<Alerts | null>(null), [draft, setDraft] = useState<string | null>(null), [leaving, setLeaving] = useState(false);
  useEffect(() => { read().then(setAlerts); const s = AppState.addEventListener('change', (a) => a === 'active' && read().then(setAlerts)); return () => s.remove(); }, []);
  useEffect(() => { if (state?.call) setCamera(false); }, [!!state?.call]);
  if (!state) return <Page>{null}</Page>;
  if (!t) return <Page><Empty title="You're not in this line" body="Your turn is over, or you left the line." action={<Button label="See all hosts" look="primary" onPress={() => router.navigate('/')} />} /></Page>;
  const { host, ahead } = t, name = first(host.name), next = host.live && ahead === 0;
  const status = !host.live ? `${name} isn't live. Your place is saved, even overnight, and we'll alert you when the line moves.` : ahead ? `Your turn is in ${wait(t.waitMs)}. You can close this screen.` : 'Stay on this screen. The call can start any moment.';
  const alert = { off: ['Alerts are off', "Turn them on and we'll tell you at 3rd place, when you're next, and when it's your turn."], blocked: ['Alerts are blocked', 'Allow notifications for Fanchat in your phone settings, or keep this screen open.'], unsupported: ["This device can't show alerts", 'Keep this screen open so you hear about your turn.'] }[alerts as string];
  return <Page>
    <Ticket host={host} place={ahead + 1} next={next} status={status}>
      {draft === null ? <><T v={t.question ? 'lead' : 'body'}>{t.question || "No question. You're just saying hi."}</T><View style={[row, { gap: 22 }]}><Button label={t.question ? 'Edit question' : 'Add a question'} look="text" small onPress={() => setDraft(t.question)} /><Button label="Leave the line" look="text" small onPress={() => setLeaving(true)} /></View></>
        : <><Field label={`Ask ${name} something`} value={draft} onChange={setDraft} max={140} lines={3} autoFocus /><View style={row}><Button label="Save" look="primary" onPress={async () => { if (await act('edit_question', { host: id, question: draft })) setDraft(null); }} /><Button label="Cancel" onPress={() => setDraft(null)} /></View></>}
    </Ticket>
    {alert && <View style={{ borderBottomWidth: 1, borderColor: C.rule, paddingVertical: 14, gap: 4 }}><T v="strong">{alert[0]}</T><T>{alert[1]}</T>{alerts === 'off' && <Button label="Turn on alerts" look="primary" small style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={async () => setAlerts(await register(true))} />}{alerts === 'blocked' && <Button label="Open settings" small style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={() => Linking.openSettings()} />}</View>}
    <T v="h2">Camera check</T>
    {camera ? <View style={{ aspectRatio: 1, overflow: 'hidden', backgroundColor: C.ink }}><rtc.Mine /></View> : <><T c={error ? C.red : C.mute}>{error || `Only you can see this. ${name} sees you when the call starts.`}</T><Button label={error ? 'Try again' : 'Turn on camera'} style={{ alignSelf: 'flex-start' }} onPress={async () => { try { await rtc.prepare(); setError(''); setCamera(true); } catch (e) { setError(say(e)); } }} /></>}
    <Sheet open={leaving} onClose={() => setLeaving(false)} title="Leave the line?"><T>You'll lose your place. If you join again, you'll start at the end of {name}'s line.</T><Button label="Leave the line" look="danger" wide onPress={async () => { setLeaving(false); if (await act('leave_line', { host: id })) router.navigate('/lines'); }} /><Button label="Stay in line" wide onPress={() => setLeaving(false)} /></Sheet>
  </Page>;
}
