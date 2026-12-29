import { useEffect, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Flag } from 'lucide-react';
import { Portrait } from '../parts';
import { go, people, useAct, useApi, useSnapshot, wait } from '../hooks';
import { openReport } from './Safety';
import type { Host } from '../types';

export function HostPage({ handle }: { handle: string }) {
  const api = useApi(), act = useAct(); const { state } = useSnapshot();
  const listed = state!.hosts.find((h) => h.handle === handle);
  const [fetched, setFetched] = useState<Host | null | undefined>(undefined);
  useEffect(() => { if (!listed) api.findHost(handle).then(setFetched); }, [handle, !listed]);
  const [kind, setKind] = useState('question'), [question, setQuestion] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const host = listed ?? fetched;
  if (host === undefined) return <main className="page" aria-busy="true" />;
  if (!host) return <main className="page"><EmptyState title="No host with that name" description="The link may be mistyped, or the host has left Fanchat." actions={<Button label="See all hosts" onClick={() => go('')} />} /></main>;

  const first = host.name.split(' ')[0];
  const inLine = state!.tickets.some((t) => t.host.id === host.id);
  const mine = state!.me?.id === host.id, blocked = state!.me?.blocked.some((b) => b.id === host.id);
  async function join() {
    if (kind === 'question' && !question.trim()) return setError('Type your question, or choose "Just say hi".');
    if (!state!.me) return go(`join/fan/${host!.handle}`);
    setBusy(true);
    if (await act('join', { hostId: host!.id, kind, question })) go(`ticket/${host!.id}`);
    setBusy(false);
  }
  return (
    <main className="page hostpage">
      <div className="door big"><Portrait who={host} />{host.live && <span className="live">Live</span>}</div>
      <div>
        <h1>{host.name}</h1>
        <p className="sub">{[host.category, `@${host.handle}`].filter(Boolean).join(', ')}</p>
        {host.bio && <p className="bio">{host.bio}</p>}
        {!blocked && <p className="lineinfo">{host.waiting ? <><b>{people(host.waiting)}</b> in line. {host.live ? `If you join now, your turn is in ${wait(host.waiting * 70_000)}.` : `${first} isn't live yet, so you'll get an alert when the line starts moving.`}</> : host.live ? `${first} is live and the line is empty. You'd be next.` : `Be the first in line. You'll get an alert when ${first} goes live.`}</p>}
        {mine ? <Button label="Open your studio" variant="primary" size="lg" onClick={() => go('studio')} />
          : blocked ? <div className="lineinfo"><p><b>You blocked {first}.</b> Unblock them to join the line.</p><br /><Button label={`Unblock ${first}`} size="lg" onClick={() => act('unblock', { userId: host.id })} /></div>
          : inLine ? <Button label="See your place in line" variant="primary" size="lg" onClick={() => go(`ticket/${host.id}`)} />
          : !host.accepting ? <p className="lineinfo"><b>This line is closed to new people right now.</b> Check back later.</p>
          : <form className="joinform" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <h2>What's your minute for?</h2>
              <SegmentedControl label="What's your minute for?" value={kind} onChange={(v) => { setKind(v); setError(''); }} layout="fill" size="lg">
                <SegmentedControlItem value="question" label="Ask a question" /><SegmentedControlItem value="hi" label="Just say hi" />
              </SegmentedControl>
              {kind === 'question' && <TextArea label={`Your question for ${first}`} description={`${first} sees this before and during your call.`} value={question} onChange={(v) => { setQuestion(v); setError(''); }} maxLength={140} htmlMaxLength={140} rows={3} status={error ? { type: 'error', message: error } : undefined} />}
              <Button type="submit" label="Join the line for free" variant="primary" size="lg" width="100%" isLoading={busy} />
            </form>}
        {!mine && state!.me && <div className="reportrow"><Button label={`Report ${first}`} variant="ghost" icon={<Flag size={18} />} onClick={() => openReport(host)} /></div>}
      </div>
    </main>
  );
}
