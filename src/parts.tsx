import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Face, Host, Moment } from './types';
import { useApi } from './hooks';
import { print } from './photo';

export const initials = (n: string) => n.split(' ').map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();

/** A person's picture, or their initials on their own color. */
export function Portrait({ who, className = '' }: { who: Face; className?: string }) {
  return <span className={`portrait tone${who.color} ${className}`} aria-hidden="true">{who.photo ? <img src={who.photo} alt="" /> : <b>{initials(who.name)}</b>}</span>;
}

export function Video({ stream, mirror, muted, videoRef, label, onPlaying }: { stream: MediaStream | null; mirror?: boolean; muted?: boolean; videoRef?: any; label: string; onPlaying?: () => void }) {
  const mine = useRef<HTMLVideoElement>(null), ref = videoRef ?? mine;
  useEffect(() => { const v = ref.current; if (v && v.srcObject !== stream) { v.srcObject = stream; if (stream) v.play().catch(() => {}); } }, [stream]);
  return <video ref={ref} className={mirror ? 'mirror' : ''} autoPlay playsInline muted={muted} aria-label={label} onPlaying={onPlaying} />;
}

/** The line itself: the host at the head, everyone ahead, you in yellow. */
export function Line({ host, ahead, total }: { host: Host; ahead: number; total: number }) {
  const MAX = 9, hidden = Math.max(0, ahead - MAX), shown = ahead - hidden, behind = Math.min(4, total - ahead - 1);
  return (
    <div className="line" role="img" aria-label={ahead === 0 ? `You are first in line for ${host.name}` : `${ahead} ahead of you in the line for ${host.name}`}>
      <Portrait who={host} className="head" />
      {Array.from({ length: shown }, (_, i) => <i key={`a${total - i}`} style={{ '--n': i } as any} />)}
      {hidden > 0 && <span className="more">+{hidden}</span>}
      <i className="you">You</i>
      {Array.from({ length: Math.max(0, behind) }, (_, i) => <i key={`b${i}`} className="behind" />)}
    </div>
  );
}

export function Print({ m, onReady }: { m: Moment; onReady?: (src: string) => void }) {
  const api = useApi(); const [src, setSrc] = useState(''); const [bad, setBad] = useState(false);
  useEffect(() => { let on = true; print(api, m).then((s) => { if (on) { setSrc(s); onReady?.(s); } }, () => on && setBad(true)); return () => { on = false; }; }, [m.id]);
  return src ? <img className="print" src={src} alt={`${m.host.name} and ${m.fan.name} on Fanchat`} /> : <div className="print blank">{bad ? "This photo couldn't load. Reload to try again." : 'Printing…'}</div>;
}

export const Page = ({ title, lead, children, end }: { title: string; lead?: string; children: ReactNode; end?: ReactNode }) => (
  <main className="page"><header className="pagehead"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{end}</header>{children}</main>
);
