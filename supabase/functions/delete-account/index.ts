// Erases an account: its files first, then the person, which removes every row tied to them.
import { createClient } from 'npm:@supabase/supabase-js@2';

// New Supabase keys, with the older ones as a fallback.
const key = (many: string, old: string) => JSON.parse(Deno.env.get(many) ?? '{}').default ?? Deno.env.get(old)!;
const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const url = Deno.env.get('SUPABASE_URL')!;
  const { email, password } = await req.json().catch(() => ({}));
  // The password is checked here, so an unlocked phone alone is not enough. This also works from the web page, signed out.
  const { data, error } = await createClient(url, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { auth: { persistSession: false } }).auth.signInWithPassword({ email: String(email ?? ''), password: String(password ?? '') });
  if (error || !data.user) return reply({ error: "That email and password don't match." }, 400);
  const id = data.user.id, admin = createClient(url, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  const { data: plan, error: planError } = await admin.rpc('prepare_deletion', { who: id });
  if (planError) { console.error(planError); return reply({ error: 'Something went wrong. Try again.' }, 500); }
  const empty = async (bucket: string, folder: string) => {
    const { data: files } = await admin.storage.from(bucket).list(folder, { limit: 100 });
    if (files?.length) { const { error } = await admin.storage.from(bucket).remove(files.map((f) => `${folder}/${f.name}`)); if (error) throw error; }
  };
  try {
    await empty('faces', id);
    for (const m of new Set<string>(plan.moments)) await empty('moments', m);
    const { error: gone } = await admin.auth.admin.deleteUser(id);
    if (gone) throw gone;
  } catch (e) { console.error(e); return reply({ error: 'Something went wrong. Try again.' }, 500); }
  return reply({ ok: true });
});
