# YoLib web app (installable PWA)

React + Vite. Works in **demo mode** with sample books, or **live** against your Supabase catalogue.
One codebase serves the website and the Android app (installed from the browser).

## Run it
    cd web
    npm install
    npm run dev          # http://localhost:5173 (demo mode)
    npm test             # 80 tests
    npm run build        # production build in dist/

## Go live
1. Do the Supabase setup from the main README (migrations 001, 002, 003, 004, then seed.sql) and import some books.
2. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon key).
3. Restart `npm run dev`. The banner "Demo mode" disappears and the shelves show your catalogue.

## Deploy (Netlify, free)
Push the repo to GitHub, then in Netlify: Add new site, Import from Git, base directory `web`.
Build command and publish folder come from `netlify.toml`. Add the same three variables under Site settings, Environment variables.
Any static host works (Vercel, Cloudflare Pages, GitHub Pages): serve the `dist` folder over HTTPS.

## Install on Android
Open the deployed site in Chrome and choose Install app (or the menu, Add to Home screen). It then opens full screen
and the app shell works offline. A Play Store listing can wrap this same site later (Trusted Web Activity).

## What works now
- Six wings, shelves of spines, sort by title, author, popularity, year or openness, shelf filters, paging.
- Card-catalogue search; book card with five licence stamps computed from the real licence rules.
- Region-aware public-domain access with a country setting; non-commercial switch (`VITE_COMMERCIAL`).
- My desk saved on the device and synced to your account when signed in (email link).
- Report this book; read counts; credit lines; "licence declared by uploader" notice.
- **Brand and splash**: the YoLib logo (three spines forming a Y, with the mint "open licence" dot), an animated splash with the
  tagline and "from SayMyTech Developers", shown once per session at the front door (never for shared links). Change the name,
  tagline or company in one file: `src/lib/brand.js`. Check the name is free as a trademark and domain before launch.
- **Offline reading packs**: "Save offline" on any hosted book whose licence allows downloads stores its text on the device
  (IndexedDB). It then reads with no connection, even if the catalogue is unreachable. Manage packs and see storage used on My desk.
- **Study tools**: tap a paragraph in the reader to highlight it, add a note, or make a flashcard (select a phrase first for a
  fill-in-the-blank card). The Study page runs spaced review (Again / Good / Easy, Leitner boxes at 0, 1, 3, 7, 14, 30 days) and exports
  your notes as Markdown. Study data lives on the device for now; it does not sync across devices yet.
- **A real book to read** (the main experience). Books open as a closed hardback with a cover. Open it and you get a two-page
  spread on wide screens (one page on phones), real pagination (text is typeset to fit each page, so no scrolling), justified
  text with hyphenation, drop caps, chapters that start on right-hand pages, running headers, page numbers, a bookmark ribbon,
  and page edges that thicken and thin as you read. Turn pages by dragging the page, tapping its edges, the arrow keys, the
  page slider or the Contents. The page curls in 3D with a lifting shadow. Optional page-turn sound and haptics, four reading
  fonts (including a wide-spaced easy-reading one), three themes, adjustable size. "Scroll view" remains for people who prefer it.
  Tap a paragraph for highlight, note and flashcard. Listen mode follows along and turns pages for you.
- **EPUB and HTML books**: `src/lib/epub.js` converts an EPUB into chapters for the book view (text only; images and tables are dropped).
  PDF is not supported in the app yet.
- **In-app reader** for hosted books: paper, sepia and night themes, text size, chapters, saved place, paragraph bookmarks.
  The demo ships one original CC0 book, "The Open Reader's Guide", so you can try it.
- **Listen mode**: the reader speaks the text aloud with your device's own voice (speed control, follows along, tap a paragraph to jump).
- **Reading life**: continue-reading shelf, daily streak (a day counts after one minute), weekly minutes, bookmarks on your desk. All stored on the device.
- **Quick find**: press `/` or Ctrl/Cmd+K to search books, jump to a wing or run an action; a Voice button appears where the browser supports it.
- **Surprise me** and "More from this shelf" suggestions on every book card.
- Offline: app shell cached by the service worker; last results and your desk stay available without a connection.

## Not yet (next steps)
- With Supabase: the reader, EPUB converter and storage rule (migration 005) are ready, but there is no uploader yet to store a file and
  create its verified asset record. Until then, hosted books come from the build-time download above.
- PDF books, images and tables inside books, and left-to-right-only typesetting (no right-to-left languages yet).
- Translate and AI chat: the stamps show eligibility; the features themselves come in phase 2.
- Admin screens; a per-country public-domain calculator (today Gutenberg books are US only).

## Making books open inside YoLib (do this first)
Catalogue entries that point to other websites open there. To read a book inside YoLib, we have to host its file.
`scripts/books.manifest.json` lists 16 public-domain classics (Austen, Shelley, Stoker, Melville, Carroll, Dickens, the Brontës,
Alcott, Stevenson, Twain, Wilde, Conrad). Each has an EPUB download from Standard Ebooks, with Project Gutenberg as the fallback.
- **On Netlify:** nothing to do. `npm run build` runs `prebuild`, which downloads the EPUBs into `public/books` and writes
  `books/catalogue.json`. Set `CONTACT_EMAIL` in Netlify's environment variables so the downloader identifies itself.
- **Locally:** `npm run fetch-books`, then `npm run dev`. Add `--only pride-and-prejudice` for one book, `--force` to download again.
- **Add a book:** add an entry to the manifest. Only add works whose text is public domain, and give the author's `deathYear`.
- Downloads are polite (a 2.5 second pause between requests, a size limit, and a check that each file is a real EPUB). If a download
  fails, the build carries on and that book simply stays a link-out.
- In the app, books that open inside YoLib show a small open-book mark on the spine, appear on a "Read right here in YoLib"
  shelf, and can be filtered with the "Opens in YoLib" chip. Link-out books say plainly which website they open on.
- **Where is it public domain?** If the author died over 100 years ago, the book is open in every country; otherwise only the
  United States (`../src/lib/pd.js`). This is a cautious rule of thumb, not legal advice. Translations and modern editions carry their own copyright.
- Not covered yet: textbooks. OpenStax and similar books are PDFs, and the app cannot read PDFs yet. They stay link-outs.

## How a real book gets into the reader (with Supabase)
1. A file whose licence allows copying (and whose source you have allowlisted) is stored in the private `books` bucket.
2. Its `book_assets` row (hosted, verified, with `storage_path` and `format` epub or html) makes it visible.
3. The app asks Supabase for a 10-minute signed link, downloads the file, converts it to chapters and typesets it into pages.
   Migration 005 lets only verified files of published books be opened, even if someone guesses a path.

## Honest limits
Tested with automated tests in a simulated browser (jsdom) and a production build. I have not been able to run it in a real
browser on a phone or against a live Supabase project, so expect first-run fixes. Send me anything that looks wrong.
