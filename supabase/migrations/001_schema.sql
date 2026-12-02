-- OpenShelf schema v1: licence-gated catalogue. Run in the Supabase SQL editor or `supabase db push`.
create extension if not exists pgcrypto;

-- ---------- Licences: the single source of truth for what the app may do ----------
create table licenses (
  code text primary key,
  name text not null,
  url text,
  allow_read boolean not null default false,
  allow_download boolean not null default false,
  allow_redistribute boolean not null default false,
  allow_translate boolean not null default false,
  allow_ai boolean not null default false,
  noncommercial boolean not null default false,
  sharealike boolean not null default false,
  attribution_required boolean not null default true,
  region_dependent boolean not null default false,
  note text
);

create table sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('oai-pmh','opds','api','dump','manual','contributor')),
  base_url text,
  terms_url text,
  terms_checked_at date,
  allowlisted boolean not null default false
);

-- ---------- Catalogue ----------
create table authors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
create table categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references categories(id) on delete set null,
  slug text not null unique,
  name text not null
);
create table books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  isbn text,
  language text not null default 'en',
  publication_year int,
  publisher text,
  cover_url text,
  reading_level text check (reading_level in ('beginner','intermediate','advanced')),
  status text not null default 'pending' check (status in ('pending','active','archived')),
  created_at timestamptz not null default now()
);
create index books_search_idx on books using gin (to_tsvector('simple', title || ' ' || coalesce(description,'')));
create table book_authors (
  book_id uuid references books(id) on delete cascade,
  author_id uuid references authors(id) on delete cascade,
  primary key (book_id, author_id)
);
create table book_categories (
  book_id uuid references books(id) on delete cascade,
  category_id uuid references categories(id) on delete cascade,
  primary key (book_id, category_id)
);

-- ---------- Assets: where and how each book can be accessed ----------
create table book_assets (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books(id) on delete cascade,
  source_id uuid not null references sources(id),
  license_code text not null references licenses(code),
  format text not null check (format in ('pdf','epub','html')),
  access_type text not null check (access_type in ('hosted','external')),
  storage_path text,
  external_url text,
  license_url text,
  license_evidence text,            -- raw licence field copied from the source feed
  attribution text,                 -- credit line shown to users
  countries_allowed text[],         -- required for region-dependent licences (e.g. public domain)
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (access_type <> 'hosted' or storage_path is not null),
  check (access_type <> 'external' or external_url is not null)
);
create index book_assets_book_idx on book_assets(book_id);

-- ---------- Users ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_language text default 'en',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table library_items (
  user_id uuid references profiles(id) on delete cascade,
  book_id uuid references books(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, book_id)
);
create table reading_progress (
  user_id uuid references profiles(id) on delete cascade,
  book_id uuid references books(id) on delete cascade,
  position text,                    -- page number or ePub CFI
  percent numeric(5,2) default 0,
  bookmarks jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

-- ---------- Moderation and import ----------
create table reports (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references books(id) on delete cascade,
  reporter_id uuid references profiles(id) on delete set null,
  reason text not null check (reason in ('copyright','wrong_license','inappropriate','broken','other')),
  details text,
  status text not null default 'open' check (status in ('open','removed','dismissed')),
  created_at timestamptz not null default now()
);
create table ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references sources(id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  imported int not null default 0,
  refused int not null default 0,
  log jsonb not null default '[]'
);

-- ---------- Helpers ----------
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false)
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name) values (new.id, split_part(new.email,'@',1));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- THE LICENCE GATE (database level) ----------
-- 1. Hosted files need a licence that allows redistribution and an allowlisted source.
-- 2. A verified asset needs licence URL and evidence; region-dependent licences need countries_allowed.
create or replace function enforce_license_gate() returns trigger
language plpgsql as $$
declare lic licenses%rowtype; src sources%rowtype;
begin
  select * into lic from licenses where code = new.license_code;
  select * into src from sources where id = new.source_id;

  if new.access_type = 'hosted' then
    if not lic.allow_redistribute then
      raise exception 'Licence % does not allow redistribution; asset must be external (link-out).', lic.code;
    end if;
    if not src.allowlisted then
      raise exception 'Source % is not allowlisted for hosted files.', src.name;
    end if;
  end if;

  if new.verification_status = 'verified' then
    if new.license_url is null or new.license_evidence is null then
      raise exception 'Verified assets need license_url and license_evidence.';
    end if;
    if lic.region_dependent and (new.countries_allowed is null or cardinality(new.countries_allowed) = 0) then
      raise exception 'Licence % is region dependent; set countries_allowed.', lic.code;
    end if;
    new.verified_at := coalesce(new.verified_at, now());
  end if;
  return new;
