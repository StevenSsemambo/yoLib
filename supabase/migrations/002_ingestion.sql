-- 002: importer support, wings, and read counts (for the "Most popular" sort)
alter table book_assets add column source_record_id text;      -- id of the record in the source feed (idempotent imports)
create unique index book_assets_source_record_idx on book_assets (source_id, source_record_id, format) where source_record_id is not null;

alter table books add column read_count int not null default 0;
create or replace function record_read(p_book uuid) returns void
language sql security definer set search_path = public as $$
  update books set read_count = read_count + 1 where id = p_book and status = 'active'
$$;
grant execute on function record_read(uuid) to anon, authenticated;

-- The six wings of the Reading Room are top-level categories; subjects (shelves) are their children.
insert into categories (slug, name) values ('social-sciences', 'Social Sciences') on conflict do nothing;
