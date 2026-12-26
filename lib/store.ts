import { createDb } from "./db";
import { deleteImage, putImage } from "./images";
import { MAX_PHOTOS, type AdminPhoto, type MyPhotos, type Photo, type WallPhotos } from "./photo";

// The owner id is the visitor's cookie, so it must never reach other clients.
const PUBLIC_FIELDS = { id: true, seq: true, name: true, details: true } as const;

/** Photos after `seq` that may be shown, and the number of every hidden one. */
export async function wallPhotosAfter(seq: number): Promise<WallPhotos> {
  const rows = await createDb().photo.findMany({
    where: { OR: [{ seq: { gt: seq } }, { hiddenAt: { not: null } }] },
    orderBy: { seq: "asc" },
    select: { ...PUBLIC_FIELDS, hiddenAt: true },
  });
  const photos: Photo[] = [];
  const hidden: number[] = [];
  for (const { hiddenAt, ...photo } of rows) {
    if (hiddenAt) hidden.push(photo.seq);
    else photos.push(photo);
  }
  return { photos, hidden };
}

/** For admins only: includes hidden photos. */
export async function allPhotos(): Promise<AdminPhoto[]> {
  const rows = await createDb().photo.findMany({
    orderBy: { seq: "asc" },
    select: { ...PUBLIC_FIELDS, hiddenAt: true, createdAt: true },
  });
  return rows.map(({ hiddenAt, createdAt, ...photo }) => ({
    ...photo,
    hidden: hiddenAt !== null,
    createdAt: createdAt.toISOString(),
  }));
}

/** Returns false when there is no such photo. */
export async function setHidden(id: string, hidden: boolean) {
  const { count } = await createDb().photo.updateMany({
    where: { id },
    data: { hiddenAt: hidden ? new Date() : null },
  });
  return count > 0;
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
