import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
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
    "everything has a leaderboard now. vote with usd. watch it rank. money talks, the rest walks.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "OUTCHOKE.LOL — the internet's leaderboard",
    description: "vote with usd. watch it rank. money talks, the rest walks.",
    type: "website",
    url: baseUrl,
    siteName: "OUTCHOKE.LOL",
  },
  twitter: {
    card: "summary_large_image",
    title: "OUTCHOKE.LOL — the internet's leaderboard",
    description: "vote with usd. watch it rank. money talks, the rest walks.",
  },
  robots: { index: true, follow: true },
  icons: {
    icon: [
      {
        url:
          "data:image/svg+xml," +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y="0.9em" font-size="90">🫳</text></svg>`
          ),
      },
    ],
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <ThemeProvider>
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
