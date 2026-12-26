import type { MyPhotos, Photo } from "./photo";

/** Calls from the browser to this app's API. */

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

export const fetchMyPhotos = () => getJson<MyPhotos>("/api/me");

/** Adds photos uploaded since `known` to the end of it. */
export async function fetchNewPhotos(known: Photo[]): Promise<Photo[]> {
  const lastSeq = known.reduce((max, photo) => Math.max(max, photo.seq), 0);
  // Uploads can finish slightly out of order, so look back a little.
  const after = Math.max(0, lastSeq - 20);
  const { photos } = await getJson<{ photos: Photo[] }>(`/api/photos?after=${after}`);
  const knownIds = new Set(known.map((photo) => photo.id));
  const fresh = photos.filter((photo) => !knownIds.has(photo.id));
  return fresh.length ? [...known, ...fresh] : known;
}

/** Errors thrown here are shown to the guest as they are. */
export async function sendPhoto(input: { image: Blob; name: string; details: string }) {
  const form = new FormData();
  form.set("image", input.image, "photo.jpg");
  form.set("name", input.name);
  form.set("details", input.details);
  const response = await fetch("/api/photos", { method: "POST", body: form }).catch(() => {
    throw new Error("The photo didn't send. Check your connection and try again.");
  });
  const body: { photo?: Photo; error?: string } = await response.json().catch(() => ({}));
  if (!response.ok || !body.photo) {
    throw new Error(body.error ?? "The photo didn't send. Try again.");
  }
  return body.photo;
}
