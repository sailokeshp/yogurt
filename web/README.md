# Yogurt Web

A mobile-first web version of Yogurt that runs on Cloudflare. Record or upload a
meeting in your phone's browser, get a transcript from Whisper and notes from
Gemma 4, and keep everything searchable.

- **Frontend:** a React app using [HeroUI](https://heroui.com) v3 components and Tailwind CSS 4. The source is in `ui/`; the built site is committed in `public/` and served by Workers static assets, so deploying needs no build step
- **API:** a single Worker in `src/index.ts`
- **Models (Workers AI):** `@cf/openai/whisper-large-v3-turbo` for transcription and
  `@cf/google/gemma-4-26b-a4b-it` for notes. Change them in `wrangler.jsonc` under `vars`.
- **Storage:** D1 (`meetings` table)

This is a separate app from the desktop Yogurt in `../app`. It does not run models
on your device. Audio is sent to Cloudflare for processing.

## Run it

The D1 database `yogurt` already exists in the Cloudflare account (its id is in
`wrangler.jsonc`) and the `meetings` table is created. If you deploy to a different
account, run `npx wrangler d1 create yogurt`, paste the new id into `wrangler.jsonc`,
then `npm run db:init:remote`.

```sh
cd web
npm install
npx wrangler login
npm run deploy
```

For local development use `npm run db:init` then `npm run dev`. Workers AI calls
always go to Cloudflare, even in local dev, so you need to be logged in.

## Limits to know about

- Workers AI free plan: 10,000 Neurons per day. When it runs out the API returns a
  429 and the UI shows a message. The paid Workers plan lifts the cap.
- Each audio upload is limited to 20 MB. While recording, the app cuts the audio into
  90 second segments and transcribes them as you go.
- Keep the screen on while recording. Mobile browsers pause background tabs.
- There is **no login**. Anyone with the URL can read and delete meetings. Put the
  Worker behind Cloudflare Access before sharing the URL.

## Features

- Record in the browser or the Android app, or upload audio. Transcript and notes in four styles.
- Continue a meeting later: new audio is appended, with an update section or fully rewritten notes.
- Pin meetings, tag them, and filter by tag. Sort by newest, oldest or size.
- Action items are pulled from the notes into a checklist per meeting, plus a Tasks page across all meetings.
- Ask questions about a meeting, rewrite its notes, share to WhatsApp, export Markdown or print to PDF.
- Backup everything as one JSON file from the System page (`GET /api/export`).
- Two themes: Print (light) and Terminal (dark), or follow the device.

Database migrations are in `migrations/`. `0002` and `0003` add the `updated_at`, `pinned`, `tags` and `done` columns;
apply new ones with `npx wrangler d1 migrations apply yogurt --remote`.

## Changing the interface

The screens live in `ui/src`. After editing, rebuild and commit the result:

```sh
cd web/ui
npm install
npm run build        # writes the site into ../public
```

`public/` is generated; edit `ui/` instead. Colors and type come from the tokens in
`ui/src/styles.css` (industrial brutalism: square corners, hard borders, Archivo Black and JetBrains Mono), and the theme switch is on the System page.
