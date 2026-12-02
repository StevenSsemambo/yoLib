-- 004: lets the app filter a wing by shelf and by "readable in YoLib" (hosted). Replaces the 003 version of search_books.
drop function if exists search_books(text, text, text, int, int);
create or replace function search_books(
  p_q text default null, p_wing text default null, p_sort text default 'title',
  p_limit int default 24, p_offset int default 0, p_shelf text default null, p_hosted boolean default false)
returns table (id uuid, title text, authors text, wing text, shelf text, publication_year int,
               read_count int, license_codes text[], open_rank int, hosted boolean, total bigint)
language sql stable security invoker set search_path = public as $$
  with base as (
    select b.id, b.title, b.publication_year, b.read_count, b.description,
      (select string_agg(a.name, '; ' order by a.name) from book_authors ba join authors a on a.id = ba.author_id where ba.book_id = b.id) as authors,
      w.wing, w.shelf, w.shelf_slug,
      (select array_agg(distinct x.license_code) from book_assets x where x.book_id = b.id and x.verification_status = 'verified') as license_codes,
      (select min(case when x.license_code in ('CC0','PD','CC-BY','CC-BY-SA') then 0 when x.license_code = 'LINK' then 2 else 1 end)
         from book_assets x where x.book_id = b.id and x.verification_status = 'verified') as open_rank,
      exists (select 1 from book_assets x where x.book_id = b.id and x.verification_status = 'verified' and x.access_type = 'hosted') as hosted
    from books b
    left join lateral (
      select coalesce(p.slug, c.slug) as wing, case when p.id is not null then c.name end as shelf,
             case when p.id is not null then c.slug end as shelf_slug
      from book_categories bc join categories c on c.id = bc.category_id left join categories p on p.id = c.parent_id
      where bc.book_id = b.id limit 1
    ) w on true
    where b.status = 'active'
  ), hit as (
    select *, count(*) over () as total from base
    where (p_wing is null or wing = p_wing)
      and (p_shelf is null or shelf_slug = p_shelf)
      and (not p_hosted or hosted)
      and (coalesce(p_q, '') = ''
           or to_tsvector('simple', title || ' ' || coalesce(description, '')) @@ plainto_tsquery('simple', p_q)
           or title ilike '%' || p_q || '%'
           or authors ilike '%' || p_q || '%')
  )
  select id, title, authors, wing, shelf, publication_year, read_count, license_codes, open_rank, hosted, total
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
grant execute on function search_books(text, text, text, int, int, text, boolean) to anon, authenticated;
