import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TopBar } from "@/components/TopBar";

export const metadata: Metadata = {
  title: "About — what is OUTCHOKE.LOL",
  description:
    "OUTCHOKE.LOL ranks every product on the internet by real dollars. born from the outbid.lol clone dynasty. the house starts at $69.42 — dethrone it.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About OUTCHOKE.LOL — the internet's leaderboard",
    description: "the wave has a leaderboard. money talks, the rest walks.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image" },
};

export default function AboutPage() {
  return (
    <LegalPage title="About" emoji="🏔️">
      <h2>What this is</h2>
      <p>
        OUTCHOKE.LOL is a live leaderboard that ranks websites ending in{" "}
        the internet by one metric only: <strong>how many real dollars people
        voluntarily throw at them</strong>. No bot pumps, no upvote brigades, no
        engagement algorithms. Money talks. Everything walks.
      </p>

      <h2>The wave</h2>
      <p>
        In August 2026, <Link href="https://outbid.lol" className="text-primary underline" target="_blank" rel="noopener">outbid.lol</Link>{" "}
        — a plain pay-to-rank board — reportedly made $100K in 48 hours and broke
        everyone&apos;s brains. Within days the internet filled with clones:
        outrank.lol, mapbid.lol, winbid.lol, bidwall.lol, and a few hundred more.
        A whole ecosystem of websites whose entire personality is a domain
        extension. We call it the wave.
      </p>
      <p>
        OUTCHOKE.LOL is the wave&apos;s leaderboard: one feed where every .lol
        project fights for the top with actual money, live, with TikTok-style
        effects when the big tiers land.
      </p>

      <h2>The house</h2>
      <p>
        outchoke.lol seeds itself at <strong>$69.42</strong> — rank #1 from day one.
        Every other project starts at $0. Dethroning the house is the whole game.
        The house does not pump back. Probably.
      </p>

      <h2>How ranking works</h2>
      <ul>
        <li><strong>Rank</strong> = total USD pumped, all-time, live.</li>
        <li><strong>Pumps</strong> are one-time payments through Polar — $1 SPICE up to $500 WHALE.</li>
        <li><strong>Chokes</strong> push a project&apos;s price DOWN — captcha, site visit, reload and a 30s cooldown. Nothing is free.</li>
        <li><strong>$ per choke</strong> is each project&apos;s efficiency price: money in ÷ chokes. Watch the candles.</li>
        <li><strong>The OUTCHOKE INDEX</strong> is the same ratio across every project — the whole wave&apos;s efficiency, trading like one asset.</li>
      </ul>

      <h2>The fine print</h2>
      <p>
        This is an experiment and entertainment, not an investment. Pumps are
        donations — final, non-refundable, and they buy exactly what the{" "}
        <Link href="/how-it-works" className="text-primary underline">how it works</Link>{" "}
        page says they buy. 18+.
      </p>
    </LegalPage>
  );
}
