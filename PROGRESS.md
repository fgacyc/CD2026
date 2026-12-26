# Progress

Read this first in every new session. Update it before finishing any piece of work: move
done items, add new problems, and change "Last updated". Setup and commands are in
[README.md](README.md). Never put passwords, keys or connection strings in this file.

**Last updated:** 2026-12-25

## What this is

Guests scan a QR code, take a photo on their phone, add a name and details, and see it land
as a polaroid on a 4000 x 1000 px screen.

- `/`: phone page. Camera, upload, form, own polaroids, export as JPG.
- `/L5`: big screen. Shows a QR panel and an animated wall of polaroids.

## Where things stand

| Area                         | State                                                             |
| ---------------------------- | ----------------------------------------------------------------- |
| Phone page, export, limit    | Built and tested in headless Chrome                               |
| Big screen and its queue     | Built and tested; one polaroid moves at a time                    |
| Neon database `polaroid`     | Tables created with migration `0_init`; the app can read from it  |
| R2 images                    | Upload, read, delete tested on local R2; never the real bucket    |
| Cloudflare                   | Runs in the local Workers runtime (before the queue); not deployed |
| Git                          | Nothing committed since the Create Next App commit                |

## To fix or do

Blocking:

- [ ] Create the R2 bucket: `bunx wrangler login`, then
      `bunx wrangler r2 bucket create disposable-camera-photos`. R2 must be enabled on the account.
- [ ] Test one real upload to R2 after deploying.
- [ ] Commit the work.
- [ ] Deploy to Cloudflare and set the `DATABASE_URL` secret (see README).
- [ ] Test on real iPhone and Android phones: camera button, photo orientation, and saving a
      polaroid through the share sheet.
- [ ] Check `/L5` on the actual screen at 4000 x 1000, opened with the public address so the QR
      code works.

Known limitations, not decided yet:

- [ ] No moderation: anything a guest uploads goes straight to the big screen, and there is no
      way to remove a photo.
- [ ] The 10-photo limit is per browser cookie. Clearing cookies or a private window resets it.
- [ ] Photos are cropped to a centred square, which can cut people off in wide group shots.
- [ ] Reloading `/L5` drops the big entrance for photos still in the queue. They join as existing
      photos, and only the latest 18 show at first.
- [ ] `bun run deploy` from a computer copies `.env` into the Worker's code. Use separate
      development credentials, or deploy from CI.

## R2 bucket

- Bucket: `disposable-camera-photos`, bound as `PHOTOS` in `wrangler.jsonc`. Not created yet.
- Images are stored as `photos/<photo id>.jpg`.
- The bucket stays private. Images are served by `/api/photos/<photo id>/image`, so no public
  bucket address or CORS rules are needed.
- `next dev` and `preview` use a local copy in `.wrangler/state`, never the real bucket.

## Decisions to keep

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
| `app/L5/wall.tsx`           | Big screen: layout, queue, QR panel                    |
| `app/providers.tsx`         | React Query setup                                      |
| `app/api/`                  | `me`, `photos`, `photos/[id]/image`                    |
| `components/polaroid.tsx`   | The polaroid, used by both pages                       |
| `lib/polaroid.ts`           | Crop before upload, caption sizes, export to JPG       |
| `lib/store.ts`, `lib/db.ts` | Database queries and the 10-photo limit                |
| `lib/images.ts`             | R2 upload, download, delete                            |
| `lib/api.ts`                | API calls made from the browser                        |
| `lib/photo.ts`              | Shared types and limits (10 photos, 24 / 80 characters) |
| `prisma/schema.prisma`      | Tables                                                 |

## Design

The look is a cardboard disposable camera: flat red body, yellow flash, white prints with pen
handwriting. One theme only, no dark mode. The source of truth is `app/globals.css`; update this
section when it changes.

### Colours

| Token                | Value     | Use                                                  |
| -------------------- | --------- | ---------------------------------------------------- |
| `--color-shell`      | `#d4351c` | Background of both pages                             |
| `--color-shell-deep` | `#a82411` | Secondary buttons, ring around the counter           |
| `--color-flash`      | `#ffd02e` | Main button, sent message, QR panel, counter number  |
| `--color-ink`        | `#231310` | Text on yellow and paper, error message background   |
| `--color-paper`      | `#fdfcf8` | Polaroid frame                                       |
| Not tokens           | `#1d1716` | Empty photo area                                     |
|                      | `#4d0f06` | Dims the wall (60%) behind a new arrival             |
|                      | `#7a6560` | Input placeholder                                    |

### Type

- **Archivo** (`--font-sans`): all interface text. Headings add `.wide` (`font-stretch: 122%`)
  with weight 700 to 800.
- **Nanum Pen Script** (`--font-pen`): only the writing on polaroids.

### Controls

- `.btn` is 52px high with a 10px radius. `.btn-main` is yellow, for the one main action.
  `.btn-quiet` is dark red, for everything else.
- `.field` is a 52px white input with 17px text. Focus is a 3px white outline.

### Polaroid

Sizes are a percentage of the print's width (`cqw`), so it looks the same at any scale.

- Frame 100 x 126. Photo 88 x 88, inset 6. Text strip from 95.5 to 123.5.
- Name up to 12.5, details up to 7.6; both shrink to fit.
- **The exported JPG repeats these numbers and the paper and ink colours in `lib/polaroid.ts`.
  Change both places together.**

### Big screen

- 4000 x 1000 stage, scaled down to fit smaller windows. The QR panel is the left 600px.
- 18 places: 9 columns x 2 rows. Wall prints are 345px wide, new arrivals 720px, tilted up to 4°.
- Timings are constants at the top of `app/L5/wall.tsx`: checks for photos every 2s, holds a new
  one 5.5s (3s when more than four wait), 1.3s flight, 0.2s gap, rerun after 9s idle.
- `POP_MS` must match the `print-pop` duration in `app/globals.css`.
