import { useState } from 'react';
import { forget } from '../lib/push';
import { db, fn, say } from '../lib/supabase';
import { C } from '../lib/theme';
import { Button, Field, T } from './kit';

/** Used in the app and on the public web page. The password is always checked again. */
export function DeleteForm({ email: known, onDone }: { email?: string; onDone: () => void }) {
  const [email, setEmail] = useState(known ?? ''), [password, setPassword] = useState(''), [error, setError] = useState('');
  return <>
    <T>This erases your profile, picture, places in line, questions, alerts and photos. The other person in each photo loses it here too, but copies they've saved stay with them. Reports about an account are kept for up to a year for safety.</T>
    <T v="strong">It happens at once and can't be undone.</T>
    {!known && <Field label="Email" value={email} onChange={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />}
    <Field label="Your password" value={password} onChange={(v) => { setPassword(v); setError(''); }} secureTextEntry autoComplete="current-password" error={error} />
    <Button label="Delete account for good" look="danger" wide onPress={async () => {
      if (!password) return setError('Enter your password.');
      try { await fn('delete-account', { email, password }); await forget(); await db.auth.signOut({ scope: 'local' }); onDone(); } catch (e) { setError(say(e)); }
    }} />
  </>;
}
