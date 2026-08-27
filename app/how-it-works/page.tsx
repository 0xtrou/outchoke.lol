import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TierGlyph } from "@/components/IconGlyph";
import { BANDS, SIGNUP_CLAIM_POWER, STORAGE_PER_POWER, fmtInt } from "@/lib/power";

export const metadata: Metadata = {
  title: "How it works — credits, pumps, chokes, metrics",
  description:
    "How the OUTCHOKE.LOL experiment works end to end: fixed-size credit packs, supporting or challenging community submissions, public records, decorative charts and embed badges. The binding rules live in our terms.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "pick a submission. support it or challenge it. watch the board move.",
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
      <h2>Scope of this page</h2>
      <p>
        This is a plain-language tour of the product&apos;s features. It does not
        restate the rules — every binding commitment lives in the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link>, the{" "}
        <Link href="/privacy" className="text-primary underline">privacy policy</Link>{" "}
        and the <Link href="/disclaimer" className="text-primary underline">disclaimer</Link>,
        which govern wherever their wording and this page could ever be read differently.
      </p>

      <h2>1. Pick a submission</h2>
      <p>
        Scroll the feed. Every card is one project with its live totals,
        views, engagements and its own <strong>outchoke power candle chart</strong>.
        Every card has its own address — share it straight from the share button.
      </p>

      <h2>2. Credit first, action second</h2>
      <p>
        Everything runs on the site&apos;s single spendable credit (shown as{" "}
        <strong>power</strong> in the interface). First, identity: sign in with x —
        every action rides on a real account (your display stays anonymous unless you
        say otherwise). New accounts get a one-time welcome claim of{" "}
        <strong>{SIGNUP_CLAIM_POWER} free units</strong>; claim it whenever you like,
        it never expires and never auto-spends.
      </p>
      <p>
        Top up any time through Polar (we never see your card) — six fixed sizes,
        one-time purchases, no subscriptions. Your balance lives in your{" "}
        <Link href="/console" className="text-primary underline">console</Link>: every
        top-up, grant and spend is listed there, each with a printable formal receipt
        (paid purchases link straight to Polar&apos;s own invoice).
      </p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-card/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="px-3 py-2 font-black">size</th>
              <th className="px-3 py-2 text-right font-black">price (usd)</th>
              <th className="px-3 py-2 text-right font-black">credit</th>
              <th className="px-3 py-2 font-black">effect when spent here</th>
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
        purchasing terms (finality, closure, taxes) are set out in the terms.
      </p>

      <h2>3. What lands, exactly</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur credit leaves ur wallet instantly and hits that project&apos;s public total and rank in the same moment — no redirects, no waiting, live for everyone</span></li>
        <li>a one-time on-stream animation (sparks at small sizes → full whale takeover at the biggest)</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur quote + stars on a public record everyone can visit — the quote comes off our curated deck (u never type it), and ur @handle + avatar front it ONLY if u flip the switch; anon is the default</span></li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>the power candle moves — more support charges it up, challenges drain it down</span></li>
        <li>nothing else. no equity, tokens, prizes, payouts or refunds — a spend is exactly what the terms describe: a final entry on the board</li>
      </ul>

      <h2>4. Challenges — the counterweight</h2>
      <p>
        Every ranked board needs a downvote with teeth. A <strong>challenge</strong>{" "}
        drains part of a project&apos;s stored influence the same way a pump adds it.
        The candles run magenta while that side of the story shows.
      </p>
      <p>
        Challenges are deliberately harder than support — the friction is the feature:
      </p>
      <ul>
        <li><strong>sign in with x</strong> — every challenge carries a real account behind it</li>
        <li><strong>a human-verification step</strong> keeps automated traffic off the board</li>
        <li><strong>a deliberate confirmation</strong> before anything happens</li>
        <li><strong>a detour through the target itself</strong> — the app sends you there first, so even a challenge sends real attention to the site it questions, then returns u here</li>
        <li><strong>fair-use pacing</strong> applies automatically between actions</li>
      </ul>
      <p>
        One action, one deliberate step at a time. Support and challenge exist together
        so the board reflects conviction from both sides — attention flows to targets
        either way. Misuse of any of this (harassment, automation, coordinated campaigns)
        is prohibited conduct under the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link> and enforced
        at our discretion.
      </p>

      <h2>5. The charts</h2>
      <p>
        Every project carries a fun <strong>outchoke power</strong> rating =
        credit supported into it ÷ challenges taken. Candles run
        both directions — support green, challenge magenta. The <strong>OUTCHOKE
        INDEX</strong> aggregates the whole wave into one system-wide
        efficiency number. Every chart goes fullscreen — hit the expand button.
      </p>
      <p>
        <strong>
          To be crystal clear: these candles are decoration for fun. They are not
          market data, nothing is being traded, and there is nothing to buy or
          sell — each one only shows support history and challenge pressure. Credit
          itself has no cash value anywhere else.
        </strong>
      </p>

      <h2>6. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — project page loads (feed and details pages)</li>
        <li><strong>Engagements</strong> — challenges + supports + outbound link clicks</li>
        <li><strong>Challenges</strong> — identity-gated and bot-checked, paced for fairness</li>
      </ul>

      <h2>7. Founders: embeds</h2>
      <p>
        Every project page has a copy-paste <strong>embed badge</strong> — live rank
        SVG with an attribution link baked in. Drop it in your README or site footer
        and your rank advertises itself. Details on any{" "}
        <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>

      <h2>8. Own a listing?</h2>
      <p>
        Submissions require signing in with X — same identity model as everything else.
        Listed something and want the name, tagline or logo corrected? Hit{" "}
        <strong>&ldquo;dm @_trou3 to edit this listing&rdquo;</strong> on the project&apos;s
        details page: it opens a prefilled X DM with your request.
      </p>

      <h2>9. The consent gate</h2>
      <p>
        Your first visit shows a consent dialog summarizing all three documents above.
        Accept — confirming you&apos;re 18+ and legally eligible — and you get the
        full arena. Decline, and the app goes read-only:
        the board keeps working, but pay, act and sign-in stay hidden
        on that device. Payments themselves are 18+ only.
      </p>
    </LegalPage>
  );
}
