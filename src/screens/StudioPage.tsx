import { useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { Switch } from '@astryxdesign/core/Switch';
import { useToast } from '@astryxdesign/core/Toast';
import { Portrait, Video } from '../parts';
import { openReport } from './Safety';
import { go, people, startCamera, useAct, useApi, useCamera, useLeft, useSnapshot } from '../hooks';

export function StudioPage() {
  const api = useApi(), act = useAct(), cam = useCamera(), toast = useToast(); const { state } = useSnapshot();
  const s = state!.studio!, me = state!.me!, call = state!.call?.role === 'host' ? state!.call : null;
  const [stopping, setStopping] = useState(false), [starting, setStarting] = useState(false);
  const ring = useLeft(call?.phase === 'ringing' ? call.until : null, 250), gap = useLeft(s.nextAt, 250);
  const next = s.line.find((e) => !e.busy) ?? s.line[0]; // someone on another host's call waits their turn
  const link = `${location.origin}/#/host/${me.handle}`;
  async function live() { setStarting(true); if (await startCamera(api)) await act('goLive'); setStarting(false); }
  return (
    <main className="studio">
      <section className="stage">
        <div className="wrap">
          <div className="monitor">
            {cam.stream ? <Video stream={cam.stream} mirror muted label="Your camera preview" /> : <div className="off"><p>{cam.error || 'Your camera turns on when you go live. Fans only see you during their own call.'}</p></div>}
            {s.live && <span className="live">Live</span>}
          </div>
          <div className="desk">
            {!s.live ? <>
              <h1>{s.waiting ? `${people(s.waiting)} waiting for you` : 'Your line is empty'}</h1>
              <p>{next ? `You'll start with ${next.fan.name}. Take as many calls as you like, then stop. Everyone else keeps their place for next time.` : 'Share your link so fans can get in line, even before you go live.'}</p>
              <div className="row"><Button label="Go live" variant="primary" size="lg" isLoading={starting} onClick={live} />{!api.demo && <Button label="Copy your link" size="lg" onClick={() => navigator.clipboard.writeText(link).then(() => toast({ body: 'Link copied' }), () => toast({ body: link }))} />}</div>
            </> : <>
              {call?.phase === 'ringing' ? <div className="now"><Portrait who={call.peer} /><div><h1>Calling {call.peer.name}</h1><p>{call.question || 'Just saying hi'}</p><p>{Math.ceil(ring / 1000)} seconds to answer{call.peerOnline ? '' : '. They have the app closed, so we sent an alert.'}</p></div></div>
                : s.nextAt ? <><h1>{next?.fan.name} is up in {Math.ceil(gap / 1000)}</h1><p>{next?.question || 'Just saying hi'}</p></>
                : <><h1>{next ? `${next.fan.name} is next` : 'Nobody in line'}</h1><p>{next ? next.question || 'Just saying hi' : "Stay live. We'll call the next fan as soon as they join."}</p></>}
              <div className="row">
                {!call && next && <Button label={s.nextAt ? 'Call now' : `Call ${next.fan.name.split(' ')[0]}`} variant="primary" size="lg" onClick={() => act('callNext')} />}
                <Button label="Stop for now" size="lg" onClick={() => setStopping(true)} />
              </div>
              <p>{s.sessionServed === 0 ? 'No calls yet this session.' : `${s.sessionServed} ${s.sessionServed === 1 ? 'call' : 'calls'} this session.`}</p>
            </>}
          </div>
        </div>
      </section>
      <div className="wrap cols">
        <section>
          <h2>In line <span className="count">{s.waiting}</span></h2>
          {s.line.length ? <ol className="queue">{s.line.map((e, i) => (
            <li key={e.id}><span className="pos">{i + 1}</span><Portrait who={e.fan} /><span className="body"><b>{e.fan.name}</b><span>{e.question || 'Just saying hi'}</span>{e.busy && <span>On another call right now, keeps their place</span>}{e.missed > 0 && <span>Missed one turn</span>}</span>
              <MoreMenu label={`Options for ${e.fan.name}`} items={[{ label: 'Remove from line', onClick: () => act('removeFan', { entryId: e.id }) }, { label: 'Report', onClick: () => openReport(e.fan) }, { label: 'Remove and block', onClick: () => act('removeFan', { entryId: e.id, block: true }) }]} /></li>))}
            {s.waiting > s.line.length && <li className="rest">and {s.waiting - s.line.length} more</li>}</ol>
            : <EmptyState title="Nobody in line yet" description="Fans who join show up here in order, with their question." />}
        </section>
        <section className="settings">
          <h2>How your line works</h2>
          <Switch label="Call the next fan automatically" description="There's a short pause between calls. Turn this off to start each call yourself." value={s.auto} onChange={(v) => act('setRoom', { auto: v })} labelPosition="start" labelSpacing="spread" />
          <Switch label="Let new people join" description="Turn this off when the line is long enough." value={s.accepting} onChange={(v) => act('setRoom', { accepting: v })} labelPosition="start" labelSpacing="spread" />
          <div><Button label="Edit your page" onClick={() => go('account')} /></div>
        </section>
      </div>
      <AlertDialog isOpen={stopping} onOpenChange={setStopping} title="Stop for now?" actionVariant="primary" actionLabel="Stop for now" cancelLabel="Keep going"
        description={next ? `${people(s.waiting + (call ? 1 : 0))} will keep their place. Next time you go live, you'll start with ${(call ?? { peer: next.fan }).peer.name}.` : 'Fans can still join your line while you are away.'}
        onAction={() => { setStopping(false); act('stop'); }} />
    </main>
  );
}
