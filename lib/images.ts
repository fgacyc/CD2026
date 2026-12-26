import type { R2Bucket } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";

declare global {
  interface CloudflareEnv {
    /** The R2 bucket set in wrangler.jsonc. */
    PHOTOS?: R2Bucket;
  }
}

/** The bucket stays private: images are written and read through this app. */
function bucket() {
  const { PHOTOS } = getCloudflareContext().env;
  if (!PHOTOS) throw new Error("The PHOTOS R2 binding is missing. See wrangler.jsonc.");
  return PHOTOS;
}

const key = (id: string) => `photos/${id}.jpg`;

export async function putImage(id: string, jpeg: Uint8Array<ArrayBuffer>) {
  await bucket().put(key(id), jpeg, { httpMetadata: { contentType: "image/jpeg" } });
}

/** Returns null when there is no such image. */
export async function getImage(id: string) {
  const object = await bucket().get(key(id));
  // The Workers and DOM types for the same stream don't match.
  return object ? (object.body as unknown as ReadableStream<Uint8Array<ArrayBuffer>>) : null;
}

export async function deleteImage(id: string) {
  await bucket().delete(key(id));
}
