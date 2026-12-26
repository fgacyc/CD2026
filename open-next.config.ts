import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Both pages are fully static and never revalidate, so they are served from the
// Worker's own assets and no cache bucket is needed.
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
