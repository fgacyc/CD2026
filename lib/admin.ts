import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "admin_session";
const SESSION_SECONDS = 60 * 60 * 24;
export const MIN_PASSWORD = 4;

/** Null until a long enough ADMIN_PASSWORD is set, which keeps /admin shut. */
function adminPassword() {
  const password = process.env.ADMIN_PASSWORD;
  return password && password.length >= MIN_PASSWORD ? password : null;
}

const sign = (key: string, text: string) => createHmac("sha256", key).update(text).digest();

/** The session is signed with the password, so changing it signs everyone out. */
const sessionToken = (password: string, expires: string) =>
  `${expires}.${sign(password, `admin-session:${expires}`).toString("hex")}`;

/** Compares fixed-length digests, so timing gives nothing away. */
const matches = (a: string, b: string) => timingSafeEqual(sign("compare", a), sign("compare", b));

export async function signIn(attempt: string): Promise<"ok" | "wrong" | "not-set-up"> {
  const password = adminPassword();
  if (!password) return "not-set-up";
  if (!matches(attempt, password)) return "wrong";
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  (await cookies()).set(COOKIE, sessionToken(password, expires), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return "ok";
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin() {
  const password = adminPassword();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!password || !token) return false;
  const expires = token.split(".")[0];
  return Number(expires) > Date.now() && matches(token, sessionToken(password, expires));
}
