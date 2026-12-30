# Progress

Read this first in every new session. Update it before finishing any piece of work: move
done items, add new problems, and change "Last updated". Setup and commands are in
[README.md](README.md). Never put passwords, keys or connection strings in this file.

**Last updated:** 2026-12-30

**Live:** https://2026.fgacyc.com (big screen: https://2026.fgacyc.com/L5)

## What this is

Guests scan a QR code, take a photo on their phone, add a name and details, and see it land
as a polaroid on a 4000 x 1000 px screen.

- `/`: phone page. Camera, upload, form, own polaroids, export as JPG.
- `/L5`: big screen. Shows two QR panels and an animated wall of polaroids.
- `/admin`: password-protected page for hiding photos from the big screen.

## Where things stand

| Area                         | State                                                             |
| ---------------------------- | ----------------------------------------------------------------- |
| Phone page, export, limit    | Built and tested in headless Chrome                               |
| Black and red restyle        | Live (checked 2026-12-26)                                         |
| Big screen and its queue     | Built and tested; one polaroid moves at a time                    |
| Admin page                   | Live, password set; owner confirmed everything works             |
| Neon database                | Live site reads from it (checked 2026-12-26); no photos yet       |
| R2 images                    | Real bucket connected; owner confirmed uploads work               |
| Cloudflare                   | Live on 2026.fgacyc.com, deployed with the CLI                    |
| Git                          | App pushed to `main` on GitHub (`fgacyc/CD2026`)                  |

## To fix or do

Blocking:

- [ ] Test on real iPhone and Android phones: camera button, photo orientation, and saving a
      polaroid through the share sheet.
- [ ] Check `/L5` on the actual screen at 4000 x 1000, opened with the public address so the QR
      code works.

Smaller things:

- [x] The save panel said "The image couldn't be made" in Brave on the owner's Android phone
      (2026-12-30). Not reproduced; the same photo works in desktop Chrome. A refused image
      decode, font or story background no longer stops it, and the panel now names the step that
      failed. Deployed, and the owner confirmed it works. Which change fixed it is unknown.
- [ ] Check whether the local `.env` and the live site share a database. If they do, photos
      uploaded locally show on the live screen without their images.
- [ ] Remove the duplicate `disposable_camera_photos` bucket entry from `wrangler.jsonc`. The app
      only uses `PHOTOS`.
- `bunx wrangler deploy` alone re-uploads the old `.open-next` build. Always use `bun run deploy`,
  which builds first.
- [ ] Optional: connect GitHub under the Worker's Settings > Builds. Until then a push or merge
      does not deploy; only `bun run deploy` does.

Known limitations, not decided yet:

- [ ] Photos appear before anyone reviews them. `/admin` can only hide a photo after it is sent.
      Alternatives if that is not enough: hold every photo until approved, or a word filter.
- [ ] The 10-photo limit is per browser cookie. Clearing cookies or a private window resets it.
- [ ] Photos are cropped to a centred square, which can cut people off in wide group shots.
- [ ] Reloading `/L5` drops the big entrance for photos still in the queue. They join as existing
      photos, and only the latest 27 show at first.
- [ ] `bun run deploy` from a computer copies `.env` into the Worker's code. Use separate
      development credentials, or deploy from CI.

## R2 bucket

- Bucket: `disposable-camera-photos`, bound as `PHOTOS` in `wrangler.jsonc`.
- Images are stored as `photos/<photo id>.jpg`.
- The bucket stays private. Images are served by `/api/photos/<photo id>/image`, so no public
  bucket address or CORS rules are needed.
- `next dev` and `preview` use a local copy in `.wrangler/state`, never the real bucket.

## Live database

- The live site uses the `DATABASE_URL` secret on the Worker, which overrides the `.env` copied in
  by a CLI deploy. Changing the secret takes effect at once, with no redeploy.
- Fixed 2026-12-26: `/api/me` and `/api/photos` returned 500 with `relation "public.photos" does
  not exist`, because the database the live site used had no tables. If it returns, check which
  database the secret points to and run `bun run db:deploy` against it.
- Quick check: https://2026.fgacyc.com/api/photos should return JSON, not a 500.

## Decisions to keep

