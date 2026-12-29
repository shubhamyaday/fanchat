import { useEffect, useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Line, Portrait, Video, Page } from '../parts';
import { go, startCamera, useAct, useApi, useCamera, useSnapshot, wait } from '../hooks';
import type { AlertStatus } from '../types';

export function TicketPage({ hostId }: { hostId: string }) {
  const api = useApi(), act = useAct(), cam = useCamera(); const { state } = useSnapshot();
  const t = state!.tickets.find((x) => x.host.id === hostId);
  const [alerts, setAlerts] = useState<AlertStatus | null>(null), [leaving, setLeaving] = useState(false), [draft, setDraft] = useState<string | null>(null), [asking, setAsking] = useState(false);
  useEffect(() => { api.alerts().then(setAlerts); }, []);
  if (!t) {
    const h = state!.hosts.find((x) => x.id === hostId);
    return <main className="page"><EmptyState title="You're not in this line" description={h ? `Your turn with ${h.name} is over, or you left the line.` : 'Your turn is over, or you left the line.'} actions={<Button label={h ? 'Join again' : 'See all hosts'} variant="primary" onClick={() => go(h ? `host/${h.handle}` : '')} />} /></main>;
  }
  const { host, ahead } = t, first = host.name.split(' ')[0];
  return (
    <main className="ticket">
      <section className={`place ${host.live && ahead === 0 ? 'next' : ''}`}>
        <div className="wrap">
          <p className="who">Your place in line for {host.name}</p>
          <h1>{ahead === 0 ? "You're next" : <><span className="num">{ahead}</span> ahead of you</>}</h1>
          <Line host={host} ahead={ahead} total={t.total} />
          <p>{!host.live ? `${first} isn't live right now. Your place is saved, even overnight. We'll alert you when the line starts moving.`
            : ahead === 0 ? 'Keep this screen open. Your call can start any moment.'
            : `Your turn is in ${wait(t.waitMs)}. You can leave this screen and we'll alert you when you're close.`}</p>
        </div>
      </section>
      <div className="wrap ready">
        {alerts === 'off' && <Banner status="info" title="Get an alert when you're close" description="We'll tell you at 3rd place, when you're next, and when it's your turn." endContent={<Button label="Turn on alerts" size="sm" isLoading={asking} onClick={async () => { setAsking(true); setAlerts(await api.enableAlerts().catch(() => 'off' as const)); setAsking(false); }} />} />}
        {alerts === 'blocked' && <Banner status="warning" title="Alerts are blocked" description="Allow notifications for Fanchat in your browser settings, or keep this screen open." />}
        {alerts === 'install' && <Banner status="info" title="Add Fanchat to your Home Screen to get alerts" description="In Safari, tap Share, then Add to Home Screen. Until then, keep this screen open." />}
        {alerts === 'unsupported' && <Banner status="warning" title="This browser can't show alerts" description="Keep this screen open so you don't miss your turn." />}
        <div className="cols">
          <section>
            <h2>Check your camera</h2>
            <div className="preview">
              {cam.stream ? <Video stream={cam.stream} mirror muted label="Your camera preview" /> : <div className="off"><p>{cam.error || `See how you'll look to ${first}. Nobody else can see this.`}</p><Button label={cam.error ? 'Try again' : 'Turn on camera'} isLoading={cam.starting} onClick={() => startCamera(api)} /></div>}
            </div>
          </section>
          <section>
            <h2>{t.question ? 'Your question' : "You're just saying hi"}</h2>
            {draft === null ? <>
              {t.question && <p className="question">{t.question}</p>}
              <div className="row"><Button label={t.question ? 'Edit question' : 'Add a question'} onClick={() => setDraft(t.question)} /><Button label="Leave the line" variant="ghost" onClick={() => setLeaving(true)} /></div>
            </> : <div className="stack">
              <TextArea label={`Your question for ${first}`} isLabelHidden value={draft} onChange={setDraft} maxLength={140} htmlMaxLength={140} hasAutoFocus />
              <div className="row"><Button label="Save question" variant="primary" onClick={async () => { if (await act('editQuestion', { hostId, question: draft })) setDraft(null); }} /><Button label="Cancel" variant="ghost" onClick={() => setDraft(null)} /></div>
            </div>}
          </section>
        </div>
      </div>
      <AlertDialog isOpen={leaving} onOpenChange={setLeaving} title="Leave the line?" description={`You'll lose your place. If you join again, you'll start at the end of ${first}'s line.`} actionLabel="Leave the line" cancelLabel="Stay in line" onAction={async () => { setLeaving(false); await act('leave', { hostId }); go('lines'); }} />
    </main>
  );
}

export function LinesPage() {
  const { state } = useSnapshot();
  return (
    <Page title="My lines">
      {state!.tickets.length ? <ul className="rows">{state!.tickets.map((t) => (
        <li key={t.id}><button onClick={() => go(`ticket/${t.host.id}`)}>
          <Portrait who={t.host} /><span><b>{t.host.name}</b><span>{t.host.live ? `Live, your turn is in ${wait(t.waitMs)}` : 'Not live. Your place is saved.'}</span></span>
          <strong>{t.ahead === 0 ? 'Next' : `${t.ahead} ahead`}</strong>
        </button></li>))}</ul>
        : <EmptyState title="You're not in any lines" description="Pick a host, join their line, and your place shows up here." actions={<Button label="See hosts" variant="primary" onClick={() => go('')} />} />}
    </Page>
  );
}
