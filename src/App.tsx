import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { IconButton } from '@astryxdesign/core/IconButton';
import { useToast } from '@astryxdesign/core/Toast';
import { Bell, Camera, Compass, ShieldAlert, Ticket, Video } from 'lucide-react';
import { go, stopCamera, useAct, useApi, useRoute, useSnapshot } from './hooks';
import { Portrait } from './parts';
import { Discover } from './screens/Discover';
import { HostPage } from './screens/HostPage';
import { LinesPage, TicketPage } from './screens/TicketPage';
import { Photos } from './screens/Photos';
import { Account, Join } from './screens/Join';
import { StudioPage } from './screens/StudioPage';
import { AcceptAgain, ReportDialog, SafetyPage } from './screens/Safety';
import { AfterCall, CallScreen, YourTurn } from './screens/CallScreen';
import { DemoBar } from './DemoBar';
import type { Face } from './types';

let audio: AudioContext | null = null;
addEventListener('pointerdown', () => { audio ??= new AudioContext(); audio.resume(); }, { once: true });
function chime(notes: number[]) {
  if (audio?.state !== 'running') return;
  notes.forEach((f, i) => {
    const t = audio!.currentTime + i * 0.16, o = audio!.createOscillator(), g = audio!.createGain();
    o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(audio!.destination); o.start(t); o.stop(t + 0.4);
  });
}

