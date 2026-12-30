-- The rules of the line. Same behaviour as the first Fanchat, now inside the database.

-- ---- settings ----
create function private.cfg(k text) returns interval language sql immutable set search_path = '' as $$
  select case k
    when 'call' then interval '60 seconds'      -- length of a call, from when both sides are connected
    when 'smile' then interval '5 seconds'      -- countdown before the photo
    when 'hold' then interval '1.5 seconds'     -- time on screen after the photo
    when 'ring' then interval '30 seconds'      -- time to answer
    when 'connect' then interval '25 seconds'   -- time for both videos to connect
    when 'gap' then interval '6 seconds'        -- pause between calls
    when 'grace' then interval '15 seconds'     -- silence before a call counts as lost
    when 'gone' then interval '75 seconds'      -- silence before a live host is taken offline
    when 'photo' then interval '6 seconds' end  -- wait for the second copy of a photo
$$;
-- Raise this date when the terms or privacy policy change: everyone is asked to accept again.
create function private.terms() returns text language sql immutable set search_path = '' as $$ select '2026-12-30' $$;

create function private.fail(msg text) returns void language plpgsql set search_path = '' as $$ begin raise exception using errcode = 'P0001', message = msg; end $$;
create function private.clean(t text, max int) returns text language sql immutable set search_path = '' as $$ select left(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), max) $$;
create function private.first_name(n text) returns text language sql immutable set search_path = '' as $$ select split_part(n, ' ', 1) $$;

-- ---- live updates: tells apps "something changed", never what ----
create function private.poke_user(u uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform realtime.send('{}'::jsonb, 'changed', 'user:' || u, true); exception when others then raise warning 'poke failed: %', sqlerrm; end $$;
create function private.poke_line(h uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'line:' || h, true);
  perform private.poke_user(h);
exception when others then raise warning 'poke failed: %', sqlerrm; end $$;

-- ---- checks ----
create function private.me() returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare p public.profiles; begin
  select * into p from public.profiles where id = auth.uid();
  if p.id is null then perform private.fail('Sign in again to continue.'); end if;
  if p.suspended_at is not null then perform private.fail('This account is suspended.'); end if;
  if p.terms <> private.terms() then perform private.fail('Accept the updated terms and privacy policy to continue.'); end if;
  return p;
end $$;
create function private.my_line() returns public.lines language plpgsql security definer set search_path = '' as $$
declare l public.lines; begin
  perform private.me();
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 7));
  select * into l from public.lines where host_id = auth.uid();
  if l.host_id is null then perform private.fail('Only hosts can do that.'); end if;
  return l;
end $$;
create function private.staff() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not (private.me()).is_staff then perform private.fail('Only safety staff can do that.'); end if; end $$;
create function private.apart(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) $$;
create function private.busy(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.calls where phase <> 'ended' and host_id = u) or exists (select 1 from public.calls where phase <> 'ended' and fan_id = u) $$;
create function private.my_call() returns public.calls language sql stable security definer set search_path = '' as $$
  select * from public.calls where phase <> 'ended' and auth.uid() in (host_id, fan_id) limit 1 $$;

-- ---- alerts ----
create function private.notify(u uuid, k text, t text, b text, l text, who uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notices (user_id, type, title, body, link, about) values (u, k, t, b, l, who);
  delete from public.notices where id in (select id from public.notices where user_id = u order by at desc offset 30);
  perform private.poke_user(u);
end $$;
-- Sends each new alert to the person's phones through Expo's push service.
create function private.push() returns trigger language plpgsql security definer set search_path = '' as $$
declare msgs jsonb; urgent boolean := new.type in ('turn', 'next', 'near', 'report'); begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', new.title, 'body', new.body, 'sound', 'default',
    'priority', case when urgent then 'high' else 'default' end, 'ttl', case when urgent then 60 else 3600 end,
    'channelId', case when urgent then 'turn' else 'default' end, 'data', jsonb_build_object('link', new.link, 'type', new.type)))
    into msgs from public.push_tokens where user_id = new.user_id;
  if msgs is not null then perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs, headers := '{"content-type":"application/json"}'::jsonb); end if;
  return null;
