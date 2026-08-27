import type { Metadata } from "next";
import { Mountain } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "About — what is OUTCHOKE.LOL",
  description:
    "OUTCHOKE.LOL is the internet's scoreboard for the wave: projects pumped up, choked down, receipts for everything. pump. choke. cope.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About OUTCHOKE.LOL — the internet's leaderboard",
    description: "the wave has a scoreboard. choke with honor. outlast the ones who fold.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export default function AboutPage() {
  return (
    <LegalPage title="About" icon={Mountain}>
      <h2>The internet&apos;s scoreboard</h2>
      <p>
        OUTCHOKE.LOL ranks websites by one metric only:{" "}
        <strong>what people voluntarily spend to pump them</strong> — and how
        hard everyone else fights to drag that number back down. No upvote
        brigades, no engagement algorithms, no mercy. Pump. Choke. Cope.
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
        A <strong>pump</strong> adds what someone chose to spend to a
        project&apos;s total and moves its rank. A <strong>choke</strong> is the
        counterweight: prove you have hands (captcha), hit their site, and drag
        their <strong>outchoke power</strong> down while you&apos;re at it. Every action
        rides on a verified identity and mints a permanent public receipt —
        receipts are the whole proof-of-work culture here.
      </p>

      <h2>The wave</h2>
      <p>
        In August 2026, <Link href="https://outbid.lol" className="text-primary underline" target="_blank" rel="noopener">outbid.lol</Link>{" "}
        — the pay-to-rank board that started it all — reportedly took in
        six figures in 48 hours and broke
        everyone&apos;s brains. Within days the internet filled with clones:
        outrank.lol, mapbid.lol, winbid.lol, bidwall.lol, and a few hundred more.
        A whole ecosystem of websites whose entire personality is a domain
        extension. We call it the wave — and every wave needs a scoreboard.
      </p>
      <p>
        OUTCHOKE.LOL is that scoreboard: one live feed where any project on the
        internet — any TLD welcome — climbs or sinks based on what people choose
        to spend on it, rendered as candles, tickers and TikTok-style effects
        when the big pours land. Pump, get choked, pump out of the chokes.
        That&apos;s the meta.
      </p>

      <h2>The house</h2>
      <p>
        outchoke.lol seeds itself at <strong>rank #1</strong> from day one.
        Every other project starts at zero. Dethroning the house is the whole game.
        The house does not pump back. Probably.
      </p>

      <h2>How ranking works</h2>
      <ul>
        <li><strong>Rank</strong> = total power pumped, all-time, live.</li>
        <li><strong>Pumps</strong> spend POWER — the site credit you top up once through Polar in fixed sizes (or claim 25 free). Top-ups are real spending; treat every refill like a serious purchase.</li>
        <li><strong>Chokes</strong> drain a project&apos;s OUTCHOKE POWER — captcha-gated, escorted visit, 30s cooldown. Nothing is free.</li>
        <li><strong>Outchoke power rating</strong> = power pumped ÷ chokes taken. Pumps charge it up; chokes drain it down. Watch the candles bleed magenta.</li>
        <li><strong>The OUTCHOKE INDEX</strong> rolls that ratio across every project — one number for the whole wave&apos;s efficiency. Bragging rights, nothing more.</li>
      </ul>

      <h2>Identity &amp; receipts</h2>
      <p>
        Pumping, choking and listing all start with <strong>sign in with x</strong>.
        What the public sees stays your call: every action displays as{" "}
        <strong>anon by default</strong>, or fronts your @handle + avatar if you
        flip the switch. Either way the action lands on a permanent receipt page —
        timestamped, quote attached, tamper-proof by design.
      </p>

      <h2>The fine print</h2>
      <p>
        This is an experiment and entertainment, not an investment. No financial
        decision is encouraged here; if you participate, spend responsibly and only
        what you can lose entirely. Every pump is a final entry paid in non-refundable site credit; power
        buys exactly what the{" "}
        <Link href="/how-it-works" className="text-primary underline">how it works</Link>{" "}
        page says they buy. 18+.
      </p>
    </LegalPage>
  );
}
