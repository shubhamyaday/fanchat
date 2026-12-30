import { useState, useSyncExternalStore } from 'react';
import { act, first, toast, useStore } from '../lib/store';
import { REASONS, type Face } from '../lib/types';
import { C } from '../lib/theme';
import { Button, Field, Sheet, T, Tick } from './kit';

let target: Face | null = null; const subs = new Set<() => void>();
export function openReport(who: Face | null) { target = who; subs.forEach((f) => f()); }
export function ReportSheet() {
  const who = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => target, () => target);
  return <Sheet open={!!who} onClose={() => openReport(null)} title={who ? `Report ${who.name}` : ''}>{who && <Form key={who.id} who={who} />}</Sheet>;
}
function Form({ who }: { who: Face }) {
  const [reason, setReason] = useState(''), [details, setDetails] = useState(''), [block, setBlock] = useState(true), [error, setError] = useState('');
  const onCall = useStore().state?.call?.peer.id === who.id, name = first(who.name);
  return <>
    <T c={C.mute}>Only our safety team sees this. {name} won't be told who sent it.</T>
    <T v="strong">What happened?</T>
    {Object.entries(REASONS).map(([k, l]) => <Tick key={k} role="radio" round on={reason === k} onChange={() => { setReason(k); setError(''); }}>{l}</Tick>)}
    {!!error && <T c={C.rasp}>{error}</T>}
    <Field label="Anything else we should know? (optional)" value={details} onChange={setDetails} max={500} lines={2} />
    <Tick on={block} onChange={() => setBlock(!block)}><T>Block {name} too</T><T v="small" c={C.mute}>{onCall ? 'This ends the call now, without a photo.' : "You won't be able to join each other's lines."}</T></Tick>
    <Button label="Send report" look="primary" wide onPress={async () => { if (!reason) return setError('Choose what happened.'); if (await act('report_user', { who: who.id, reason, details, block })) { openReport(null); toast(block ? `Report sent. ${name} is blocked.` : 'Report sent. Our safety team will review it.'); } }} />
  </>;
}
