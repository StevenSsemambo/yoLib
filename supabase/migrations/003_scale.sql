-- 003: built for a large catalogue. Indexes, trust levels, typo-tolerant search, and a ready-made
-- search function the apps call (so sorting and paging happen in the database, not the browser).
create extension if not exists pg_trgm;

alter table sources add column trust text not null default 'curated' check (trust in ('curated','declared'));
-- 'declared' sources (e.g. Internet Archive) carry licences that uploaders typed in; the UI labels them.
alter table book_assets add column uploader_declared boolean not null default false;

create index books_status_idx on books (status);
create index books_year_idx on books (publication_year) where status = 'active';
create index books_reads_idx on books (read_count desc) where status = 'active';
create index books_title_trgm_idx on books using gin (title gin_trgm_ops);
create index authors_name_trgm_idx on authors using gin (name gin_trgm_ops);
create index book_categories_cat_idx on book_categories (category_id);
create index book_authors_author_idx on book_authors (author_id);
create index book_assets_license_idx on book_assets (license_code) where verification_status = 'verified';

insert into sources (name, kind, base_url, allowlisted, trust) values
  ('Project Gutenberg', 'dump', 'https://www.gutenberg.org', false, 'curated'),
  ('Internet Archive', 'api', 'https://archive.org', false, 'declared')
on conflict (name) do nothing;

-- Search + sort + paging. p_sort: title | author | pop | newest | oldest | open. p_wing: wing slug or null.
-- Runs with the caller's permissions, so row-level security still hides unpublished books.
create or replace function search_books(
  p_q text default null, p_wing text default null, p_sort text default 'title',
  p_limit int default 24, p_offset int default 0)
returns table (id uuid, title text, authors text, wing text, shelf text, publication_year int,
               read_count int, license_codes text[], open_rank int, total bigint)
language sql stable security invoker set search_path = public as $$
  with base as (
    select b.id, b.title, b.publication_year, b.read_count, b.description,
      (select string_agg(a.name, '; ' order by a.name) from book_authors ba join authors a on a.id = ba.author_id where ba.book_id = b.id) as authors,
      w.wing, w.shelf,
      (select array_agg(distinct x.license_code) from book_assets x where x.book_id = b.id and x.verification_status = 'verified') as license_codes,
      (select min(case when x.license_code in ('CC0','PD','CC-BY','CC-BY-SA') then 0 when x.license_code = 'LINK' then 2 else 1 end)
         from book_assets x where x.book_id = b.id and x.verification_status = 'verified') as open_rank
    from books b
    left join lateral (
      select coalesce(p.slug, c.slug) as wing, case when p.id is not null then c.name end as shelf
      from book_categories bc join categories c on c.id = bc.category_id left join categories p on p.id = c.parent_id
      where bc.book_id = b.id limit 1
    ) w on true
    where b.status = 'active'
  ), hit as (
    select *, count(*) over () as total from base
    where (p_wing is null or wing = p_wing)
      and (coalesce(p_q, '') = ''
           or to_tsvector('simple', title || ' ' || coalesce(description, '')) @@ plainto_tsquery('simple', p_q)
           or title ilike '%' || p_q || '%'
           or authors ilike '%' || p_q || '%')
  )
  select id, title, authors, wing, shelf, publication_year, read_count, license_codes, open_rank, total
  from hit
  order by
    (case when p_sort = 'pop' then -read_count end),
    (case when p_sort = 'newest' then -coalesce(publication_year, -1) end),
    (case when p_sort = 'oldest' then coalesce(publication_year, 9999) end),
    (case when p_sort = 'open' then open_rank end),
    (case when p_sort = 'author' then authors end),
    regexp_replace(lower(title), '^(the|a|an)\s+', ''),
    id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;
grant execute on function search_books(text, text, text, int, int) to anon, authenticated;

create or replace function catalog_counts() returns table (wing text, books bigint)
language sql stable security invoker set search_path = public as $$
  select coalesce(p.slug, c.slug) as wing, count(distinct bc.book_id) as books
  from book_categories bc
  join books b on b.id = bc.book_id and b.status = 'active'
  join categories c on c.id = bc.category_id
  left join categories p on p.id = c.parent_id
  group by 1
$$;
grant execute on function catalog_counts() to anon, authenticated;
