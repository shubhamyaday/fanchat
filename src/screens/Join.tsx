import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Page, Portrait } from '../parts';
import { go, stopCamera, useApi, useSnapshot } from '../hooks';
import { Agree, PrivacyControls } from './Safety';
import { shrink } from '../photo';
import { useToast } from '@astryxdesign/core/Toast';

function PhotoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [error, setError] = useState('');
  return <div className="photofield">
    {value && <img src={value} alt="Your chosen picture" />}
    <label>{value ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setError(''); try { onChange(await shrink(f)); } catch (x: any) { setError(x.message); } }} /></label>
    <span role="status">{error || 'Fans see this on your page.'}</span>
  </div>;
}

export function Join({ as, next }: { as?: string; next?: string }) {
  const api = useApi();
  const [mode, setMode] = useState<'new' | 'back'>('new'), [role, setRole] = useState(as === 'host' ? 'host' : 'fan'), [error, setError] = useState(''), [busy, setBusy] = useState(false), [agreed, setAgreed] = useState(false);
  const [f, setF] = useState({ name: '', handle: '', password: '', category: '', bio: '', photo: '' });
  const put = (k: string) => (v: string) => { setF((o) => ({ ...o, [k]: v })); setError(''); };
  async function submit(e: any) {
    e.preventDefault();
    if (mode === 'new' && !agreed) return setError('Tick the box to accept the terms and privacy policy.');
    setBusy(true); setError('');
    try {
      await (mode === 'new' ? api.signup({ ...f, role, accept: agreed }) : api.login({ handle: f.handle, password: f.password }));
      go(next ? `host/${next}` : mode === 'new' && role === 'host' ? 'studio' : '');
    } catch (x: any) { setError(x.message); setBusy(false); }
  }
  const isNew = mode === 'new';
  return (
    <Page title={isNew ? 'Create your account' : 'Sign in'} lead={next && isNew ? 'One quick step, then you can join the line.' : undefined}>
      <form className="account" onSubmit={submit}>
        {isNew && <SegmentedControl label="Account type" value={role} onChange={setRole} layout="fill" size="lg"><SegmentedControlItem value="fan" label="I'm a fan" /><SegmentedControlItem value="host" label="I'm a host" /></SegmentedControl>}
        {isNew && <TextInput label="Name" description={role === 'host' ? 'The name your fans know you by.' : 'Hosts see this when they call you.'} value={f.name} onChange={put('name')} autoComplete="name" />}
        <TextInput label="Username" value={f.handle} onChange={put('handle')} autoComplete="username" autoCapitalize="none" hasSpellCheck={false} />
        <TextInput label="Password" description={isNew ? 'At least 8 characters.' : undefined} type="password" value={f.password} onChange={put('password')} autoComplete={isNew ? 'new-password' : 'current-password'} />
        {isNew && role === 'host' && <>
          <TextInput label="What you're known for" placeholder="Singer, comedian, chef" value={f.category} onChange={put('category')} isOptional />
          <TextArea label="About you" value={f.bio} onChange={put('bio')} maxLength={160} htmlMaxLength={160} rows={2} isOptional />
          <PhotoField value={f.photo} onChange={put('photo')} />
        </>}
        {isNew && <Agree value={agreed} onChange={(v) => { setAgreed(v); setError(''); }} />}
        {error && <Banner status="error" title={error} />}
        <Button type="submit" size="lg" variant="primary" width="100%" isLoading={busy} label={isNew ? 'Create account' : 'Sign in'} />
        <Button variant="ghost" width="100%" label={isNew ? 'I already have an account' : 'Create a new account'} onClick={() => { setMode(isNew ? 'back' : 'new'); setError(''); }} />
      </form>
    </Page>
  );
}

export function Account() {
  const api = useApi(), toast = useToast(); const me = useSnapshot().state!.me!;
  const [f, setF] = useState({ name: me.name, category: me.category, bio: me.bio, photo: '' }), [busy, setBusy] = useState(false);
  const put = (k: string) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  return (
    <Page title="Your account" lead={`@${me.handle}`}>
      <form className="account" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api.saveProfile({ ...f, photo: f.photo || undefined }); toast({ body: 'Changes saved' }); } catch (x: any) { toast({ body: x.message, type: 'error', isAutoHide: true }); } setBusy(false); }}>
        <TextInput label="Name" value={f.name} onChange={put('name')} />
        {me.role === 'host' && <><TextInput label="What you're known for" value={f.category} onChange={put('category')} /><TextArea label="About you" value={f.bio} onChange={put('bio')} maxLength={160} htmlMaxLength={160} rows={2} />{!f.photo && me.photo && <Portrait who={me} className="current" />}<PhotoField value={f.photo} onChange={put('photo')} /></>}
        <Button type="submit" label="Save changes" variant="primary" size="lg" isLoading={busy} />
        {!api.demo && <Button label="Sign out" variant="ghost" onClick={async () => { stopCamera(); await api.logout(); go(''); }} />}
      </form>
      <PrivacyControls />
    </Page>
  );
}
