import { useState } from 'react';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Button } from '@astryxdesign/core/Button';
import { go, stopCamera, useApi, useSnapshot } from './hooks';

/** Demo build only: switch sides without two accounts. */
export function DemoBar() {
  const api = useApi() as any, { state } = useSnapshot(); const [side, setSide] = useState('fan'); const call = state?.call;
  const skip = call?.phase === 'live' && call.leftMs > 6000;
  return <div className={`demobar ${call && call.phase !== 'ringing' ? 'incall' : ''}`}><p>Demo with drawn sample people. Other fans' calls run short so the line moves.</p>
    {skip ? <Button size="sm" label="Skip to the photo" onClick={() => api.skip()} /> : !call && <SegmentedControl size="sm" label="See the app as" value={side} onChange={(v) => { setSide(v); stopCamera(); api.viewAs(v); go(v === 'host' ? 'studio' : ''); }}><SegmentedControlItem value="fan" label="Fan side" /><SegmentedControlItem value="host" label="Host side" /></SegmentedControl>}</div>;
}
