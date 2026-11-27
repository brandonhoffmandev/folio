import type { NextConfig } from "next";

const config: NextConfig = {
  // Imports are uploaded through a Server Action. Vercel rejects request bodies
  // above 4.5 MB at the edge, so files are capped at 3 MB (see lib/limits.ts)
  // and the action limit leaves room for multipart overhead.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
  // PGlite is only used by the test suite, never bundled into the app.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
};

export default config;
