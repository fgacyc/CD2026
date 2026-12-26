import { isAdmin } from "@/lib/admin";
import { allPhotos } from "@/lib/store";

export async function GET() {
  if (!(await isAdmin())) return Response.json({ error: "Sign in first." }, { status: 401 });
  return Response.json({ photos: await allPhotos() });
}
