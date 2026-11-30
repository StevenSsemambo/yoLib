-- Run this AFTER setup.sql to confirm everything is in place. Every row should say OK.
select 'tables (expect 13)' as check, count(*)::text as found, case when count(*) = 13 then 'OK' else 'PROBLEM' end as status
  from information_schema.tables where table_schema = 'public'
union all select 'licence rules (expect 8)', count(*)::text, case when count(*) = 8 then 'OK' else 'PROBLEM' end from licenses
union all select 'sources (expect 8, none allowlisted yet)', count(*)::text, case when count(*) = 8 and not bool_or(allowlisted) then 'OK' else 'PROBLEM' end from sources
union all select 'categories (expect 15)', count(*)::text, case when count(*) = 15 then 'OK' else 'PROBLEM' end from categories
union all select 'search function present', count(*)::text, case when count(*) = 1 then 'OK' else 'PROBLEM' end from pg_proc where proname = 'search_books'
union all select 'row security on every table', count(*)::text, case when count(*) = 0 then 'OK' else 'PROBLEM' end
  from pg_tables where schemaname = 'public' and not rowsecurity
union all select 'file-access rules on storage (expect 2)', count(*)::text, case when count(*) = 2 then 'OK' else 'PROBLEM' end from pg_policies where schemaname = 'storage' and tablename = 'objects'
union all select 'private storage bucket "books"', count(*)::text, case when count(*) = 1 then 'OK' else 'PROBLEM' end from storage.buckets where id = 'books' and not public;
