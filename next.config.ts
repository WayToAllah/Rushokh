import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  poweredByHeader: false,
  typedRoutes: true,
  // The old version's pages
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/student.html", destination: "/learn", permanent: true },
      { source: "/admin.html", destination: "/admin", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
