-- 005: lets the app open hosted book files through short-lived signed links (createSignedUrl).
-- A file in the private "books" bucket can be read only if it belongs to a VERIFIED asset of a PUBLISHED book.
-- Anything else (drafts, rejected files, unknown files) stays invisible, even to someone who guesses the path.
-- Note: country and non-commercial rules are enforced in the app; this rule enforces "verified and published".
create policy "read verified hosted books" on storage.objects for select to anon, authenticated using (
  bucket_id = 'books' and exists (
    select 1 from public.book_assets a join public.books b on b.id = a.book_id
    where a.storage_path = storage.objects.name and a.access_type = 'hosted'
      and a.verification_status = 'verified' and b.status = 'active')
);
-- Only admins may add or remove files (uploads normally run with the service role key, which bypasses this).
create policy "admins manage hosted books" on storage.objects for all to authenticated
  using (bucket_id = 'books' and public.is_admin()) with check (bucket_id = 'books' and public.is_admin());