- **Saving and sharing** (`app/save-panel.tsx`): websites can't open Instagram's story editor, so
  "Share to Instagram story" opens the phone's share menu with a 1080 x 1920 image. Both images
  are made as the panel opens, because iPhones only allow sharing directly in a tap.
  "Save polaroid" uses the share menu on iPhones, where a download would miss Photos, and a
  download elsewhere.
- **Hiding a photo** sets `photos.hidden_at`; nothing is deleted, and it can be shown again. The
  guest still sees and can save their own photo, and it still counts towards their 10.
- **`GET /api/photos` lists hidden photos by `seq`, never by id**, because an id is enough to open
  the image and that route is public.
- **`/L5` drops hidden photos in two places:** when drawing, so they go at once even mid-animation,
  and in the queue, so they never get a turn. Checked every 2 seconds.
- **Finding the polaroids:** they sit below the form, so the "Sent" message has its own "Save or
  share it" button, and a round icon with the photo count stays in the
  bottom right corner until the section is in view. Pressing it scrolls down. The
  link is hidden while a photo waits to be sent, so it can't cover the send button,
  and while typing. The empty print shrinks on phones (`.empty-print`) so the camera button stays
  visible above the link.
- **Admin sessions** last 24 hours in a cookie signed with `ADMIN_PASSWORD`, so changing the
  password signs everyone out. The 4-character minimum is the owner's choice (internal use). Every `/api/admin` route must call `isAdmin()`.
- **R2 through a Worker binding, not S3 keys** (2026-12-25, replaced AWS S3): no storage secrets to
  manage. `initOpenNextCloudflareForDev()` in `next.config.ts` provides it to `next dev`.
- **Prisma stays on 7.10.1** for `prisma`, `@prisma/client` and `@prisma/adapter-neon`. The CLI
  has a version 8, but the client and adapter did not when this was set up.
- **Neon over HTTP** (`PrismaNeonHttp`): Workers can't share connections between requests. There
  is no `$transaction`, so the limit is one atomic SQL statement in `lib/store.ts`.
- **Create a database client per request** with `createDb()`; never a global one.
- **`outputFileTracingExcludes` and `transpilePackages` in `next.config.ts` must stay.** Without
  them the Worker upload grows from about 8 MB to 54 MB (limit 64 MB). The build warning about a
  file pattern matching 50,000 files is expected.
- **Cache Components are off**, because the Cloudflare adapter doesn't fully support them.
- **`/L5` queue:** `run()` in `app/L5/wall.tsx` is the only caller of `show()`. Order: new photos,
  then photos already there when the screen opened, then older reruns.
- **Upload order:** the image goes to R2 before the database row is written, so the screen never
  sees a photo without its image.

## Code map

| File                        | Purpose                                                |
| --------------------------- | ------------------------------------------------------ |
| `app/camera.tsx`            | Phone page                                             |
| `app/save-panel.tsx`        | Save or share panel; `lib/share.ts` does the sharing   |
| `app/L5/wall.tsx`           | Big screen: layout, queue, QR panel                    |
| `app/providers.tsx`         | React Query setup                                      |
| `app/api/`                  | `me`, `photos`, `photos/[id]/image`, `admin/*`                 |
| `components/polaroid.tsx`   | The polaroid, used by both pages                       |
| `lib/polaroid.ts`           | Crop before upload, caption sizes, export to JPG       |
| `app/admin/admin.tsx`       | Admin page: sign in, search, hide and show again       |
| `lib/admin.ts`              | Admin password and session                             |
| `lib/marks.ts`              | Event marks on the polaroid borders                    |
| `lib/store.ts`, `lib/db.ts` | Database queries and the 10-photo limit                |
| `lib/images.ts`             | R2 upload, download, delete                            |
| `lib/api.ts`                | API calls made from the browser                        |
| `lib/photo.ts`              | Shared types and limits (10 photos, 24 / 80 characters) |
| `prisma/schema.prisma`      | Tables                                                 |

## Design

Black with fractal noise, white text, and red accents sampled from the client's "2027" carved
stone artwork. One theme only. The source of truth is `app/globals.css`; update this section when
it changes.

### Colours

