import { photosBy } from "@/lib/store";
import { getOrCreateVisitor } from "@/lib/visitor";

export async function GET() {
  return Response.json(await photosBy(await getOrCreateVisitor()));
}
