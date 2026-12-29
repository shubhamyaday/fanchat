import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Flag, Mic, MicOff } from 'lucide-react';
import { Portrait, Print, Video } from '../parts';
import { openReport } from './Safety';
import { PhotoActions } from './Photos';
import { go, startCamera, useAct, useApi, useCamera, useLeft, useSnapshot } from '../hooks';
import { grab } from '../photo';
import type { Call, Face } from '../types';

/** Fan side: it's your turn. */
export function YourTurn({ call }: { call: Call }) {
  const api = useApi(), act = useAct(), cam = useCamera(); const left = useLeft(call.until, 250), [busy, setBusy] = useState(false);
  async function join() { setBusy(true); if (await startCamera(api)) await act('accept'); setBusy(false); }
  return (
    <div className="call turn" role="dialog" aria-label="It's your turn">
      <Portrait who={call.peer} />
      <h1>{call.peer.name} is ready for you</h1>
      <p>{cam.error || (call.question ? `You asked: ${call.question}` : "You're just saying hi.")}</p>
      <Button label={cam.error ? 'Try camera again' : `Join now (${Math.ceil(left / 1000)})`} variant="primary" size="lg" isLoading={busy || cam.starting} onClick={join} />
      <Button label="Skip my turn and leave the line" variant="ghost" onClick={() => act('hangup')} />
    </div>
  );
}

export function CallScreen({ call, onPhoto }: { call: Call; onPhoto: (callId: string) => void }) {
  const api = useApi(), act = useAct(), cam = useCamera(); const me = useSnapshot().state!.me!;
  const [remote, setRemote] = useState<MediaStream | null>(null), [playing, setPlaying] = useState(false), [quiet, setQuiet] = useState(false), [ending, setEnding] = useState(false);
  const mine = useRef<HTMLVideoElement>(null), theirs = useRef<HTMLVideoElement>(null), shot = useRef(false);
  const live = call.phase === 'live', isHost = call.role === 'host';
  const left = useLeft(call.until, 50), secs = Math.ceil(left / 1000), smile = live && secs <= 5, flash = live && left <= 0;

  useEffect(() => { startCamera(api); }, []);
  useEffect(() => { if (cam.stream) return api.connect(call, cam.stream, (s) => { setRemote(s); setPlaying(false); }); }, [call.id, cam.stream]);
  useEffect(() => { if (playing && call.phase === 'connecting') act('ready', { callId: call.id }); }, [playing, call.phase]);
  useEffect(() => { cam.stream?.getAudioTracks().forEach((t) => { t.enabled = !quiet; }); return () => cam.stream?.getAudioTracks().forEach((t) => { t.enabled = true; }); }, [quiet, cam.stream]);
  useEffect(() => { // the photo moment: both phones save what they see at zero
    if (!flash || shot.current) return;
    shot.current = true;
    const own = grab(mine.current), peer = grab(theirs.current);
    onPhoto(call.id);
    const send = (tries: number): any => api.uploadPhoto(call.id, own, peer).catch(() => tries && setTimeout(() => send(tries - 1), 1500));
    send(2);
  }, [flash]);

  const theirName = call.peer.name.split(' ')[0];
  const pane = (who: Face, el: any, isMe: boolean) => <div className="pane">{el}<span className="tag">{isMe ? 'You' : who.name}</span></div>;
  return (
    <div className={`call live-call ${smile ? 'smile' : ''} ${flash ? 'flash' : ''}`} role="dialog" aria-label={`Call with ${call.peer.name}`}>
      <div className="booth">
        {pane(call.peer, <><Video stream={remote} videoRef={theirs} label={call.peer.name} onPlaying={() => setPlaying(true)} />{!remote && <div className="connecting"><Portrait who={call.peer} /><p>Connecting to {theirName}…</p></div>}</>, false)}
        <div className="clock" aria-live={smile ? 'assertive' : 'off'}>
          {smile ? <><b>{flash ? 'Got it!' : 'Smile!'}</b>{!flash && <span className="num" key={secs}>{secs}</span>}</>
            : live ? <span className="num" role="timer" aria-label={`${secs} seconds left`}>{secs}</span> : <span className="soon">Your minute starts when you both connect</span>}
          {live && <span className="bar" style={{ transform: `scaleX(${Math.min(1, left / 60000)})` }} />}
        </div>
        {pane(me, <Video stream={cam.stream} videoRef={mine} mirror muted label="You" />, true)}
      </div>
      <div className="controls">
        <p className="asks">{call.question ? <><b>{isHost ? `${theirName} asks` : 'You asked'}</b> {call.question}</> : <b>{isHost ? `${theirName} is just saying hi` : 'Say hi!'}</b>}</p>
        <div className="row">
          <IconButton label={quiet ? 'Unmute' : 'Mute'} aria-pressed={quiet} icon={quiet ? <MicOff size={20} /> : <Mic size={20} />} onClick={() => setQuiet(!quiet)} />
          <IconButton label={`Report ${theirName}`} icon={<Flag size={20} />} onClick={() => openReport(call.peer)} />
          {isHost && live && !smile && <Button label="Finish with photo" onClick={() => act('wrapUp')} />}
          <Button label={isHost ? 'End call' : 'Leave'} variant="destructive" onClick={() => setEnding(true)} />
        </div>
      </div>
      <Dialog isOpen={ending} onOpenChange={setEnding} width={400}>
        <DialogHeader title={isHost ? 'End this call now?' : 'Leave the call?'} onOpenChange={() => setEnding(false)} />
        <div className="stack">
          <p>{isHost ? `This ends the call without a photo. ${theirName} can't come back unless they join the line again.` : "You won't get a photo, and you'll need to join the line again for another turn."}</p>
          <Button label={isHost ? 'End now' : 'Leave now'} variant="destructive" size="lg" onClick={() => act('hangup')} />
          {<Button label={`${isHost ? 'End' : 'Leave'} now and block ${theirName}`} size="lg" onClick={() => act('hangup', { block: true })} />}
          <Button label="Stay on the call" variant="ghost" size="lg" onClick={() => setEnding(false)} />
        </div>
      </Dialog>
    </div>
  );
}

/** Fan side: straight after the call, wait for the print and hand it over. */
export function AfterCall({ since, host, onClose }: { since: Set<string>; host: Face; onClose: () => void }) {
  const { state } = useSnapshot(); const m = state!.moments.find((x) => !since.has(x.id));
  return (
    <div className="call after" role="dialog" aria-label="Your photo">
      <h1>{m ? `You met ${host.name}` : 'Making your photo'}</h1>
      <div className="develop">{m ? <Print m={m} /> : <div className="print blank">Printing…</div>}</div>
      {m && <PhotoActions m={m} />}
      <Button label={m ? 'Done' : 'Close'} variant="ghost" onClick={() => { onClose(); go(m ? 'photos' : ''); }} />
      {m && <p>It's saved in your Photos too.</p>}
      <Button label={`Report ${host.name.split(' ')[0]}`} variant="ghost" size="sm" onClick={() => openReport(host)} />
    </div>
  );
}
