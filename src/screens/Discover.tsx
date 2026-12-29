import { useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Portrait } from '../parts';
import { go, people, useApi, useSnapshot } from '../hooks';
import type { Host } from '../types';

const status = (h: Host) => (h.live ? `Live now, ${people(h.waiting)} in line` : h.waiting ? `${people(h.waiting)} in line` : 'No line yet');

export function Discover() {
  const { state } = useSnapshot(); const [q, setQ] = useState(''); const { demo } = useApi();
  const hosts = useMemo(() => { const s = q.trim().toLowerCase(); return state!.hosts.filter((h) => `${h.name} ${h.handle} ${h.category}`.toLowerCase().includes(s)); }, [state!.hosts, q]);
  const top = !q && hosts[0]?.live ? hosts[0] : null;
  const rest = top ? hosts.slice(1) : hosts;
  return (
    <main>
      <section className="marquee">
        <div className="wrap">
          <div className="pitch">
            <h1>Sixty seconds, face to face</h1>
            <p>Join the line for free. Ask a question or just say hi. You both leave with a photo.</p>
            {top ? (
              <div className="feature-text">
                <h2>{top.name}</h2>
                <p>{[top.category, status(top)].filter(Boolean).join('. ')}.</p>
                <Button label={`Get in line for ${top.name.split(' ')[0]}`} variant="primary" size="lg" onClick={() => go(`host/${top.handle}`)} />
              </div>
            ) : !state!.me && <Button label="Create an account" variant="primary" size="lg" onClick={() => go('join')} />}
          </div>
          {top && <button className="feature" onClick={() => go(`host/${top.handle}`)} aria-label={`Open ${top.name}`}><Portrait who={top} /><span className="live">Live</span></button>}
        </div>
      </section>
      <section className="wrap doors">
        <div className="doorshead"><h2>{q ? 'Results' : 'Hosts'}</h2><TextInput label="Search hosts" isLabelHidden type="search" startIcon="search" placeholder="Search by name or topic" value={q} onChange={setQ} width={300} hasClear /></div>
        {demo && <p className="note">Everyone here is a made-up sample host.</p>}
        {rest.length ? (
          <ul>{rest.map((h) => (
            <li key={h.id}><button onClick={() => go(`host/${h.handle}`)}>
              <span className="door"><Portrait who={h} />{h.live && <span className="live">Live</span>}</span>
              <b>{h.name}</b><span>{h.category || `@${h.handle}`}</span><span>{status(h)}</span>
            </button></li>))}
          </ul>
        ) : q ? <EmptyState title={`No hosts match "${q}"`} description="Check the spelling, or search by topic." />
          : !top && <EmptyState title="No hosts yet" description="Create a host account to open the first line." actions={<Button label="Become a host" onClick={() => go('join/host')} />} />}
      </section>
    </main>
  );
}
