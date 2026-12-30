import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { forget } from '../lib/push';
import { act, toast, useStore } from '../lib/store';
import { db, say } from '../lib/supabase';
import { C } from '../lib/theme';
import { DeleteForm } from '../ui/delete';
import { Button, Field, Page, Portrait, row, Sheet, T } from '../ui/kit';
import { choosePicture } from '../ui/picture';
export default function Account() {
  const { state } = useStore(), me = state?.me;
  const [f, setF] = useState({ name: me?.name ?? '', topic: me?.topic ?? '', bio: me?.bio ?? '' }), [email, setEmail] = useState(''), [deleting, setDeleting] = useState(false);
  useEffect(() => { db.auth.getSession().then((r) => setEmail(r.data.session?.user.email ?? '')); }, []);
  if (!me) return <Page>{null}</Page>;
  const save = (photo?: string) => act('update_profile', { ...f, photo: photo ?? null });
  return <Page><View><T v="h1">{me.name}</T><T c={C.mute}>@{me.handle}{email ? `, ${email}` : ''}</T></View>
    <Field label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} max={40} />
    {me.role === 'host' && <><Field label="What you're known for" value={f.topic} onChange={(topic) => setF({ ...f, topic })} max={30} /><Field label="About you" value={f.bio} onChange={(bio) => setF({ ...f, bio })} max={160} lines={3} />
      <View style={row}><Portrait who={me} w={72} h={90} /><Button label={me.photo ? 'Change picture' : 'Add a picture'} onPress={async () => { try { const p = await choosePicture(me.id, me.photo); if (p && (await save(p))) toast('Picture saved'); } catch (e) { toast(say(e)); } }} /></View></>}
    <Button label="Save changes" look="primary" wide onPress={async () => { if (await save()) toast('Changes saved'); }} />
    <T v="h2" style={{ marginTop: 20 }}>Blocked people</T>{state!.blocked.length ? state!.blocked.map((u) => <View key={u.id} style={[row, { flexWrap: 'nowrap' }]}><Portrait who={u} w={40} h={48} /><T v="strong" style={{ flex: 1 }}>{u.name}</T><Button label="Unblock" small onPress={() => act('unblock_user', { who: u.id })} /></View>) : <T c={C.mute}>Nobody blocked. You can block someone from a call, or when you report them.</T>}
    <T v="h2" style={{ marginTop: 20 }}>Policies</T><View style={row}><Button label="Privacy policy" small onPress={() => router.push('/privacy')} /><Button label="Terms of use" small onPress={() => router.push('/terms')} /><Button label="Child safety" small onPress={() => router.push('/child-safety')} /></View>
    <T v="h2" style={{ marginTop: 20 }}>Sign out or delete</T><Button label="Sign out" wide onPress={async () => { await forget(); await db.auth.signOut(); router.navigate('/'); }} /><Button label="Delete my account" look="danger" wide onPress={() => setDeleting(true)} />
    <Sheet open={deleting} onClose={() => setDeleting(false)} title="Delete your account?"><DeleteForm email={email} onDone={() => { setDeleting(false); router.navigate('/'); toast('Your account has been deleted.'); }} /></Sheet>
  </Page>;
}
