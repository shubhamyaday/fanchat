import { useSyncExternalStore, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useToast } from '@astryxdesign/core/Toast';
import { REPORT_REASONS } from '../../shared/engine.js';
import { go, useAct, useApi, useSnapshot } from '../hooks';
import { Page, Portrait } from '../parts';
import type { Face } from '../types';

// ---- report someone, from anywhere in the app ----
let target: Face | null = null;
const subs = new Set<() => void>();
export function openReport(who: Face | null) { target = who; subs.forEach((f) => f()); }

export function ReportDialog() {
  const who = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => target);
  return <Dialog isOpen={!!who} onOpenChange={(o) => !o && openReport(null)} width={440} maxHeight="92dvh">{who && <ReportForm key={who.id} who={who} />}</Dialog>;
}
function ReportForm({ who }: { who: Face }) {
  const act = useAct(), toast = useToast(); const { state } = useSnapshot();
  const [reason, setReason] = useState(''), [details, setDetails] = useState(''), [block, setBlock] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const first = who.name.split(' ')[0], onCall = state!.call?.peer.id === who.id;
  async function send() {
    if (!reason) return setError('Choose what happened.');
    setBusy(true);
    if (await act('report', { userId: who.id, reason, details, block })) { openReport(null); toast({ body: block ? `Report sent. ${first} is blocked.` : 'Report sent. Our safety team will review it.' }); if (block && !onCall) go(state!.studio ? 'studio' : ''); }
    setBusy(false);
  }
  return <>
    <DialogHeader title={`Report ${who.name}`} onOpenChange={() => openReport(null)} />
    <div className="stack">
      <p>Only our safety team sees this. {first} won't be told who sent it.</p>
      <RadioList label="What happened?" value={reason} onChange={(v: any) => { setReason(v); setError(''); }} status={error ? { type: 'error', message: error } : undefined}>
        {Object.entries(REPORT_REASONS).map(([k, v]) => <RadioListItem key={k} value={k} label={v} />)}
      </RadioList>
      <TextArea label="Anything else we should know?" isOptional value={details} onChange={setDetails} maxLength={500} htmlMaxLength={500} rows={2} />
      <CheckboxInput label={`Block ${first} too`} description={onCall ? 'This ends the call now, without a photo.' : "You won't be able to join each other's lines."} value={block} onChange={setBlock} />
      <Button label="Send report" variant="primary" size="lg" isLoading={busy} onClick={send} />
    </div>
  </>;
}

// ---- agreement ----
export function Agree({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <label className="agree"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /><span>I'm 18 or over, and I accept the <a href="/terms" target="_blank">Terms of use</a> and <a href="/privacy" target="_blank">Privacy policy</a>.</span></label>;
}
export function AcceptAgain() {
  const act = useAct(), api = useApi(); const [ok, setOk] = useState(false), [error, setError] = useState('');
  return <div className="call after" role="dialog" aria-label="Updated terms">
    <h1>Our terms have changed</h1><p>Please read and accept them to keep using Fanchat. Your places in line are safe.</p>
    <Agree value={ok} onChange={(v) => { setOk(v); setError(''); }} />{error && <p role="alert"><b>{error}</b></p>}
    <Button label="Accept and continue" variant="primary" size="lg" onClick={() => (ok ? act('acceptTerms') : setError('Tick the box to continue.'))} />
    <Button label="Sign out" variant="ghost" onClick={() => api.logout()} />
  </div>;
}

// ---- for the people who review reports ----
export function SafetyPage() {
  const act = useAct(); const s = useSnapshot().state!.safety!;
  return <Page title="Safety" lead={s.open.length ? `${s.open.length} open. Child safety reports come first.` : undefined}>
    {s.open.length ? <ul className="reports">{s.open.map((r) => <li key={r.id}>
      <h2>{r.name} <span className="count">@{r.handle}</span></h2>
      <p className={r.urgent ? 'urgent' : ''}><b>{r.reason}</b>{r.duringCall && ', during a call'}</p>
      {r.details && <p>{r.details}</p>}{r.question && <p>Question in line: {r.question}</p>}
      <p className="note">{new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. {r.before ? `${r.before} other ${r.before === 1 ? 'report' : 'reports'} about them.` : 'First report about them.'}{r.gone && ' They have deleted their account.'}</p>
      <div className="row">{!r.gone && <Button label="Suspend account" variant="destructive" onClick={() => act('closeReport', { reportId: r.id, suspend: true })} />}<Button label="Close, no action" onClick={() => act('closeReport', { reportId: r.id })} /></div>
    </li>)}</ul> : <EmptyState title="No open reports" description="You'll get an alert when someone sends one." />}
    {s.suspended.length > 0 && <section className="suspended"><h2>Suspended accounts</h2><ul className="rows">{s.suspended.map((u) => <li key={u.id}><div className="who"><Portrait who={u} /><b>{u.name}</b><Button label="Restore" onClick={() => act('restore', { userId: u.id })} /></div></li>)}</ul></section>}
  </Page>;
}

// ---- account: blocked people, legal links, deletion ----
export function PrivacyControls() {
  const api = useApi(), act = useAct(); const me = useSnapshot().state!.me!;
  const [open, setOpen] = useState(false);
  return <div className="privacy">
    <section><h2>Blocked people</h2>
      {me.blocked.length ? <ul className="rows">{me.blocked.map((u) => <li key={u.id}><div className="who"><Portrait who={u} /><b>{u.name}</b><Button label="Unblock" onClick={() => act('unblock', { userId: u.id })} /></div></li>)}</ul> : <p className="note">Nobody. You can block someone from a call or a host's page.</p>}
    </section>
    {!api.demo && <section><h2>Privacy and rules</h2><p className="links"><a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a><a href="/child-safety">Child safety</a></p></section>}
    <section><h2>Delete account</h2><p>This erases your profile, places in line, questions and photos for good. The other person in each photo loses it here too.</p>
      <Button label="Delete my account" variant="destructive" onClick={() => setOpen(true)} /></section>
    <Dialog isOpen={open} onOpenChange={setOpen} width={420} purpose="form">{open && <DeleteForm close={() => setOpen(false)} />}</Dialog>
  </div>;
}
function DeleteForm({ close }: { close: () => void }) {
  const api = useApi(), toast = useToast(); const { me } = useSnapshot().state!;
  const [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <><DialogHeader title="Delete your account?" onOpenChange={close} />
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (!password) return setError('Enter your password.'); setBusy(true); try { await api.deleteAccount(me!.handle, password); go(''); toast({ body: 'Your account has been deleted.' }); } catch (x: any) { setError(x.message); setBusy(false); } }}>
      <p>This happens at once and can't be undone.</p>
      <PasswordBox value={password} onChange={(v) => { setPassword(v); setError(''); }} error={error} />
      <Button type="submit" label="Delete account for good" variant="destructive" size="lg" isLoading={busy} />
      <Button label="Keep my account" variant="ghost" size="lg" onClick={close} />
    </form></>;
}
const PasswordBox = ({ value, onChange, error }: { value: string; onChange: (v: string) => void; error: string }) => <TextInput label="Your password" type="password" autoComplete="current-password" value={value} onChange={onChange} status={error ? { type: 'error', message: error } : undefined} />;
