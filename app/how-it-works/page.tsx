import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TierGlyph } from "@/components/IconGlyph";
import { BANDS, SIGNUP_CLAIM_POWER, STORAGE_PER_POWER, fmtInt } from "@/lib/power";

export const metadata: Metadata = {
  title: "How it works — credits, pumps, chokes, metrics",
  description:
    "How the OUTCHOKE.LOL experiment works end to end: fixed-size credit packs, pump ur favorites or challenge the hype — decoration everywhere, market nowhere. The binding rules live in our terms.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "pick a submission. pump it or challenge it. watch the board move.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image" },
};

const BAND_FX: Record<string, string> = {
  spice: "boosts the total · sparks on stream",
  fire: "bigger boost · fire burst",
  ice: "beefy boost · diamond rain",
  moon: "heavy boost · rocket + screen shake",
  king: "massive boost · gold storm + flash",
  whale: "the whole ocean moves · full whale takeover",
};

export default function HowItWorksPage() {
  return (
    <LegalPage title="How it works" icon={Settings}>
      <h2>The deal with this page</h2>
      <p>
        Plain-language tour, degen energy included. What&apos;s <em>fun</em> lives here;
        what&apos;s <em>binding</em> lives in the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link>,{" "}
        <Link href="/privacy" className="text-primary underline">privacy</Link>{" "}
        and <Link href="/disclaimer" className="text-primary underline">disclaimer</Link>.
        If the two ever disagree, the suits win — that&apos;s on purpose.
      </p>

      <h2>1. Pick a submission</h2>
      <p>
        Scroll the feed. Every card is one community-submitted website with its live
        totals, views, engagements and its own <strong>power candle chart</strong>.
        Every card has its own address — share straight from the share button and
        watch numbers move in real time.
      </p>

      <h2>2. Credit first, chaos second</h2>
      <p>
        Everything runs on the site&apos;s one spendable fuel (shown as{" "}
        <strong>power</strong> in the interface). First, identity: sign in with x —
        every action rides on a real account (display stays anon unless u say so).
        New accounts get a one-time welcome claim of{" "}
        <strong>{SIGNUP_CLAIM_POWER} free units</strong>: claim whenever, never
        expires, never auto-spends. Free money with no strings besides ours.
      </p>
      <p>
        Top up any time through Polar (we never see ur card) — six fixed sizes,
        one-time purchases, zero subscriptions. Ur whole money story lives in ur{" "}
        <Link href="/console" className="text-primary underline">console</Link>{" "}
        with printable receipts for every move, paid purchases linking straight to
        Polar&apos;s own invoice.
      </p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-card/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="px-3 py-2 font-black">size</th>
              <th className="px-3 py-2 text-right font-black">price (usd)</th>
              <th className="px-3 py-2 text-right font-black">credit</th>
              <th className="px-3 py-2 font-black">screen effects when spent here</th>
            </tr>
          </thead>
          <tbody>
            {BANDS.map((b) => (
              <tr key={b.key} className="border-b border-border/40 last:border-0">
                <td className="px-3 py-2.5 font-bold">
                  <TierGlyph tier={b.key} aria-hidden className="mr-1 inline size-4 align-[-2px]" />{" "}
                  {b.key}
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums">
                  ${fmtInt(b.power / STORAGE_PER_POWER)}
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                  {fmtInt(b.power)}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{BAND_FX[b.key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground/70">
        or pour ur own size — any multiple of 5 up to the cap, straight onto the board.
        what buying means contractually? the terms own that answer, and they mean it.
      </p>

      <h2>3. What lands when u spend</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur credit leaves ur wallet instantly and hits that project&apos;s public total and rank in the same moment — no redirects, no waiting, everyone sees it live. instant gratification, actually instant.</span></li>
        <li>a one-time on-stream animation — sparks at small sizes, all the way up to the full whale taking over ur screen. cinema.</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur quote + stars land on a public record anyone can visit — quotes come off our curated lore deck (u never type one; we know how the internet types), and ur @handle fronts it ONLY if u flip the switch. anonymous is the default. we built it shy for u.</span></li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>the power candle moves — support charges it green, challenges charge it magenta</span></li>
        <li>that&apos;s the whole package. no equity, tokens, prizes, payouts, revenue share, respect from venture capitalists, or refunds — a spend is exactly what the terms call it: a final entry on a giant shared scoreboard.</li>
      </ul>

      <h2>4. Choke — the counterweight</h2>
      <p>
        &ldquo;Choke&rdquo; is esports slang: crumbling right before the win lands.
        Everyone knows a site like that — hyped on monday, quiet by friday, peak
        energy was the announcement tweet. When the board gets too confident,{" "}
        <strong>choke is the gravity button.</strong> It pulls a piece of a
        project&apos;s influence back down while pumps push it up. Candles run
        magenta during an active squeeze. Drama, tastefully applied.
      </p>
      <p>
        The friction is the feature — challenges cost more effort than pumps,
        and each one passes real gates first:
      </p>
      <ul>
        <li><strong>sign in with x</strong> — anonymous drive-bys are what the rest of the internet does; here every action carries a real account</li>
        <li><strong>a human verification step</strong> — keeps bot farms farming somewhere else</li>
        <li><strong>a deliberate confirmation</strong> — the button asks if u meant it, because undoing is not a thing here</li>
        <li><strong>the detour</strong> — before anything lands, the app walks u through the very site being challenged. read that again: even shade ships visitors. internet karma comes standard.</li>
        <li><strong>fair pacing</strong> between actions — yes it applies to u, no we won&apos;t publish how tight it is. limits u can measure are limits u can fight.</li>
      </ul>
      <p>
        One action per moment, on purpose. The design makes sure neither side ever
        wins alone — supporting feeds a site attention, challenging feeds it more.
        Everything extreme about chokes stays inside our arena; conduct rules
        (&ldquo;be funny, not cruel&rdquo;) live in the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link>, and
        enforcement discretion is theirs too.
      </p>

      <h2>5. The charts</h2>
      <p>
        Every project carries a fun <strong>outchoke power</strong> rating =
        credit supported into it ÷ challenges taken. Pumps charge it green,
        challenges pull magenta. The <strong>OUTCHOKE INDEX</strong> rolls the
        whole wave into one system-wide efficiency number, for people who want
        their memes with a denominator. Charts go fullscreen — expand button&apos;s
        right there.
      </p>
      <p>
        <strong>
          To be crystal clear: these candles are decoration for fun. They are not
          market data, nothing is being traded, nothing can be bought or sold
          anywhere else, and no candle anywhere entitles u to anything except bragging
          rights inside this experiment.
        </strong>
      </p>

      <h2>6. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — project page loads across feed + details</li>
        <li><strong>Engagements</strong> — supports + challenges + outbound clicks</li>
        <li><strong>Challenges</strong> — identity-gated, bot-checked, paced for fairness (numbers deliberately off-menu)</li>
      </ul>

      <h2>7. Founders: embed badges</h2>
      <p>
        Every project page hands u a copy-paste <strong>embed badge</strong> — a live
        rank SVG with an attribution link baked in. Drop it in a README or footer and
        let the badge do the bragging. Grab it on any{" "}
        <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>

      <h2>8. Own a listing?</h2>
      <p>
        Submissions ride the same X sign-in as everything else. Listed and the name,
        tagline or logo reads wrong? Hit{" "}
        <strong>&ldquo;dm @_trou3 to edit this listing&rdquo;</strong> on the
        project&apos;s details page — prefilled DM opens, request goes straight to us.
      </p>

      <h2>9. The consent gate</h2>
      <p>
        First visit opens a consent dialog summarizing all three documents. Accept
        (18+, legally eligible) and the full arena unlocks. Decline and the app goes
        read-only — board works, pay/act/sign-in hide on that device. Payments are
        adults-only.
      </p>
    </LegalPage>
  );
}
