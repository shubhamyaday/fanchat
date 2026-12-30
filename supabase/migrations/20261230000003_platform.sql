-- Supabase pieces: live update channels, file storage and the scheduled job.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Live updates: you can listen to your own channel, and to any host's line (which only says "changed").
create policy "listen to own and line channels" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (realtime.topic() = 'user:' || (select auth.uid()) or realtime.topic() like 'line:%'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('faces', 'faces', true, 1048576, array['image/jpeg']), ('moments', 'moments', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;

-- Storage rules need these two checks, so signed-in people may run them. They only answer about the person asking.
grant usage on schema private to authenticated;
create function private.can_add_frame(path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if path !~ '^[0-9a-f-]{36}/(host|fan)-(own|peer)\.jpg$' then return false; end if;
  -- your own frame is "<your side>-own", your view of the other person is "<their side>-peer"
  return split_part(path, '/', 2) in (select private.photo_side(split_part(path, '/', 1)::uuid) || '-own.jpg' union select case private.photo_side(split_part(path, '/', 1)::uuid) when 'host' then 'fan' when 'fan' then 'host' end || '-peer.jpg');
end $$;
create function private.can_see_frame(path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin return path ~ '^[0-9a-f-]{36}/' and exists (select 1 from public.moments where id = split_part(path, '/', 1)::uuid and auth.uid() in (host_id, fan_id)); end $$;
revoke execute on function private.can_add_frame(text), private.can_see_frame(text) from public, anon;
grant execute on function private.can_add_frame(text), private.can_see_frame(text) to authenticated;

create policy "add own profile picture" on storage.objects for insert to authenticated with check (bucket_id = 'faces' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "see own profile pictures" on storage.objects for select to authenticated using (bucket_id = 'faces' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "remove own profile picture" on storage.objects for delete to authenticated using (bucket_id = 'faces' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add photos from own call" on storage.objects for insert to authenticated with check (bucket_id = 'moments' and private.can_add_frame(name));
create policy "see photos of own calls" on storage.objects for select to authenticated using (bucket_id = 'moments' and private.can_see_frame(name));

select cron.schedule('fanchat-advance', '5 seconds', 'select private.advance_all()');
select cron.schedule('fanchat-tidy', '17 3 * * *', $$select private.tidy(); delete from cron.job_run_details where end_time < now() - interval '1 day'$$);