| Token                  | Value     | Use                                                  |
| ---------------------- | --------- | ---------------------------------------------------- |
| `--color-night`        | `#080606` | Page background, fields, secondary buttons, wall dim |
| `--color-brick-dark`   | `#690507` | Ring around the counter                              |
| `--color-brick`        | `#a00d11` | QR panel, names on polaroids, error message          |
| `--color-brick-bright` | `#c61118` | Main button, counter, border on the phone page       |
| `--color-brick-light`  | `#e1252b` | Border on the QR panel                               |
| `--color-ink`          | `#160506` | Details on polaroids, sent message text              |
| `--color-paper`        | `#fbf9f8` | Polaroid frame                                       |
| Not tokens             | `#1a0b0c` | Empty photo area                                     |
|                        | `#b3a5a5` | Input placeholder                                    |

- **Noise:** two SVG fractal noise tiles, `--grain` (320px) and `--clouds` (1100px), on `body`. The
  QR panel uses `.grain` only. Strength is the last row of each `feColorMatrix`.
- **Border:** `.frieze` is the zigzag and four-petal band from the stone, used as a mask so its
  colour comes from the background. Only two uses: under the phone header, and beside the QR codes.

- **Icon:** `app/favicon.ico` is the YW logo in white on a silky red mesh (16 to 256px; the small
  sizes have larger letters and no ring). The large version and the matching mesh backgrounds are
  in `design/`, which the site does not use.

### Type

Beautique Display, from `public/fonts/`, loaded in `app/layout.tsx`. The owner confirmed the use is
personal and non-commercial, which its licence allows.

- **Beautique Display** (`--font-sans`): all interface text. 900 headings, 700 buttons and labels,
  500 everything else, 700 italic for parts of the event marks. Keep it at 16px or larger because its thin strokes fade when small.
- **Beautique Display Condensed** (`--font-caption`): polaroids only. Name 700, details 500 italic.
- The fonts have Vietnamese letters but no Chinese, and lack some accents such as ö, ç and ñ. Those
  fall back to a system font.

### Controls

- `.btn` is 52px high with a 10px radius. `.btn-main` is red, for the one main action.
  `.btn-quiet` is black with a white outline, for everything else.
- `.field` is a 52px black input with a white outline and 18px text. Focus is a 3px white outline.
- Sent message: white. Error message: red.

### Polaroid

Sizes are a percentage of the print's width (`cqw`), so it looks the same at any scale.

- Frame 100 x 130. Photo 88 x 88, inset 6. Text strip from 95 to the mark's `captionEnd`.
- **Event marks:** six variants of red stripes and wording ("YW Countdown 2026", "#YW2026",
  "#FGACYCYW2026") in `lib/marks.ts`, shared by the page and the export. `markFor(seq)` picks one
  by photo number, in turn, so a photo has the same mark everywhere. The preview before sending
  always shows the first. Marks are drawn on display, not stored: editing, adding or reordering
  `MARKS` also changes earlier photos.
- Name up to 8.4, details up to 5.4; both shrink to fit.
- **The exported JPG repeats these numbers and the paper, ink and name colours in `lib/polaroid.ts`.
  Change both places together.**

### Big screen

- 4000 x 1000 stage, scaled down to fit smaller windows.
- **Safe area:** the top and bottom 200px (`SAFE_Y`) hold only backgrounds. Words, QR codes and
  settled prints stay between 200 and 800; prints may cross it only while flying in.
- A 360px red panel at each end with the same words, a 264px QR code and the address.
- **Stacks:** up to 3 prints per place (`MAX_STACK`), so 27 at most, each with a different lean and
  slightly off centre. A 4th makes the oldest in that stack fade out. New prints go to an empty
  place, or else the stack whose top has been there longest. After 9s idle, a photo that isn't on
  top of a stack moves to the top of one, so covered photos are still seen.
- 9 places in one row, alternately high and low. Wall prints are 325px wide, new arrivals 420px,
  tilted up to 6.5° (`LEANS`; steeper would reach into the safe area). Two rows would make prints about 200px wide, too small to read.
- Timings are constants at the top of `app/L5/wall.tsx`: checks for photos every 2s, holds a new
  one 5.5s (3s when more than four wait), 1.3s flight, 0.2s gap, rerun after 9s idle.
- `POP_MS` must match the `print-pop` duration in `app/globals.css`.
