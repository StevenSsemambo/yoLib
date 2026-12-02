# YoLib (working name was OpenShelf), step 8: real books open inside the app

Step 1 gave us the database and the licence gate. Step 2 adds the importers that fill the catalogue
and the redesigned interface (`prototype/index.html`: six wings, shelves, sort by title, author,
popularity, year or openness).

## Contents
- `supabase/migrations/001_schema.sql`, `002_ingestion.sql`, `seed.sql`: database and licence gate
- `supabase/migrations/004_shelf_filter.sql`: lets the app filter a wing by shelf
- `supabase/migrations/005_hosted_read.sql`: lets the app open verified hosted files through signed links
- `web/`: the PWA (see `web/README.md`)
- `src/lib/licenseGate.js`: licence rules (mirrors the database)
- `supabase/migrations/003_scale.sql`: indexes, trust levels, `search_books()` and `catalog_counts()` functions
- `src/importers/`: `openstax.js`, `doab.js` (OAI-PMH), `gutenberg.js` (official CSV catalogue), `archive.js` (Internet Archive API), `pipeline.js`, `categories.js`, `db.js`
- `scripts/import.js`: the command-line importer
- `test/`: 21 tests (`npm install`, then `npm test`)
- `prototype/index.html`: the interface prototype (open in a browser)

## Set up
1. `npm install`
2. Create a Supabase project. In the SQL editor paste and run `supabase/setup.sql` once (it contains migrations 001 to 005 and the seed, in order). Then run `supabase/verify.sql`: every row should say OK. (Or run the migration files one by one in that order.)
3. Copy `.env.example` to `.env`; set `CONTACT_EMAIL`, `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`.
   The service key is a secret. Never put it in the app or in git.
4. Make yourself admin (see step 1 notes): `update profiles set is_admin = true where id = '<your user id>';`

## Running an import
Always dry-run first. A dry run writes nothing to your database and saves a report in `reports/`.

    npm run import -- openstax
    npm run import -- doab --limit 200
    npm run import -- gutenberg --file pg_catalog.csv      # or omit --file to download the official CSV
    npm run import -- archive --collection <reviewed-collection-id> --limit 500

Read the report. It lists what would be imported, what would wait for a category, and every refusal
with its reason. When it looks right, read the source's current terms, allowlist it, then write:

    update sources set allowlisted = true, terms_checked_at = current_date, terms_url = '<url>' where name = 'OpenStax';
    npm run import -- openstax --write

## Source plan (what each source gives us)
| Source | Rights basis | How we use it |
|---|---|---|
| DOAB (50,000+ titles reported in 2022) | Per-book CC licence in the record; metadata is CC0 | OAI-PMH harvest, link-out |
| OpenStax | CC licence per book | CMS API, link-out |
| Project Gutenberg | Public domain in the USA only, by its own statement | Official CSV catalogue only (never crawl the site); assets limited to country US |
| Internet Archive | Uploader-declared CC licence | Only collections you review; lending items excluded; labelled "declared by uploader" |
| Open Library (20M+ editions) | Catalogue metadata, mostly not free books | Not imported wholesale: too large and mostly not free. Later: enrich covers and descriptions |

Put real numbers on this by running dry runs. The totals depend on how many records carry a clean licence.

## Scale and cost
- Estimate, to be measured: about 3 to 5 KB per book with its author, asset and indexes. That is roughly
  100,000 to 150,000 books on Supabase's free 500 MB database, and millions on Pro (8 GB included).
  After each big import run `select pg_size_pretty(pg_database_size(current_database()));`.
- Descriptions are cut to 800 characters to protect space. We store links, not files, so file storage stays near zero.
- Free projects pause after a week of inactivity; Pro ($25/month at last check) does not. Use Pro before launch.
- Books that match no wing are still published and found through search (`search_books`). Hold them
  back instead with `--hold-unshelved`.
- Re-check Supabase pricing before you rely on these numbers: plans change.

## What the importer enforces
- The licence is read only from a Creative Commons URL in the source's own data. Prose like
  "open access" is refused. Unknown licence means not published.
- V1 imports access links (`external` assets) with the real licence, the evidence text, and a
  generated credit line. It does not copy files into our storage; that is a later, separate step that
  also needs an allowlisted source and a redistribution licence.
- Public-domain claims are accepted only from reviewed sources (currently Project Gutenberg), always with a country list. A PD claim from anywhere else is refused.
- Imports are idempotent (same record, same source, skipped) and skip an ISBN already in the catalogue.
- Books with a verified licence but no recognised subject are published without a shelf (or held, with `--hold-unshelved`).
- If the database gate refuses any part, the partial book is removed.

## Known unknowns (please check on the first dry run)
- OpenStax field names (`license_url`, `webview_link`, `high_resolution_pdf_url`, ...) are from memory
  of their public CMS API. If the report shows everything refused, adjust `FIELDS` in `openstax.js`.
- The DOAB base URL (https://directory.doabooks.org/oai/) matches DOAB's published documentation, but which `dc:rights` values records use is unverified here. Records
  without a CC URL are refused, so a wrong guess fails safe instead of publishing.
- My sandbox cannot reach these sites, so the tests use invented fixtures. They prove the logic,
  not the live feeds.
- The Gutenberg CSV column names (Text#, Type, Title, Language, Authors, Subjects, Bookshelves) are from memory; the importer stops with a clear error if the header differs.
- The SQL parses with the Postgres parser but has not been run on a live Supabase project.
- Not legal advice: confirm each source's terms and your takedown process with a lawyer.

## Next
React PWA wired to Supabase (shelves, sort, desk, reader), signed-URL downloads, admin screens.
