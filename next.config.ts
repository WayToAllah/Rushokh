import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// Browser tests run over http on localhost: no https upgrade or HSTS there
const isLocalTest = process.env.E2E === "1";

/**
 * Content Security Policy. Without nonces because Partial Prerendering is incompatible with them (Next docs: content-security-policy).
 * The external sources are specific: the YouTube player, Cloudflare Turnstile, and lesson files/frames over https only.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://www.youtube.com https://s.ytimg.com https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self' https://challenges.cloudflare.com${isDev ? " ws:" : ""}`,
  "frame-src https:",
  "media-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev || isLocalTest ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ...(isDev || isLocalTest ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  // We don't use next/image optimization: no sharp (a native module), so the server bundle is the same on x64 and ARM
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/@img/**", "node_modules/sharp/**"] },
  poweredByHeader: false,
  // The release (commit) id, shown by /api/health so deployment can confirm the new version is the one answering
  env: { RELEASE_ID: process.env.RELEASE_ID ?? "dev" },
  typedRoutes: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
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