export function App() {
  const api = useApi(), toast = useToast(), act = useAct(), route = useRoute(); const { state, link, notice } = useSnapshot();
  const [bell, setBell] = useState(false), [after, setAfter] = useState<{ since: Set<string>; host: Face } | null>(null);
  const latest = useRef(state); latest.current = state;
  const lastCall = useRef(state?.call ?? null), photographed = useRef(''), closers = useRef<(() => void)[]>([]);
  const viewing = useRef(route); viewing.current = route;
  const clearToasts = () => { closers.current.forEach((f) => f()); closers.current = []; };
  const [page, arg, arg2] = route.split('/').map(decodeURIComponent);

  useEffect(() => api.onNotice((n) => {
    const urgent = n.type === 'turn' || n.type === 'next' || n.type === 'near';
    if (urgent) { chime(n.type === 'turn' ? [660, 880, 1100, 880, 1100] : [660, 880]); navigator.vibrate?.(n.type === 'turn' ? [200, 100, 200, 100, 200] : 200); }
    if (n.type === 'turn' || latest.current?.call) return; // the call screens say it themselves
    if (n.type === 'photo' && photographed.current) return; // already on screen
    if ((n.type === 'next' || n.type === 'near') && viewing.current === n.link) return; // the page already shows it
    clearToasts();
    closers.current.push(toast({ body: <span><b>{n.title}</b><br />{n.body}</span>, isAutoHide: true, autoHideDuration: urgent ? 9000 : 6000, uniqueID: n.id }));
  }), [api]);

  useEffect(() => { if (notice) { stopCamera(); go(''); toast({ body: notice, type: 'error' }); } }, [notice]);

  const call = state?.call ?? null, me = state?.me;
  useEffect(() => { document.title = call?.phase === 'ringing' && call.role === 'fan' ? 'Your turn! Join now' : state?.tickets.some((t) => t.host.live && t.ahead === 0) ? "You're next | Fanchat" : 'Fanchat'; }, [call?.phase, state?.tickets]);

  // the camera is only on while it is needed
  const needsCamera = !!call || !!state?.studio?.live || page === 'ticket';
  useEffect(() => { if (!needsCamera) stopCamera(); }, [needsCamera]);

  useEffect(() => {
    const was = lastCall.current; lastCall.current = call;
    if (was && was.phase !== 'ringing' && !call && was.role === 'fan' && photographed.current !== was.id && link === 'on') toast({ body: `Your call with ${was.peer.name} ended.` });
    if (call) clearToasts();
    if (call?.role === 'fan' && call.phase === 'ringing') { setAfter(null); photographed.current = ''; }
  }, [call?.id, call?.phase]);
  useEffect(() => setAfter(null), [route]); // Back closes the photo screen
  function onPhoto(callId: string) {
    photographed.current = callId;
    const s = latest.current!;
    if (s.call?.role === 'fan') setAfter({ since: new Set(s.moments.map((m) => m.id)), host: s.call.peer });
  }

  if (!state) return <div className="boot"><p>{link === 'off' ? "Can't reach Fanchat. Trying again…" : 'Opening Fanchat…'}</p></div>;
  const unread = state.notices.filter((n) => !n.read).length;
  const nav = [
    { to: '', label: 'Hosts', icon: Compass, on: page === '' || page === 'host' },
    ...(me ? [{ to: 'lines', label: 'My lines', icon: Ticket, on: page === 'lines' || page === 'ticket', count: state.tickets.length }, { to: 'photos', label: 'Photos', icon: Camera, on: page === 'photos' }] : []),
    ...(state.studio ? [{ to: 'studio', label: 'Studio', icon: Video, on: page === 'studio' }] : []),
    ...(state.safety ? [{ to: 'safety', label: 'Safety', icon: ShieldAlert, on: page === 'safety', count: state.safety.open.length }] : []),
  ];
  const needsMe = !me && ['lines', 'ticket', 'photos', 'studio', 'account', 'safety'].includes(page);
  const screen = needsMe ? <Join /> : page === 'host' ? <HostPage key={arg} handle={arg} /> : page === 'ticket' ? <TicketPage key={arg} hostId={arg} /> : page === 'lines' ? <LinesPage /> : page === 'photos' ? <Photos />
    : page === 'safety' && state.safety ? <SafetyPage /> : page === 'studio' && state.studio ? <StudioPage /> : page === 'account' ? <Account key={me!.id} /> : page === 'join' && !me ? <Join as={arg} next={arg2} /> : <Discover />;

  return (
    <>
      {api.demo && <DemoBar />}
      <header className="top"><div className="wrap">
        <button className="wordmark" onClick={() => go('')} aria-label="Fanchat home">Fanchat</button>
        {me && <nav aria-label="Main">{nav.map((n) => <button key={n.to} onClick={() => go(n.to)} aria-current={n.on ? 'page' : undefined}><n.icon size={22} aria-hidden="true" /><span>{n.label}</span>{!!(n as any).count && <em>{(n as any).count}</em>}</button>)}</nav>}
        <div className="end">
          {me ? <>
            <span className="bell"><IconButton label={unread ? `Alerts, ${unread} new` : 'Alerts'} variant="ghost" icon={<Bell size={22} />} onClick={() => { setBell(true); }} />{unread > 0 && <i />}</span>
            <button className="self" onClick={() => go('account')} aria-label="Your account"><Portrait who={me} /></button>
          </> : <Button label="Sign in" size="md" onClick={() => go('join')} />}
        </div>
      </div></header>
      {link === 'off' && <p className="offline" role="status">You're offline. Reconnecting, and your places in line are safe.</p>}
      {screen}
      {call?.role === 'fan' && call.phase === 'ringing' && <YourTurn call={call} />}
      {call && call.phase !== 'ringing' && <CallScreen key={call.id} call={call} onPhoto={onPhoto} />}
      {after && !call && <AfterCall {...after} onClose={() => setAfter(null)} />}
      {me && !me.accepted && <AcceptAgain />}
      <ReportDialog />
      {!api.demo && !call && <footer className="foot"><div className="wrap"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/child-safety">Child safety</a><a href="/delete-account">Delete account</a></div></footer>}
      <Dialog isOpen={bell} onOpenChange={(o) => { setBell(o); if (!o && unread) act('readNotices'); }} width={440}>
        <DialogHeader title="Alerts" onOpenChange={() => { setBell(false); if (unread) act('readNotices'); }} />
        {state.notices.length ? <ul className="notices">{state.notices.map((n) => <li key={n.id} className={n.read ? '' : 'new'}><button onClick={() => { setBell(false); act('readNotices'); go(n.link); }}><b>{n.title}</b><span>{n.body}</span><time>{new Date(n.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></button></li>)}</ul>
          : <p className="note">Nothing yet. You'll get an alert here when your turn is close.</p>}
      </Dialog>
    </>
  );
}
