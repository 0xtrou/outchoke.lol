import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { SwRegister } from "@/components/SwRegister";
import { Beacon } from "@/components/Beacon";
import { Analytics } from "@vercel/analytics/next";
import { SiteTickers } from "@/components/SiteTickers";
import { SessionProvider } from "@/components/SessionProvider";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const baseUrl = SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "OUTCHOKE.LOL — the internet's leaderboard",
    template: "%s · OUTCHOKE.LOL",
  },
  description:
    "everything has a leaderboard now. send a pump. watch it rank. choke with honor, outlast the rest.",
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": `${baseUrl}/feed.xml` },
  },
  openGraph: {
    title: "OUTCHOKE.LOL — the internet's leaderboard",
    description: "send a pump. watch it rank. choke with honor, outlast the rest.",
    type: "website",
    url: baseUrl,
    siteName: "OUTCHOKE.LOL",
  },
  twitter: {
    card: "summary_large_image",
    title: "OUTCHOKE.LOL — the internet's leaderboard",
    description: "send a pump. watch it rank. choke with honor, outlast the rest.",
  },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon", type: "image/png", sizes: "48x48" },
      { url: "/icons/icon?resolution=192x192", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

const themeInit = `
try {
  var t = localStorage.getItem("outchoke-theme");
  if (!t || t === "system") {
    t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  if (t === "light") document.documentElement.classList.remove("dark");
  else document.documentElement.classList.add("dark");
} catch (e) {}
`;

// Session is verified server-side ONCE per request here — the fail-closed
// HMAC cookie never reaches JS, only the public identity rides down. This
// makes every route render per-request (fine: the site is realtime-first).
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);

  // Signup-grant flag rides the profile each request (same precedent as
  // /console seeding). undefined = UNKNOWN (fail-open); claim POST stays fail-closed.
  let signupGrantClaimed: boolean | undefined;
  if (session) {
    try {
      const w = await store.powerWallet(session.sub);
      signupGrantClaimed = w.claimed;
    } catch {
      /* db hiccup — leave unknown */
    }
  }

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <ThemeProvider>
          <SessionProvider
            user={
              session
                ? {
                    handle: session.handle,
                    name: session.name ?? null,
                    avatar: session.avatar ?? null,
                    signupGrantClaimed,
                  }
                : null
            }
          >
            <SiteTickers />
            {children}
            <Toaster position="top-center" richColors />
            <SwRegister />
            <Beacon />
            <Analytics />
            {/* DataFast analytics — hosts allowlisted in the prod CSP (next.config.ts) */}
            <Script
              defer
              data-website-id="dfid_8E6yOWi37lxWbRUgWmOqQ"
              data-domain="www.outchoke.lol"
              src="https://datafa.st/js/script.cookieless.js"
              strategy="afterInteractive"
            />
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