exception when others then raise warning 'push failed: %', sqlerrm; return null; end $$;
create trigger push after insert on public.notices for each row execute function private.push();

create function private.alert_near(h uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e record; host text; lvl int; begin
  select p.name into host from public.lines l join public.profiles p on p.id = l.host_id where l.host_id = h and l.live;
  if host is null then return; end if;
  for e in select id, fan_id, alerted, row_number() over (order by position) - 1 as ahead from public.entries where host_id = h order by position limit 3 loop
    lvl := case when e.ahead = 0 then 2 else 1 end;
    continue when e.alerted >= lvl;
    update public.entries set alerted = lvl where id = e.id;
    if e.ahead = 0 then perform private.notify(e.fan_id, 'next', 'You''re next with ' || host, 'Get your camera ready. Your call can start any moment.', 'ticket/' || h, h);
    else perform private.notify(e.fan_id, 'near', 'Almost your turn with ' || host, case when e.ahead = 1 then '1 person is' else e.ahead || ' people are' end || ' ahead of you. Stay close.', 'ticket/' || h, h); end if;
  end loop;
end $$;

-- ---- turns. Callers hold the host's lock. ----
create function private.move_on(h uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.alert_near(h);
  update public.lines set next_at = case when live and auto and exists (select 1 from public.entries where host_id = h) then now() + private.cfg('gap') end where host_id = h;
  perform private.poke_line(h);
end $$;
create function private.put_at(h uuid, idx int) returns double precision language sql stable security definer set search_path = '' as $$
  -- a position that lands someone after the first idx people
  with l as (select position, row_number() over (order by position) as n from public.entries where host_id = h)
  select case when b.p is null and a.p is null then 0 when b.p is null then a.p - 1 when a.p is null then b.p + 1 else (a.p + b.p) / 2 end
  from (select max(position) as p from l where n <= idx) b, (select min(position) as p from l where n > idx) a $$;

create function private.call_next(h uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e record; c uuid; begin
  update public.lines set next_at = null where host_id = h;
  if private.busy(h) then return; end if;
  for e in select * from public.entries where host_id = h order by position limit 50 loop
    continue when private.busy(e.fan_id);       -- on someone else's call: keeps their place
    insert into public.calls (host_id, fan_id, question, misses, until) values (h, e.fan_id, e.question, e.misses, now() + private.cfg('ring')) on conflict do nothing returning id into c;
    continue when c is null;
    delete from public.entries where id = e.id;
    perform private.notify(e.fan_id, 'turn', (select name from public.profiles where id = h) || ' is ready for you', 'Tap to join your call. Your spot is held for 30 seconds.', 'ticket/' || h, h);
    perform private.alert_near(h);
    perform private.poke_line(h);
    return;
  end loop;
end $$;

create function private.free(c public.calls) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.calls set phase = 'ended', ended_at = now(), photo_ok = (c.phase = 'live' and c.until <= now() + interval '500 milliseconds') where id = c.id;
  -- lines that skipped this fan while they were busy can move again
  update public.lines l set next_at = now() + private.cfg('gap') where l.live and l.auto and l.next_at is null and l.host_id <> c.host_id
    and exists (select 1 from public.entries e where e.host_id = l.host_id and e.fan_id = c.fan_id) and not private.busy(l.host_id);
  perform private.poke_user(c.fan_id);
end $$;
create function private.miss(c public.calls, why text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles; pos double precision; place int; begin
  perform private.free(c);
  select * into p from public.profiles where id = c.host_id;
  if c.misses >= 1 then
    perform private.notify(c.fan_id, 'info', 'You left ' || p.name || '''s line', case when why = 'connect' then 'Your video didn''t connect twice. Check your connection, then join again.' else 'You missed your turn twice. You can join again any time.' end, 'host/' || p.handle, p.id);
  else
    pos := private.put_at(c.host_id, 3);
    insert into public.entries (host_id, fan_id, question, position, misses) values (c.host_id, c.fan_id, c.question, pos, 1) on conflict do nothing;
    select count(*) + 1 into place from public.entries where host_id = c.host_id and position < pos;
    perform private.notify(c.fan_id, 'info', case when why = 'connect' then 'Your video didn''t connect' else 'You missed your turn with ' || p.name end, 'You''re still in line, at number ' || place || '. You get one more try.', 'ticket/' || p.id, p.id);
  end if;
  perform private.move_on(c.host_id);
end $$;
create function private.finish(c public.calls) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.free(c);
  update public.lines set served = served + 1, session_served = session_served + 1 where host_id = c.host_id;
  perform private.move_on(c.host_id);
end $$;
create function private.end_call(c public.calls) returns void language plpgsql security definer set search_path = '' as $$
begin
  if c.id is null then return; end if;
  if c.phase = 'live' then perform private.finish(c); else perform private.free(c); perform private.move_on(c.host_id); end if;
end $$;
create function private.stop(h uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; begin
  select * into c from public.calls where host_id = h and phase in ('ringing', 'connecting');
  if c.id is not null then                      -- not talking yet: the fan goes back to the front
    perform private.free(c);
    insert into public.entries (host_id, fan_id, question, position, misses) values (h, c.fan_id, c.question, private.put_at(h, 0), c.misses) on conflict do nothing;
  end if;
  update public.lines set live = false, next_at = null where host_id = h;
  perform private.poke_line(h);
end $$;

/* Moves one host's line forward if a deadline has passed. Safe to call any time, by anyone, any number of times.
   Apps call it when their countdown ends; the scheduled job below catches everything else. */
create function private.advance(h uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; l public.lines; begin
  perform pg_advisory_xact_lock(hashtextextended(h::text, 7));
  select * into c from public.calls where host_id = h and phase <> 'ended';
  if c.id is not null then
    if c.phase = 'ringing' and c.until <= now() then perform private.miss(c, 'ring');
    elsif c.phase = 'connecting' and c.host_ready and c.fan_ready then
      update public.calls set phase = 'live', until = now() + private.cfg('call') where id = c.id;
      perform private.poke_user(c.host_id); perform private.poke_user(c.fan_id);
    elsif c.phase = 'connecting' and c.until <= now() then perform private.miss(c, 'connect');
    elsif c.phase = 'live' and c.until + private.cfg('hold') <= now() then perform private.finish(c);
    elsif c.phase = 'live' and c.until > now() and least(c.host_beat, c.fan_beat) < now() - private.cfg('grace') then perform private.finish(c);
    end if;
    return;
  end if;
  select * into l from public.lines where host_id = h;
  if l.live and l.seen_at < now() - private.cfg('gone') then perform private.stop(h);
  elsif l.live and l.auto and l.next_at <= now() then perform private.call_next(h); end if;
end $$;

create function private.advance_all() returns void language plpgsql security definer set search_path = '' as $$
declare h uuid; m record; begin
  for h in select host_id from public.lines where live union select host_id from public.calls where phase <> 'ended' loop
    begin perform private.advance(h); exception when others then raise warning 'line % failed: %', h, sqlerrm; end;
  end loop;
  for m in select id from public.moments where not ready and at < now() - private.cfg('photo') loop perform private.photo_ready(m.id); end loop;
end $$;
create function private.photo_ready(m uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.moments; begin
  update public.moments set ready = true where id = m and not ready returning * into x;
  if x.id is null then return; end if;
  perform private.notify(x.fan_id, 'photo', 'Your photo with ' || (select name from public.profiles where id = x.host_id) || ' is ready', 'Open it to download or share.', 'photos', x.host_id);
  perform private.poke_user(x.host_id);
end $$;
create function private.tidy() returns void language sql security definer set search_path = '' as $$
  delete from public.reports where closed_at < now() - interval '1 year';
  delete from public.calls where phase = 'ended' and ended_at < now() - interval '1 day' $$;

-- ================= what the app can call =================
create function public.handle_free(h text) returns boolean language sql stable security definer set search_path = '' as $$ select not exists (select 1 from public.profiles where handle = lower(btrim(h))) $$;

create function public.create_profile(name text, handle text, role text, topic text, bio text, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare h text := lower(btrim(ltrim(btrim(coalesce(create_profile.handle, '')), '@'))); n text := private.clean(create_profile.name, 40); begin
  if auth.uid() is null then perform private.fail('Sign in again to continue.'); end if;
  if accept is not true then perform private.fail('Accept the terms and privacy policy to create an account.'); end if;
  if n = '' then perform private.fail('Enter your name.'); end if;
  if h !~ '^[a-z0-9_.]{3,24}$' then perform private.fail('Usernames are 3 to 24 letters, numbers, dots or underscores.'); end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid()) then return; end if;
  begin
    insert into public.profiles (id, name, handle, role, topic, bio, color, terms) values (auth.uid(), n, h, case when create_profile.role = 'host' then 'host' else 'fan' end, private.clean(create_profile.topic, 30), private.clean(create_profile.bio, 160), abs(hashtext(h)::bigint) % 5, private.terms());
  exception when unique_violation then perform private.fail('That username is taken.'); end;
  if create_profile.role = 'host' then insert into public.lines (host_id) values (auth.uid()); end if;
end $$;
create function public.accept_terms() returns void language sql security definer set search_path = '' as $$ update public.profiles set terms = private.terms(), terms_at = now() where id = auth.uid() $$;
create function public.update_profile(name text, topic text, bio text, photo text default null) returns void language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.me(); n text := private.clean(update_profile.name, 40); begin
  if n = '' then perform private.fail('Enter your name.'); end if;
  if update_profile.photo is not null and update_profile.photo !~ ('^' || p.id || '/[A-Za-z0-9_-]+\.jpg$') then perform private.fail('That picture couldn''t be saved.'); end if;
  update public.profiles x set name = n, topic = private.clean(update_profile.topic, 30), bio = private.clean(update_profile.bio, 160), photo = coalesce(update_profile.photo, x.photo) where x.id = p.id;
end $$;

create function public.join_line(host uuid, question text) returns void language plpgsql security definer set search_path = '' as $$
declare u public.profiles := private.me(); l public.lines; begin
  if host = u.id then perform private.fail('You can''t join your own line.'); end if;
  if exists (select 1 from public.blocks where blocker = u.id and blocked = host) then perform private.fail('You blocked this host. Unblock them in your account to join.'); end if;
  perform pg_advisory_xact_lock(hashtextextended(host::text, 7));
  select x.* into l from public.lines x join public.profiles p on p.id = x.host_id where x.host_id = host and p.suspended_at is null;
  if l.host_id is null then perform private.fail('That host is no longer on Fanchat.'); end if;
  if private.apart(u.id, host) then perform private.fail('You can''t join this line.'); end if;
  if not l.accepting then perform private.fail('This line is closed to new people right now.'); end if;
  if exists (select 1 from public.entries where host_id = host and fan_id = u.id) or exists (select 1 from public.calls where host_id = host and fan_id = u.id and phase <> 'ended') then perform private.fail('You''re already in this line.'); end if;
  insert into public.entries (host_id, fan_id, question, position) values (host, u.id, private.clean(join_line.question, 140), private.put_at(host, 2147483647));
  perform private.alert_near(host);
  if l.live and l.auto and l.next_at is null and not private.busy(host) then update public.lines set next_at = now() + private.cfg('gap') where host_id = host; end if;
  perform private.poke_line(host); perform private.poke_user(u.id);
end $$;
create function public.edit_question(host uuid, question text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.me();
  update public.entries e set question = private.clean(edit_question.question, 140) where e.host_id = host and e.fan_id = auth.uid();
  perform private.poke_user(host); perform private.poke_user(auth.uid());
end $$;
create function public.leave_line(host uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.me(); perform pg_advisory_xact_lock(hashtextextended(host::text, 7));
  delete from public.entries where host_id = host and fan_id = auth.uid();
  if found then perform private.alert_near(host); perform private.poke_line(host); perform private.poke_user(auth.uid()); end if;
end $$;

create function public.go_live() returns void language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); e record; host text; begin
  if l.live then return; end if;
  update public.lines set live = true, session_served = 0, seen_at = now() where host_id = l.host_id;
  update public.entries set alerted = 0 where host_id = l.host_id;
  select name into host from public.profiles where id = l.host_id;
  for e in select fan_id, row_number() over (order by position) as n from public.entries where host_id = l.host_id order by position offset 3 limit 2000 loop
    perform private.notify(e.fan_id, 'live', host || ' is live', 'You''re number ' || e.n || ' in line. We''ll alert you when you''re close.', 'ticket/' || l.host_id, l.host_id);
  end loop;
  perform private.move_on(l.host_id);
end $$;
create function public.stop_live() returns void language plpgsql security definer set search_path = '' as $$ begin perform private.stop((private.my_line()).host_id); end $$;
create function public.call_next() returns void language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); begin
  if not l.live then perform private.fail('Go live before you call someone.'); end if;
  if private.busy(l.host_id) then perform private.fail('You are already on a call.'); end if;
  perform private.call_next(l.host_id);
end $$;
create function public.set_line(auto boolean default null, accepting boolean default null) returns void language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); begin
  update public.lines x set auto = coalesce(set_line.auto, x.auto), accepting = coalesce(set_line.accepting, x.accepting),
    next_at = case when set_line.auto is false then null else x.next_at end where host_id = l.host_id;
  if set_line.auto and l.live and not private.busy(l.host_id) then perform private.move_on(l.host_id); else perform private.poke_line(l.host_id); end if;
end $$;
create function public.remove_fan(entry uuid, block boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare l public.lines := private.my_line(); f uuid; begin
  delete from public.entries where id = entry and host_id = l.host_id returning fan_id into f;
  if f is null then return; end if;
  perform private.notify(f, 'info', 'You''re no longer in ' || (select name from public.profiles where id = l.host_id) || '''s line', 'The host removed you from the line.', '', l.host_id);
  if remove_fan.block then insert into public.blocks (blocker, blocked) values (l.host_id, f) on conflict do nothing; end if;
  perform private.alert_near(l.host_id); perform private.poke_line(l.host_id);
end $$;

create function public.accept_call() returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; begin
  perform private.me();
  update public.calls set phase = 'connecting', until = now() + private.cfg('connect'), host_beat = now(), fan_beat = now()
    where fan_id = auth.uid() and phase = 'ringing' and until > now() - interval '2 seconds' returning * into c;
  if c.id is null then perform private.fail('That turn has ended.'); end if;
  perform private.poke_user(c.host_id); perform private.poke_user(c.fan_id);
end $$;
/* Called every few seconds during a call: keeps it alive, says when the other person's video is showing, and moves time on. */
create function public.beat(call uuid, connected boolean) returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; begin
  update public.calls set host_beat = case when host_id = auth.uid() then now() else host_beat end, fan_beat = case when fan_id = auth.uid() then now() else fan_beat end,
    host_ready = host_ready or (connected and host_id = auth.uid()), fan_ready = fan_ready or (connected and fan_id = auth.uid())
    where id = call and phase in ('connecting', 'live') and auth.uid() in (host_id, fan_id) returning * into c;
  if c.id is not null then perform private.advance(c.host_id); end if;
end $$;
create function public.tick(host uuid) returns void language plpgsql security definer set search_path = '' as $$
begin if auth.uid() is not null and exists (select 1 from public.lines where host_id = host) then perform private.advance(host); end if; end $$;
create function public.wrap_up() returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; begin
  perform private.my_line();
  update public.calls set until = now() + private.cfg('smile') + interval '500 milliseconds' where host_id = auth.uid() and phase = 'live' and until > now() + private.cfg('smile') + interval '1 second' returning * into c;
  if c.id is not null then perform private.poke_user(c.host_id); perform private.poke_user(c.fan_id); end if;
end $$;
create function public.hang_up() returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls := private.my_call(); begin
  if c.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(c.host_id::text, 7));
  perform private.end_call(private.my_call());
end $$;
/* Who may enter the video room. Used by the call-token function. */
create function public.call_access(call uuid) returns text language sql stable security definer set search_path = '' as $$
  select case auth.uid() when host_id then 'host' when fan_id then 'fan' end from public.calls where id = call and phase in ('connecting', 'live') and auth.uid() in (host_id, fan_id) $$;

create function private.photo_side(call uuid) returns text language sql stable security definer set search_path = '' as $$
  select case auth.uid() when host_id then 'host' when fan_id then 'fan' end from public.calls
  where id = call and auth.uid() in (host_id, fan_id) and ((phase = 'live' and until <= now() + interval '1 second') or (photo_ok and ended_at > now() - interval '2 minutes')) $$;
create function public.add_photo(call uuid, own boolean, peer boolean) returns void language plpgsql security definer set search_path = '' as $$
declare side text := private.photo_side(call); m public.moments; begin
  if side is null then perform private.fail('This call has no photo to save.'); end if;
  insert into public.moments (id, host_id, fan_id, question) select id, host_id, fan_id, question from public.calls where id = call on conflict do nothing;
  update public.moments set
    host_frame = case when side = 'host' and own then 'own' when side = 'fan' and peer then coalesce(host_frame, 'peer') else host_frame end,
    fan_frame = case when side = 'fan' and own then 'own' when side = 'host' and peer then coalesce(fan_frame, 'peer') else fan_frame end,
    host_sent = host_sent or side = 'host', fan_sent = fan_sent or side = 'fan' where id = call returning * into m;
  if m.host_sent and m.fan_sent then perform private.photo_ready(call); end if;
end $$;

-- ---- safety ----
create function private.block(me uuid, other uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; h uuid; begin
  if me = other or not exists (select 1 from public.profiles where id = other) then return; end if;
  insert into public.blocks (blocker, blocked) values (me, other) on conflict do nothing;
  for h in select unnest(array[least(me, other), greatest(me, other)]) loop perform pg_advisory_xact_lock(hashtextextended(h::text, 7)); end loop;
  select * into c from public.calls where phase <> 'ended' and ((host_id = me and fan_id = other) or (host_id = other and fan_id = me));
  perform private.end_call(c);
  for h in delete from public.entries where (host_id = me and fan_id = other) or (host_id = other and fan_id = me) returning host_id loop perform private.alert_near(h); perform private.poke_line(h); end loop;
  perform private.poke_user(me); perform private.poke_user(other);
end $$;
create function public.block_user(who uuid) returns void language plpgsql security definer set search_path = '' as $$ begin perform private.block((private.me()).id, who); end $$;
create function public.unblock_user(who uuid) returns void language plpgsql security definer set search_path = '' as $$ begin perform private.me(); delete from public.blocks where blocker = auth.uid() and blocked = who; perform private.poke_user(auth.uid()); end $$;
create function public.report_user(who uuid, reason text, details text, block boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u public.profiles := private.me(); t public.profiles; c public.calls := private.my_call(); together boolean; q text; s uuid; begin
  select * into t from public.profiles where id = who;
  if t.id is null or who = u.id then perform private.fail('You can''t report this account.'); end if;
  if report_user.reason is null or report_user.reason not in ('child', 'sexual', 'abuse', 'impersonation', 'spam', 'other') then perform private.fail('Choose what happened.'); end if;
  if (select count(*) from public.reports r where r.by = u.id and r.at > now() - interval '1 day') >= 20 then perform private.fail('You''ve sent a lot of reports today. Email us if it''s urgent.'); end if;
  together := c.id is not null and who in (c.host_id, c.fan_id);
  q := case when together then c.question else (select e.question from public.entries e where e.host_id = u.id and e.fan_id = who) end;
  insert into public.reports (by, about, name, handle, reason, details, question, during_call) values (u.id, who, t.name, t.handle, report_user.reason, private.clean(report_user.details, 500), coalesce(q, ''), together);
  if report_user.block then perform private.block(u.id, who); end if;
  for s in select id from public.profiles where is_staff loop
    perform private.notify(s, 'report', case when report_user.reason = 'child' then 'Urgent: child safety report' else 'New report' end, 'About ' || t.name || '. Open Safety to review it.', 'safety', who);
  end loop;
end $$;
create function private.withdraw(u uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; e record; begin
  perform pg_advisory_xact_lock(hashtextextended(u::text, 7));
  for c in select * from public.calls where phase <> 'ended' and u in (host_id, fan_id) loop perform private.end_call(c); end loop;
  if exists (select 1 from public.lines where host_id = u) then
    perform private.stop(u);
    for e in delete from public.entries where host_id = u returning fan_id loop perform private.notify(e.fan_id, 'info', 'A line you were in has closed', 'The host is no longer on Fanchat.', '', null); end loop;
  end if;
  for e in delete from public.entries where fan_id = u returning host_id loop perform private.alert_near(e.host_id); perform private.poke_line(e.host_id); end loop;
end $$;
create function public.close_report(report uuid, suspend boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports; begin
  perform private.staff();
  select * into r from public.reports where id = report;
  if r.id is null then return; end if;
  if suspend and exists (select 1 from public.profiles where id = r.about) then
    if (select is_staff from public.profiles where id = r.about) then perform private.fail('You can''t suspend safety staff.'); end if;
    perform private.withdraw(r.about);
    update public.profiles set suspended_at = now() where id = r.about;
    update public.reports set closed_at = now(), outcome = 'suspended' where about = r.about and closed_at is null;
    perform private.poke_user(r.about);
  else update public.reports set closed_at = now(), outcome = 'no action' where id = report; end if;
  perform private.poke_user(auth.uid());
end $$;
create function public.restore_user(who uuid) returns void language plpgsql security definer set search_path = '' as $$ begin perform private.staff(); update public.profiles set suspended_at = null where id = who; perform private.poke_user(who); perform private.poke_user(auth.uid()); end $$;

/* Step 1 of deleting an account, called by the delete-account function: leaves every line and call, and says which files to erase. */
create function public.prepare_deletion(who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.withdraw(who);
  return jsonb_build_object('moments', (select coalesce(jsonb_agg(id), '[]') from public.calls where who in (host_id, fan_id)) || (select coalesce(jsonb_agg(id), '[]') from public.moments where who in (host_id, fan_id)));
end $$;

create function public.read_notices() returns void language sql security definer set search_path = '' as $$ update public.notices set read = true where user_id = auth.uid() and not read $$;
create function public.save_push_token(token text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or save_push_token.token !~ '^Expo(nent)?PushToken\[[^\]]{1,200}\]$' then return; end if;
  insert into public.push_tokens as p (token, user_id) values (save_push_token.token, auth.uid()) on conflict on constraint push_tokens_pkey do update set user_id = excluded.user_id, at = now();
end $$;
create function public.drop_push_token(token text) returns void language sql security definer set search_path = '' as $$ delete from public.push_tokens p where p.token = drop_push_token.token and p.user_id = auth.uid() $$;

-- ---- what the app shows ----
create function private.face(p public.profiles) returns jsonb language sql immutable set search_path = '' as $$ select jsonb_build_object('id', p.id, 'name', p.name, 'handle', p.handle, 'color', p.color, 'photo', p.photo) $$;
create function private.face(u uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select private.face(p) from public.profiles p where p.id = u $$;
create function private.host_card(h uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select private.face(p) || jsonb_build_object('topic', p.topic, 'bio', p.bio, 'live', l.live, 'accepting', l.accepting, 'served', l.served, 'waiting', (select count(*) from public.entries where host_id = h))
  from public.lines l join public.profiles p on p.id = l.host_id where l.host_id = h and p.suspended_at is null $$;
create function private.ms(t timestamptz) returns bigint language sql stable set search_path = '' as $$ select (extract(epoch from t - now()) * 1000)::bigint $$;

create function public.hosts(q text default '') returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.host_card(h.id) order by h.live desc, h.served desc, h.name), '[]') from (
    select p.id, l.live, l.served, p.name from public.lines l join public.profiles p on p.id = l.host_id
    where p.suspended_at is null and (auth.uid() is null or not private.apart(auth.uid(), p.id))
      and (btrim(q) = '' or position(lower(btrim(q)) in lower(p.name || ' ' || p.handle || ' ' || p.topic)) > 0)
    order by l.live desc, l.served desc, p.name limit 60) h $$;
create function public.host_page(h text) returns jsonb language sql stable security definer set search_path = '' as $$ select private.host_card(id) from public.profiles where handle = lower(btrim(h)) $$;

create function public.my_state() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.profiles; l public.lines; c public.calls; out jsonb; begin
  select * into p from public.profiles where id = u;
  if p.id is null then return jsonb_build_object('me', null); end if;
  out := jsonb_build_object('me', private.face(p) || jsonb_build_object('role', p.role, 'topic', p.topic, 'bio', p.bio, 'accepted', p.terms = private.terms(), 'suspended', p.suspended_at is not null));
  if p.suspended_at is not null then return out; end if;
  update public.lines set seen_at = now() where host_id = u and live and seen_at < now() - interval '10 seconds';
  select * into l from public.lines where host_id = u;
  select * into c from public.calls where phase <> 'ended' and u in (host_id, fan_id);
  return out || jsonb_build_object(
    'blocked', (select coalesce(jsonb_agg(private.face(b.blocked) order by b.at desc), '[]') from public.blocks b where b.blocker = u),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'host', private.host_card(e.host_id), 'question', e.question, 'ahead', a.n, 'total', (select count(*) from public.entries where host_id = e.host_id), 'waitMs', (a.n + case when x.id is null then 0 else 1 end) * 70000) order by e.joined_at), '[]')
      from public.entries e cross join lateral (select count(*) as n from public.entries z where z.host_id = e.host_id and z.position < e.position) a left join public.calls x on x.host_id = e.host_id and x.phase <> 'ended' where e.fan_id = u),
    'call', case when c.id is not null then jsonb_build_object('id', c.id, 'role', case when c.host_id = u then 'host' else 'fan' end, 'phase', c.phase, 'leftMs', private.ms(c.until), 'hostId', c.host_id, 'question', c.question, 'peer', private.face(case when c.host_id = u then c.fan_id else c.host_id end)) end,
    'studio', case when l.host_id is not null then jsonb_build_object('live', l.live, 'auto', l.auto, 'accepting', l.accepting, 'served', l.served, 'sessionServed', l.session_served, 'nextInMs', private.ms(l.next_at),
      'waiting', (select count(*) from public.entries where host_id = u),
      'line', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'fan', private.face(e.fan_id), 'question', e.question, 'busy', private.busy(e.fan_id), 'missed', e.misses) order by e.position), '[]') from (select * from public.entries where host_id = u order by position limit 50) e)) end,
    'moments', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.at, 'host', private.face(m.host_id), 'fan', private.face(m.fan_id), 'hostFrame', m.host_frame, 'fanFrame', m.fan_frame) order by m.at desc), '[]') from (select * from public.moments where ready and u in (host_id, fan_id) order by at desc limit 60) m),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'title', n.title, 'body', n.body, 'link', n.link, 'at', n.at, 'read', n.read) order by n.at desc), '[]') from (select * from public.notices where user_id = u order by at desc limit 15) n),
    'safety', case when p.is_staff then jsonb_build_object(
      'open', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'handle', r.handle, 'reason', r.reason, 'details', r.details, 'question', r.question, 'duringCall', r.during_call, 'at', r.at, 'gone', not exists (select 1 from public.profiles where id = r.about), 'before', (select count(*) - 1 from public.reports z where z.about = r.about)) order by (r.reason = 'child') desc, r.at), '[]') from (select * from public.reports where closed_at is null order by (reason = 'child') desc, at limit 50) r),
      'suspended', (select coalesce(jsonb_agg(private.face(s)), '[]') from public.profiles s where s.suspended_at is not null)) end);
end $$;

-- ---- who may call what ----
revoke execute on all functions in schema private from public, anon, authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname = 'prepare_deletion' then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname in ('hosts', 'host_page', 'handle_free') then execute format('grant execute on function %s to anon, authenticated', f.sig);
    else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
