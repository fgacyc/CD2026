import type { NextRequest } from "next/server";
import { MIN_PASSWORD, signIn, signOut } from "@/lib/admin";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const result = await signIn(typeof body?.password === "string" ? body.password : "");
  if (result === "ok") return Response.json({ ok: true });
  if (result === "not-set-up") {
    const error = `Admin isn't set up yet. Set ADMIN_PASSWORD to at least ${MIN_PASSWORD} characters.`;
    return Response.json({ error }, { status: 503 });
  }
  // Slows down guessing.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return Response.json({ error: "Wrong password." }, { status: 401 });
}

export async function DELETE() {
  await signOut();
  return Response.json({ ok: true });
}
