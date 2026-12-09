import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // cacheComponents is off: it requires the Node.js runtime, this app runs on Cloudflare Workers.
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

// Exposes D1/R2 bindings to `next dev` through getCloudflareContext().
initOpenNextCloudflareForDev();
