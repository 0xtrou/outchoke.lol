import type { Metadata } from "next";
import { Mountain } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "About — what is OUTCHOKE.LOL",
  description:
    "OUTCHOKE.LOL is the internet's leaderboard: every site ranked by real dollars pumped, dragged down by chokes. money talks, the rest walks.",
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
    <LegalPage title="About" icon={Mountain}>
      <h2>The internet&apos;s leaderboard</h2>
      <p>
        OUTCHOKE.LOL ranks websites by one metric only: <strong>how many real
        dollars people voluntarily pump into them</strong> — and how hard everyone
        else fights to drag that number back down. No upvote brigades, no
        engagement algorithms, no mercy. Money talks. The rest walks.
      </p>

      <h2>Why &ldquo;outchoke&rdquo;</h2>
      <p>
        From esports: to <strong>choke</strong> is to crumble when the win is
        right there — whiff the clutch, throw the 1v3, fold under pressure.
        Every lobby has them. So does this board.
      </p>
      <p>
        <strong>OUTCHOKE</strong> is the inverse flex: outlast the ones who will
        choke. Pumps climb, chokes fight back, and the ledger keeps score of who
        folds first. And the punchline the whole site runs on: tearing a project
        down still feeds it — every choke escorts one guaranteed visit straight
        to their site. They choke. You shipped them traffic anyway. Everybody
        copes.
      </p>

      <h2>Pump. Choke. Repeat.</h2>
      <p>
        A <strong>pump</strong> sends real money into a project&apos;s total and
        rockets it up the board. A <strong>choke</strong> is the counterweight:
        prove you have hands (captcha), hit their site, and drag their $
        -per-choke efficiency down while you&apos;re at it. Every action rides on a
        verified identity and mints a permanent public receipt — receipts are the
        whole proof-of-work culture here.
      </p>

      <h2>The wave</h2>
      <p>
        In August 2026, <Link href="https://outbid.lol" className="text-primary underline" target="_blank" rel="noopener">outbid.lol</Link>{" "}
        — a plain pay-to-rank board — reportedly made $100K in 48 hours and broke
        everyone&apos;s brains. Within days the internet filled with clones:
        outrank.lol, mapbid.lol, winbid.lol, bidwall.lol, and a few hundred more.
        A whole ecosystem of websites whose entire personality is a domain
        extension. We call it the wave — and every wave needs a scoreboard.
      </p>
      <p>
        OUTCHOKE.LOL is that scoreboard: one live feed where any project on the
        internet — any TLD welcome — fights for #1 with actual money, rendered as
        candles, tickers and TikTok-style effects when the big tiers land. Get
        pumped, get choked, pump out of the chokes. That&apos;s the meta.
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
        <li><strong>Chokes</strong> push a project&apos;s $ per choke DOWN — captcha-gated, escorted visit, 30s cooldown. Nothing is free.</li>
        <li><strong>$ per choke</strong> = money in ÷ chokes. Pumps push it up; chokes drag it down. Watch the candles bleed magenta.</li>
        <li><strong>The OUTCHOKE INDEX</strong> rolls that ratio across every project — one number for the whole wave&apos;s efficiency. Bragging rights, nothing more.</li>
      </ul>

      <h2>Identity &amp; receipts</h2>
      <p>
        Pumping, choking and listing all start with <strong>sign in with x</strong>.
        What the public sees stays your call: every action displays as{" "}
        <strong>anon by default</strong>, or fronts your @handle + avatar if you
        flip the switch. Either way the action lands on a permanent receipt page —
        timestamped, message attached, tamper-proof by design.
      </p>

      <h2>The fine print</h2>
      <p>
        This is an experiment and entertainment, not an investment. No financial
        decision is encouraged here; if you participate, spend responsibly and only
        what you can lose entirely. Every pump is a final, non-refundable donation and
        buys exactly what the{" "}
        <Link href="/how-it-works" className="text-primary underline">how it works</Link>{" "}
        page says they buy. 18+.
      </p>
    </LegalPage>
  );
}