end $$;
create trigger book_assets_gate before insert or update on book_assets
  for each row execute function enforce_license_gate();

-- A book can only be active if it has at least one verified asset.
-- Expected order: insert book as 'pending', add assets, verify them, then set 'active'.
create or replace function enforce_book_publish() returns trigger
language plpgsql as $$
begin
  if new.status = 'active' and not exists (
    select 1 from book_assets where book_id = new.id and verification_status = 'verified'
  ) then
    raise exception 'Cannot publish: book has no verified asset.';
  end if;
  return new;
end $$;
create trigger books_publish_gate before insert or update on books
  for each row execute function enforce_book_publish();

-- Permission lookup for the apps and the signed-URL Edge Function.
-- p_commercial = true when the deployment shows ads or charges money (blocks NC licences).
create or replace function asset_permissions(p_asset uuid, p_country text default null, p_commercial boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a book_assets%rowtype; l licenses%rowtype; region_ok boolean; blocked boolean;
begin
  select * into a from book_assets where id = p_asset and verification_status = 'verified';
  if not found then
    return jsonb_build_object('read',false,'download',false,'share',false,'translate',false,'ai',false,'reason','not_verified');
  end if;
  select * into l from licenses where code = a.license_code;
  region_ok := a.countries_allowed is null or '*' = any(a.countries_allowed) or (p_country is not null and upper(p_country) = any(a.countries_allowed));
  blocked := (l.noncommercial and p_commercial) or not region_ok;
  return jsonb_build_object(
    'read', l.allow_read and not blocked,
    'download', l.allow_download and not blocked and a.access_type = 'hosted',
    'share', l.allow_redistribute and not blocked and a.access_type = 'hosted',
    'translate', l.allow_translate and not blocked,
    'ai', l.allow_ai and not blocked,
    'external', a.access_type = 'external',
    'reason', case when not region_ok then 'region' when l.noncommercial and p_commercial then 'noncommercial' else null end
  );
end $$;

-- ---------- Row Level Security ----------
alter table licenses enable row level security;
alter table sources enable row level security;
alter table authors enable row level security;
alter table categories enable row level security;
alter table books enable row level security;
alter table book_authors enable row level security;
alter table book_categories enable row level security;
alter table book_assets enable row level security;
alter table profiles enable row level security;
alter table library_items enable row level security;
alter table reading_progress enable row level security;
alter table reports enable row level security;
alter table ingestion_jobs enable row level security;

create policy "licenses readable" on licenses for select using (true);
create policy "licenses admin write" on licenses for all using (is_admin()) with check (is_admin());
create policy "sources admin" on sources for all using (is_admin()) with check (is_admin());
create policy "authors readable" on authors for select using (true);
create policy "authors admin write" on authors for all using (is_admin()) with check (is_admin());
create policy "categories readable" on categories for select using (true);
create policy "categories admin write" on categories for all using (is_admin()) with check (is_admin());

create policy "active books public" on books for select using (status = 'active' or is_admin());
create policy "books admin write" on books for all using (is_admin()) with check (is_admin());
create policy "book_authors public" on book_authors for select using (true);
create policy "book_authors admin" on book_authors for all using (is_admin()) with check (is_admin());
create policy "book_categories public" on book_categories for select using (true);
create policy "book_categories admin" on book_categories for all using (is_admin()) with check (is_admin());

-- Public sees only verified assets of active books. Downloads go through an Edge Function
-- that checks asset_permissions() and issues a short-lived signed URL.
create policy "verified assets public" on book_assets for select using (
  is_admin() or (verification_status = 'verified' and exists (select 1 from books b where b.id = book_id and b.status = 'active'))
);
create policy "assets admin write" on book_assets for all using (is_admin()) with check (is_admin());

create policy "own profile read" on profiles for select using (id = auth.uid() or is_admin());
-- Users can edit their profile but cannot grant themselves admin.
create policy "own profile update" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and is_admin = (select p.is_admin from profiles p where p.id = auth.uid()));
create policy "own library" on library_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own progress" on reading_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "anyone can report" on reports for insert with check (reporter_id is null or reporter_id = auth.uid());
create policy "admin reads reports" on reports for select using (is_admin());
create policy "admin updates reports" on reports for update using (is_admin());
create policy "ingestion admin" on ingestion_jobs for all using (is_admin()) with check (is_admin());

-- Private bucket for hosted files (no public access).
insert into storage.buckets (id, name, public) values ('books','books',false) on conflict do nothing;
