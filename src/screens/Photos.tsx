import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useToast } from '@astryxdesign/core/Toast';
import { Page, Print } from '../parts';
import { go, useApi, useSnapshot } from '../hooks';
import { fileName, print } from '../photo';
import type { Moment } from '../types';

export function PhotoActions({ m }: { m: Moment }) {
  const api = useApi(), toast = useToast(); const [busy, setBusy] = useState(false);
  const canShare = !api.demo && !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  const run = (fn: (src: string) => Promise<any>) => async () => {
    setBusy(true);
    try { await fn(await print(api, m)); } catch (e: any) { if (e?.name !== 'AbortError') toast({ body: e?.message || "The photo couldn't be saved. Try again.", type: 'error', isAutoHide: true }); }
    setBusy(false);
  };
  return <div className="row"><Button label="Download photo" variant="primary" size="lg" isLoading={busy} onClick={run((s) => api.saveFile(fileName(m), s))} />
    {canShare && <Button label="Share" size="lg" onClick={run(async (s) => navigator.share({ files: [new File([await (await fetch(s)).blob()], fileName(m), { type: 'image/jpeg' })] }))} />}</div>;
}

export function Photos() {
  const { state } = useSnapshot(); const [open, setOpen] = useState<Moment | null>(null);
  return (
    <Page title="Photos" lead={state!.moments.length ? 'One from every call you finish.' : undefined}>
      {state!.moments.length ? <ul className="prints">{state!.moments.map((m) => <li key={m.id}><button onClick={() => setOpen(m)} aria-label={`Open photo of ${m.host.name} and ${m.fan.name}`}><Print m={m} /></button></li>)}</ul>
        : <EmptyState title="No photos yet" description="Fanchat takes one in the last five seconds of every call and saves it here." actions={<Button label="See hosts" variant="primary" onClick={() => go('')} />} />}
      <Dialog isOpen={!!open} onOpenChange={(o) => !o && setOpen(null)} width={440} maxHeight="92dvh">
        {open && <><DialogHeader title={`${open.host.name} and ${open.fan.name}`} onOpenChange={() => setOpen(null)} /><div className="stack"><Print m={open} /><PhotoActions m={open} /></div></>}
      </Dialog>
    </Page>
  );
}
