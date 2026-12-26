import { defineConfig } from "prisma/config";

// Prisma does not read Next.js env files by itself. Real environment variables
// win over the files, which is how you point a command at production.
for (const file of [".env.development.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is optional, for example in CI.
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Migrations need Neon's direct host rather than its pooled one.
    url: (process.env.DATABASE_URL ?? "").replace("-pooler.", "."),
  },
});
