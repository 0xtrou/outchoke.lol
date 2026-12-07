import type { NextConfig } from "next";
import { BASE_PATH } from "./lib/base-path";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// CSP only in production — dev needs unsafe-eval for React refresh.
const csp =
  process.env.NODE_ENV === "production"
    ? [
        {
          key: "Content-Security-Policy",
          value: [
            "default-src 'self'",
            // PostHog: first-party proxy on solo.engineer (+ its asset host for
            // lazily loaded extensions such as session replay).
            "script-src 'self' 'unsafe-inline' https://solo.engineer https://us-assets.i.posthog.com",
            // Next bundles Web Workers as blob: URLs in production —
            // without an explicit worker-src the stricter script-src
            // swallows them and the board engine dies (blank feed).
            "worker-src 'self' blob:",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            "connect-src 'self' https://solo.engineer https://us-assets.i.posthog.com",
            "font-src 'self'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            // 'self' alone blocks any build that resolves the choke form
            // action through NEXT_PUBLIC_APP_URL (preview deploys testing
            // against prod hit this) — explicitly trust our own hosts.
            // www + apex + vercel alias all listed: any doc origin we serve
            // must be able to POST back to any of them.
            "form-action 'self' https://opensource.solo.engineer https://outchoke.vercel.app https://outchoke.solo.engineer https://outchoke.lol https://www.outchoke.lol",
          ].join("; "),
        },
      ]
    : [];

const nextConfig: NextConfig = {
  // Served at https://opensource.solo.engineer/outchoke (the solo-opensource
  // Vercel project rewrites /outchoke* to this app). Static assets are under
  // /outchoke/_next/.
  basePath: BASE_PATH,
  // og-fonts are read with fs at request time (lib/og-font.ts); make sure the
  // function bundles ship them.
  outputFileTracingIncludes: { "/**": ["./public/og-fonts/**"] },
  poweredByHeader: false,
  // Enables forbidden()/unauthorized() server triggers → app/forbidden.tsx
  // + app/unauthorized.tsx boundaries. Additive; nothing else changes.
  experimental: {
    authInterrupts: true,
  },
  async redirects() {
    return [
      // Legacy kinded receipt URLs → flat /receipts/:rid (SEO continuity).
      { source: "/receipts/:kind(pump|choke|submit)/:rid", destination: "/receipts/:rid", permanent: true },
      {
        source: "/receipts/:kind(pump|choke|submit)/:rid/opengraph-image",
        destination: "/receipts/:rid/opengraph-image",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // IndexNow key file: engines fetch https://host/<key>.txt to verify
        // ownership; served dynamically from /api/indexnow.
        { source: "/:key([a-f0-9]{32}).txt", destination: "/api/indexnow/:key" },
      ],
    };
  },
  async headers() {
    return [
      {
        // Everything except embeds: locked down, unframable.
        source: "/((?!embed/).*)",
        headers: [...securityHeaders, ...csp],
      },
      {
        // The basePath root itself (/outchoke) is not matched by the pattern
        // above, which Next prefixes with "/outchoke/".
        source: "/outchoke",
        basePath: false,
        headers: [...securityHeaders, ...csp],
      },
      {
        // Embed widgets are framable by design — cross-origin iframes are
        // the whole point of /embed/*. X-Frame-Options DENY (even same-origin)
        // and frame-ancestors 'none' would make every embed blank.
        source: "/embed/:path*",
        headers: securityHeaders.filter((h) => h.key !== "X-Frame-Options"),
      },
    ];
  },
};

export default nextConfig;
