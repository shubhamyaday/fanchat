// Gives the two people in a call a short-lived key to its video room. The Agora certificate never leaves this function.
import { createClient } from 'npm:@supabase/supabase-js@2';
import agora from 'npm:agora-token@2.0.7';

// New Supabase keys, with the older ones as a fallback.
const key = (many: string, old: string) => JSON.parse(Deno.env.get(many) ?? '{}').default ?? Deno.env.get(old)!;
const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const appId = Deno.env.get('AGORA_APP_ID'), certificate = Deno.env.get('AGORA_APP_CERTIFICATE');
  if (!appId || !certificate) return reply({ error: 'Video calls are not set up yet.' }, 503);
  const { call } = await req.json().catch(() => ({}));
  if (!call) return reply({ appId }); // enough for the camera check before a call
  const db = createClient(Deno.env.get('SUPABASE_URL')!, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: side, error } = await db.rpc('call_access', { call });
  if (error || !side) return reply({ error: 'This call has ended.' }, 403);
  const uid = side === 'host' ? 1 : 2;
  return reply({ appId, uid, token: agora.RtcTokenBuilder.buildTokenWithUid(appId, certificate, call, uid, agora.RtcRole.PUBLISHER, 300, 300) });
});
