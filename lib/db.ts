import { PrismaNeonHttp } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";
import { requireEnv } from "./env";

/**
 * Call this once per request. Cloudflare Workers can't share a database client
 * between requests.
 *
 * Queries go over HTTP, which has no interactive transactions. If you need
 * `$transaction`, use the `PrismaNeon` adapter from the same package instead.
 */
export function createDb() {
  return new PrismaClient({ adapter: new PrismaNeonHttp(requireEnv("DATABASE_URL"), {}) });
}
