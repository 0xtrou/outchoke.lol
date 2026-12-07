import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { SwRegister } from "@/components/SwRegister";
import { Beacon } from "@/components/Beacon";
import { PostHogInit } from "@/components/PostHogInit";
import { SiteTickers } from "@/components/SiteTickers";
import { SessionProvider } from "@/components/SessionProvider";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { walletFor, type WalletView } from "@/lib/wallet";
import { SITE_URL } from "@/lib/site";
import { withBase } from "@/lib/base-path";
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
    site: "@_solo_engineer",
    title: "OUTCHOKE.LOL — the internet's leaderboard",
    description: "send a pump. watch it rank. choke with honor, outlast the rest.",
  },
  robots: { index: true, follow: true },
  // manifest/icons are emitted verbatim (not resolved against metadataBase).
  manifest: withBase("/manifest.webmanifest"),
  icons: {
    icon: [
      { url: withBase("/icon"), type: "image/png", sizes: "48x48" },
      { url: withBase("/icons/icon?resolution=192x192"), type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: withBase("/apple-icon"), sizes: "180x180" }],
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

  // Wallet (balance + today's claim state) seeds SSR so the claim chip paints
  // right on first byte. null = unknown (fail-open); claim POST stays fail-closed.
  let wallet: WalletView | null = null;
  if (session) {
    try {
      wallet = await walletFor(session.sub);
    } catch {
      /* db hiccup — client re-reads */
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
            user={session ? { id: session.sub, handle: session.handle, email: session.email } : null}
            initialWallet={wallet}
          >
            <SiteTickers />
            {children}
            <Toaster position="top-center" richColors />
            <SwRegister />
            <Beacon />
            <PostHogInit />
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
