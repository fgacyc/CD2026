import type { AdminPhoto, MyPhotos, Photo, WallPhotos } from "./photo";

/** Calls from the browser to this app's API. */

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

export const fetchMyPhotos = () => getJson<MyPhotos>("/api/me");

/** Brings the big screen's list up to date. Known photos stay, even when hidden. */
export async function fetchWallPhotos(known: WallPhotos): Promise<WallPhotos> {
  const lastSeq = known.photos.reduce((max, photo) => Math.max(max, photo.seq), 0);
  // Uploads can finish slightly out of order, so look back a little.
  let update = await getJson<WallPhotos>(`/api/photos?after=${Math.max(0, lastSeq - 20)}`);

  // A photo that was hidden before this screen saw it may now be allowed.
  const seen = new Set([...known.photos.map((photo) => photo.seq), ...update.hidden]);
  if (known.hidden.some((seq) => !seen.has(seq))) {
    update = await getJson<WallPhotos>("/api/photos?after=0");
  }

  const knownIds = new Set(known.photos.map((photo) => photo.id));
  const fresh = update.photos.filter((photo) => !knownIds.has(photo.id));
  return { photos: [...known.photos, ...fresh], hidden: update.hidden };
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

/** Returns null when signed out. */
export async function fetchAdminPhotos(): Promise<AdminPhoto[] | null> {
  const response = await fetch("/api/admin/photos", { cache: "no-store" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return (await response.json()).photos;
}

/** Errors thrown here are shown to the admin as they are. */
async function adminRequest(url: string, method: string, data?: object) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
  }).catch(() => {
    throw new Error("That didn't go through. Check your connection and try again.");
  });
  if (response.ok) return;
  const body: { error?: string } = await response.json().catch(() => ({}));
  throw new Error(body.error ?? "That didn't work. Try again.");
}

export const adminSignIn = (password: string) =>
  adminRequest("/api/admin/session", "POST", { password });
export const adminSignOut = () => adminRequest("/api/admin/session", "DELETE");
export const setPhotoHidden = (id: string, hidden: boolean) =>
  adminRequest(`/api/admin/photos/${id}`, "PATCH", { hidden });
