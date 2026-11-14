-- Clients read the policy version at onboarding; commission_rate stays ungranted.
grant select (privacy_policy_version) on settings to authenticated;
create policy "settings read" on settings for select to authenticated using (true);

-- Avatar uploads into own folder (bucket is public for reads).
create policy "avatars insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
