import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets phones on the same network use the dev server.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // Loading Prisma's WebAssembly file makes Turbopack trace the whole project,
  // which adds about 50 MB to the Worker. The packages these routes use are
  // bundled into the routes' own code, so none of that is needed.
  transpilePackages: ["@prisma/client"],
  outputFileTracingExcludes: {
    "/api/**": ["./node_modules/**/*", "./generated/**/*", "./public/**/*"],
  },
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Gives `next dev` the bindings in wrangler.jsonc, such as the R2 bucket.
initOpenNextCloudflareForDev();
