import { cookies } from "next/headers";

const COOKIE = "camera_id";
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function getVisitor() {
  const value = (await cookies()).get(COOKIE)?.value;
  return value && UUID.test(value) ? value : null;
}

export async function getOrCreateVisitor() {
  const existing = await getVisitor();
  if (existing) return existing;
  const id = crypto.randomUUID();
  // Not marked `secure`, so it also works over plain http on a venue network.
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return id;
}
