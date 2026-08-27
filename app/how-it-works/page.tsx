import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TierGlyph } from "@/components/IconGlyph";
import { TIERS } from "@/lib/tiers";
import { TIER_PERKS } from "@/lib/tier-perks";

export const metadata: Metadata = {
  title: "How it works — pumping, choking, perks, effects, metrics",
  description:
    "Exactly what happens on OUTCHOKE.LOL: send a pump, choke with consequences, outchoke power candles, the outchoke index and embeds.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "send a pump. choke with honor. exactly what you get.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image" },
};

export default function HowItWorksPage() {
  return (
    <LegalPage title="How it works" icon={Settings}>
      <h2>1. Pick a project</h2>
      <p>
        Scroll the feed. Every card is one product with its live totals,
        views, engagements and its own <strong>outchoke power candle chart</strong>.
        Every card is its own URL — share it straight from the share button.
      </p>

      <h2>2. Pick a perk and pay once</h2>
      <p>
        Hit PUMP IT. First, the identity gate: <strong>sign in with x</strong> — every
        pump rides on a real account (your display stays anon unless you say otherwise).
        Then six perks, one-time payments through Polar (we never see your card). This is
        real spending from your own funds — the amount shown at checkout is everything, no
        subscriptions, no hidden fees. Spend only what you would not miss.
      </p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-card/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="px-3 py-2 font-black">perk</th>
              <th className="px-3 py-2 text-right font-black">amount (one-time)</th>
              <th className="px-3 py-2 font-black">what it does</th>
            </tr>
          </thead>
          <tbody>
            {TIERS.map((t) => (
              <tr key={t.key} className="border-b border-border/40 last:border-0">
                <td className="px-3 py-2.5 font-bold">
                  <TierGlyph tier={t.key} aria-hidden className="mr-1 inline size-4 align-[-2px]" />{" "}
                  {t.label}
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                  {t.amount}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{TIER_PERKS[t.key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground/70">
        amounts are single payments in account currency — the checkout screen shows yours before u confirm.
      </p>

      <h2>3. What lands, exactly</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur perk&apos;s amount hits that project&apos;s public total and rank the second ur payment confirms — live for everyone</span></li>
        <li>a one-time on-stream animation (sparks at small perks → full whale takeover at WHALE)</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur quote + stars on a permanent public receipt — the quote comes off our lore deck (u never type it), and ur @handle + avatar front it ONLY if u flip the switch; anon is the default</span></li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>the power candle moves — more pumps charge it up, chokes drain it down</span></li>
        <li>nothing else. no equity, tokens, prizes, or refunds — it&apos;s a pump: a final donation to a leaderboard</li>
      </ul>

      <h2>4. CHOKE — the dark art of pushing back</h2>
      <p>
        Think a project is overrated? Running on vibes and cope? <strong>CHOKE
        it.</strong> Choke is esports slang for crumbling when the win is right
        there — here you&apos;re the pressure doing it to them. A choke drags
        drains their <strong>OUTCHOKE POWER</strong> — same effort, more weight on
        the bar. The candles bleed magenta. Beautiful.
      </p>
      <p>
        But war has rules. Every choke costs you something — that&apos;s the
        deal, and it&apos;s fair:
      </p>
      <ul>
        <li><strong>sign in with x</strong> — every choke rides on a real identity, no drive-bys</li>
        <li><strong>solve a captcha</strong> — prove you have hands, not a bot farm</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span><strong>confirm</strong> you accept the consequences. no takebacks</span></li>
        <li><strong>visit their site</strong> — you get escorted there. they get the traffic. you both win the engagement war</li>
        <li><strong>the app reloads</strong> — you re-enter the arena and see the damage</li>
        <li><strong>30s cooldown, same IP</strong> — one hand, one choke. no machine-gunning</li>
      </ul>
      <p>
        One choke is one clean shot. Choke with intention. Choke with honor.
        And remember: every choke you land still sends them a visitor —
        you&apos;re fighting them and feeding them at the same time. That&apos;s
        not a bug, that&apos;s diplomacy. That&apos;s how you{" "}
        <strong>outchoke</strong> somebody.
      </p>

      <h2>5. The charts</h2>
      <p>
        Every project carries a fun <strong>outchoke power</strong> number = total
        amount pumped ÷ total chokes. Pumps charge it up; chokes drain it. Candles run
        both directions — pump green, choke magenta. The <strong>OUTCHOKE
        INDEX</strong> aggregates the whole wave into one system-wide
        efficiency number. Every chart goes fullscreen — hit the expand button.
      </p>
      <p>
        <strong>
          To be crystal clear: these candles are decoration for fun. They are not
          market data, nothing is being traded, and there is nothing to buy or
          sell — each one only shows pump history and choke pressure.
        </strong>
      </p>

      <h2>6. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — project page loads (feed and details pages)</li>
        <li><strong>Engagements</strong> — chokes + pumps + outbound link clicks</li>
        <li><strong>Chokes</strong> — captcha-gated pressure, 30s cooldown per IP</li>
      </ul>

      <h2>7. Founders: embeds</h2>
      <p>
        Every project page has a copy-paste <strong>embed badge</strong> — live rank
        SVG with a backlink baked in. Drop it in your README or site footer and your
        rank advertises itself. Details on any{" "}
        <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>

      <h2>8. Own a listing?</h2>
      <p>
        Submissions require signing in with X — same identity that fronts your chokes.
        Listed something and want the name, tagline or logo corrected? Hit{" "}
        <strong>&ldquo;dm @_trou3 to edit this listing&rdquo;</strong> on the project&apos;s
        details page: it opens a prefilled X DM with your request.
      </p>

      <h2>9. The consent gate</h2>
      <p>
        Your first visit shows a consent dialog covering the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link>,{" "}
        <Link href="/privacy" className="text-primary underline">privacy policy</Link>{" "}
        and <Link href="/disclaimer" className="text-primary underline">disclaimer</Link>.
        Accept — confirming you&apos;re 18+ and legally eligible — and you get the
        full arena. Decline, and the app goes read-only:
        the board keeps working, but pay, choke, submit and X sign-in stay hidden
        on that device. Payments themselves are 18+ only.
      </p>
    </LegalPage>
  );
}
