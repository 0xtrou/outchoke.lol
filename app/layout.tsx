import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import { Nav } from "@/components/Nav";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ?? "https://outdoor.lol";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "OUTDOOR.LOL — the .lol leaderboard",
    template: "%s · OUTDOOR.LOL",
  },
  description:
    "the wave has a leaderboard now. vote with usd. watch it rank. money talks, .lol walks.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "OUTDOOR.LOL — the .lol leaderboard",
    description: "vote with usd. watch it rank. money talks, .lol walks.",
    type: "website",
    url: baseUrl,
    siteName: "OUTDOOR.LOL",
  },
  twitter: {
    card: "summary_large_image",
    title: "OUTDOOR.LOL — the .lol leaderboard",
    description: "vote with usd. watch it rank. money talks, .lol walks.",
  },
  robots: { index: true, follow: true },
  icons: {
    icon: [
      {
        url:
          "data:image/svg+xml," +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y="0.9em" font-size="90">⛰️</text></svg>`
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
  var t = localStorage.getItem("outdoor-theme");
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
          <Nav />
          {/* sidebar (lg+) occupies the left rail — content shifts right */}
          <div className="lg:pl-56">{children}</div>
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
