import { createDb } from "./db";
import { deleteImage, putImage } from "./images";
import { MAX_PHOTOS, type MyPhotos, type Photo } from "./photo";

// The owner id is the visitor's cookie, so it must never reach other clients.
const PUBLIC_FIELDS = { id: true, seq: true, name: true, details: true } as const;

export function photosAfter(seq: number): Promise<Photo[]> {
  return createDb().photo.findMany({
    where: { seq: { gt: seq } },
    orderBy: { seq: "asc" },
    select: PUBLIC_FIELDS,
  });
}

export async function photosBy(owner: string): Promise<MyPhotos> {
  const photos = await createDb().photo.findMany({
    where: { owner },
    orderBy: { seq: "asc" },
    select: PUBLIC_FIELDS,
  });
  return { photos, remaining: Math.max(0, MAX_PHOTOS - photos.length) };
}

/** Returns null when the owner has no photos left. */
export async function addPhoto(
  { owner, name, details }: { owner: string; name: string; details: string },
  jpeg: Uint8Array<ArrayBuffer>,
): Promise<Photo | null> {
  if ((await photosBy(owner)).remaining === 0) return null;

  // Upload first, so the big screen never sees a photo whose image is missing.
  const id = crypto.randomUUID();
  await putImage(id, jpeg);

  let photo: Photo | undefined;
  try {
    // One statement that locks the visitor's row, so simultaneous uploads
    // cannot slip past the limit.
    [photo] = await createDb().$queryRaw<Photo[]>`
      with allowed as (
        insert into visitors (id, photos_used) values (${owner}::uuid, 1)
        on conflict (id) do update set photos_used = visitors.photos_used + 1
          where visitors.photos_used < ${MAX_PHOTOS}
        returning id
      )
      insert into photos (id, owner, name, details)
      select ${id}::uuid, allowed.id, ${name}, ${details} from allowed
      returning id, seq, name, details`;
  } finally {
    if (!photo) await deleteImage(id).catch(() => {});
  }
  return photo ?? null;
}
