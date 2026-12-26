# Disposable camera

Guests scan a QR code, take a photo and send it to the big screen.

| Path  | What it is                                                                 |
| ----- | -------------------------------------------------------------------------- |
| `/`   | Phone page: take or upload a photo, add a name and details, save polaroids |
| `/L5` | Big screen, 4000 x 1000 px (scales down to fit smaller windows)            |
| `/admin` | Hide photos from the big screen, with a password                        |

Runs on Cloudflare Workers. Names, details and the photo limit are in Neon; images are in
Cloudflare R2.

## Set up

1. `bun install`
2. Copy `.env.example` to `.env` (or `.env.development.local`) and fill it in.
3. `bun run db:deploy` creates the tables.
4. `bun run dev`

Images need no keys: the app reaches R2 through the `PHOTOS` binding in `wrangler.jsonc`. In
`bun run dev` and `bun run preview`, that is a local copy in `.wrangler/state`, not the real
bucket. `bun run start` has no binding, so images don't work there; use `preview` instead.

Use a development database locally. With the production one, photos you upload locally would be
listed on the real screen without their images.

## Database

Prisma's schema is in `prisma/schema.prisma`. After changing it, run `bun run db:migrate` to
create and apply a migration. Use a development database, because this command can offer to
reset it.

| Command              | What it does                                              |
| -------------------- | --------------------------------------------------------- |
| `bun run db:migrate` | Creates and applies a migration, then updates the client  |
| `bun run db:deploy`  | Applies existing migrations, for example to production    |
| `bun run db:studio`  | Opens a browser view of the data                          |

- Keep `prisma`, `@prisma/client` and `@prisma/adapter-neon` on the same version.
- If you created the tables with the earlier `db:setup` script, run
  `bunx prisma migrate resolve --applied 0_init` once instead of `db:deploy`.

## Deploy

1. If production uses a different Neon database, create its tables too:
   `DATABASE_URL="..." bun run db:deploy`
2. Once: `bunx wrangler login`, then `bunx wrangler r2 bucket create disposable-camera-photos`.
   Keep the bucket private; it needs no CORS rules, because images go through the app.
3. `bun run deploy`
4. Once: `bunx wrangler secret put DATABASE_URL` and `bunx wrangler secret put ADMIN_PASSWORD`
   (at least 4 characters)

Deploying from your computer copies your local env files, including `.env`, into the Worker's
code. Visitors can't see them, but use separate development credentials, or deploy from CI.

To try the Cloudflare runtime locally, create `.dev.vars` containing `NEXTJS_ENV=development`
and run `bun run preview`.

## Good to know

- The QR code points to the address `/L5` was opened with, so open it with the public address.
  To fix it to one address, set `NEXT_PUBLIC_SITE_URL` when building.
- The limit of 10 photos is per browser, using a cookie. Clearing cookies or using a private
  window starts a new camera.
- Photos appear on the screen without review. Hide unsuitable ones at `/admin`; they leave the
  screen within a few seconds.
