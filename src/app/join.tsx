import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { refresh, useStore } from '../lib/store';
import { db, oops, rpc, say } from '../lib/supabase';
import { C } from '../lib/theme';
import { Agree } from '../ui/agree';
import { Button, Field, Page, T, Tick } from '../ui/kit';

type Mode = 'new' | 'back' | 'profile' | 'sent' | 'forgot' | 'code';
const blank = { email: '', password: '', name: '', handle: '', topic: '', bio: '' };
const DRAFT = 'fanchat.newProfile'; // kept while someone goes to confirm their email
export default function Join() {
  const { as } = useLocalSearchParams<{ as?: string }>(), { signedIn, state } = useStore();
  const [picked, setMode] = useState<Mode>('new'), [role, setRole] = useState<'fan' | 'host'>(as === 'host' ? 'host' : 'fan'), [agreed, setAgreed] = useState(false), [f, setF] = useState(blank), [code, setCode] = useState(''), [error, setError] = useState('');
  const mode: Mode = signedIn && state && !state.me ? 'profile' : picked;
  const put = (k: keyof typeof blank) => (v: string) => { setF((o) => ({ ...o, [k]: v })); setError(''); };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  useEffect(() => { if (state?.me && picked !== 'code') leave(); }, [state?.me?.id]);
  useEffect(() => { AsyncStorage.getItem(DRAFT).then((d) => { if (d) { const { role, ...rest } = JSON.parse(d); setF((o) => ({ ...o, ...rest })); setRole(role); } }); }, []);
  const profile = async () => { await rpc('create_profile', { name: f.name, handle: f.handle, role, topic: f.topic, bio: f.bio, accept: agreed }); await AsyncStorage.removeItem(DRAFT); await refresh(); };
  const go = (run: () => Promise<void>) => async () => { setError(''); try { await run(); } catch (e) { setError(say(e)); } };
  const need = () => {
    if (!f.name.trim()) throw oops('Enter your name.');
    if (!/^@?[a-z0-9_.]{3,24}$/i.test(f.handle.trim())) throw oops('Usernames are 3 to 24 letters, numbers, dots or underscores.');
    if (!agreed) throw oops('Tick the box to accept the terms and privacy policy.');
  };
  const signUp = go(async () => {
    need(); if (f.password.length < 8) throw oops('Use a password with at least 8 characters.');
    if (!(await rpc<boolean>('handle_free', { h: f.handle.replace(/^@/, '') }))) throw oops('That username is taken.');
    const { password, email, ...rest } = f; await AsyncStorage.setItem(DRAFT, JSON.stringify({ ...rest, role }));
    const { data, error } = await db.auth.signUp({ email: email.trim(), password }); if (error) throw error;
    if (data.session) await profile(); else setMode('sent');
  });
  const signIn = go(async () => { const { error } = await db.auth.signInWithPassword({ email: f.email.trim(), password: f.password }); if (error) throw error; });
  const oneError = !!error && <T c={C.red} accessibilityLiveRegion="polite" style={{ fontFamily: 'SofiaSans_700Bold' }}>{error}</T>;
  const email = <Field label="Email" value={f.email} onChange={put('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />;
  const about = <>
    <View accessibilityRole="radiogroup"><Tick role="radio" round on={role === 'fan'} onChange={() => setRole('fan')}><T><T v="strong">Fan.</T> I want to join lines.</T></Tick><Tick role="radio" round on={role === 'host'} onChange={() => setRole('host')}><T><T v="strong">Host.</T> I want to take calls.</T></Tick></View>
    <Field label="Name" hint={role === 'host' ? 'The name your fans know you by.' : 'Hosts see this when they call you.'} value={f.name} onChange={put('name')} max={40} autoComplete="name" />
    <Field label="Username" value={f.handle} onChange={put('handle')} autoCapitalize="none" autoCorrect={false} max={25} />
    {role === 'host' && <><Field label="What you're known for (optional)" placeholder="Singer, comedian, chef" value={f.topic} onChange={put('topic')} max={30} /><Field label="About you (optional)" value={f.bio} onChange={put('bio')} max={160} lines={2} /></>}</>;
  const agree = <Agree on={agreed} onChange={() => { setAgreed(!agreed); setError(''); }} />;

  if (mode === 'sent') return <Page><T v="h1">Check your email</T><T>We sent a link to {f.email}. Tap it to confirm your address, then come back and sign in.</T><Button label="I've confirmed, sign in" look="primary" wide onPress={signIn} />{oneError}</Page>;
  if (mode === 'forgot') return <Page><T v="h1">Reset your password</T><T>We'll email you a code.</T>{email}{oneError}<Button label="Send code" look="primary" wide onPress={go(async () => { const { error } = await db.auth.resetPasswordForEmail(f.email.trim()); if (error) throw error; put('password')(''); setMode('code'); })} /><Button label="Back to sign in" look="text" wide onPress={() => setMode('back')} /></Page>;
  if (mode === 'code') return <Page><T v="h1">Enter your code</T><T>If {f.email} has an account, a code is on its way.</T><Field label="Code" value={code} onChange={setCode} keyboardType="number-pad" autoComplete="one-time-code" /><Field label="New password" hint="At least 8 characters." value={f.password} onChange={put('password')} secureTextEntry autoComplete="new-password" />{oneError}
    <Button label="Save new password" look="primary" wide onPress={go(async () => { if (f.password.length < 8) throw oops('Use a password with at least 8 characters.'); const r = await db.auth.verifyOtp({ email: f.email.trim(), token: code.trim(), type: 'recovery' }); if (r.error) throw oops('That code is wrong or has expired.'); const u = await db.auth.updateUser({ password: f.password }); if (u.error) throw u.error; leave(); })} /></Page>;
  if (mode === 'profile') return <Page><T v="h1">One more step</T>{about}{agree}{oneError}<Button label="Create account" look="primary" wide onPress={go(async () => { need(); await profile(); })} /><Button label="Sign out" look="text" wide onPress={() => db.auth.signOut()} /></Page>;
  if (mode === 'back') return <Page><T v="h1">Sign in</T>{email}<Field label="Password" value={f.password} onChange={put('password')} secureTextEntry autoComplete="current-password" />{oneError}<Button label="Sign in" look="primary" wide onPress={signIn} /><Button label="I forgot my password" look="text" wide onPress={() => { setError(''); setMode('forgot'); }} /><Button label="Create a new account" look="text" wide onPress={() => { setError(''); setMode('new'); }} /></Page>;
  return <Page><T v="h1">Create your account</T>{about}{email}<Field label="Password" hint="At least 8 characters." value={f.password} onChange={put('password')} secureTextEntry autoComplete="new-password" />{agree}{oneError}<Button label="Create account" look="primary" wide onPress={signUp} /><Button label="I already have an account" look="text" wide onPress={() => { setError(''); setMode('back'); }} /></Page>;
}
