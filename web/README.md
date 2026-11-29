# YoLib web app (installable PWA)

React + Vite. Works in **demo mode** with sample books, or **live** against your Supabase catalogue.
One codebase serves the website and the Android app (installed from the browser).

## Run it
    cd web
    npm install
    npm run dev          # http://localhost:5173 (demo mode)
    npm test             # 42 tests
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
- **In-app reader** for hosted books: paper, sepia and night themes, text size, chapters, saved place, paragraph bookmarks.
  The demo ships one original CC0 book, "The Open Reader's Guide", so you can try it.
- **Listen mode**: the reader speaks the text aloud with your device's own voice (speed control, follows along, tap a paragraph to jump).
- **Reading life**: continue-reading shelf, daily streak (a day counts after one minute), weekly minutes, bookmarks on your desk. All stored on the device.
- **Quick find**: press `/` or Ctrl/Cmd+K to search books, jump to a wing or run an action; a Voice button appears where the browser supports it.
- **Surprise me** and "More from this shelf" suggestions on every book card.
- Offline: app shell cached by the service worker; last results and your desk stay available without a connection.

## Not yet (next steps)
- In-app reading and offline copies for books from the live catalogue: needs hosted files with signed URLs (catalogue books still open at their source; only the bundled demo guide reads in-app).
- Translate and AI chat: the stamps show eligibility; the features themselves come in phase 2.
- Admin screens; a per-country public-domain calculator (today Gutenberg books are US only).

## Honest limits
Tested with automated tests in a simulated browser (jsdom) and a production build. I have not been able to run it in a real
browser on a phone or against a live Supabase project, so expect first-run fixes. Send me anything that looks wrong.
