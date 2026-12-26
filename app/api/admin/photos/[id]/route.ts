import type { NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin";
import { setHidden } from "@/lib/store";
import { UUID } from "@/lib/visitor";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/photos/[id]">) {
  if (!(await isAdmin())) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  const hidden = (await request.json().catch(() => null))?.hidden;
  if (typeof hidden !== "boolean") {
    return Response.json({ error: "Say whether to hide the photo." }, { status: 400 });
  }
  if (!UUID.test(id) || !(await setHidden(id, hidden))) {
    return Response.json({ error: "That photo no longer exists." }, { status: 404 });
  }
  return Response.json({ ok: true });
}
