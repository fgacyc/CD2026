import type { NextRequest } from "next/server";
import { MAX_DETAILS, MAX_NAME, MAX_PHOTOS } from "@/lib/photo";
import { addPhoto, photosAfter } from "@/lib/store";
import { getVisitor } from "@/lib/visitor";

const MAX_BYTES = 5 * 1024 * 1024;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function GET(request: NextRequest) {
  const after = Number(request.nextUrl.searchParams.get("after")) || 0;
  return Response.json({ photos: await photosAfter(after) });
}

export async function POST(request: NextRequest) {
  const owner = await getVisitor();
  if (!owner) return fail(401, "Turn on cookies for this site, then reload the page.");

  if (Number(request.headers.get("content-length")) > MAX_BYTES + 10_000) {
    return fail(413, "That photo is too large.");
  }
  const form = await request.formData().catch(() => null);
  const image = form?.get("image");
  const name = String(form?.get("name") ?? "").trim();
  const details = String(form?.get("details") ?? "").trim();

  if (!(image instanceof File)) return fail(400, "Add a photo first.");
  if (image.size > MAX_BYTES) return fail(413, "That photo is too large.");
  if (!name) return fail(400, "Add your name.");
  if (name.length > MAX_NAME || details.length > MAX_DETAILS) {
    return fail(400, "The name or details are too long.");
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isJpeg) return fail(415, "That file isn't a photo we can use.");

  const photo = await addPhoto({ owner, name, details }, bytes);
  if (!photo) return fail(403, `You've used all ${MAX_PHOTOS} photos.`);
  return Response.json({ photo }, { status: 201 });
}
