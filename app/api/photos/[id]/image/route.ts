import type { NextRequest } from "next/server";
import { getImage } from "@/lib/images";
import { UUID } from "@/lib/visitor";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/photos/[id]/image">) {
  const { id } = await ctx.params;
  const image = UUID.test(id) ? await getImage(id) : null;
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(image, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
