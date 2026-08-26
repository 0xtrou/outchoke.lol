import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TierGlyph } from "@/components/IconGlyph";
import { TIERS } from "@/lib/tiers";
import { TIER_PERKS } from "@/lib/tier-perks";

export const metadata: Metadata = {
  title: "How it works — pumping, choking, tiers, effects, metrics",
  description:
    "Exactly what happens on OUTCHOKE.LOL: send a pump, choke with consequences, $/choke candles, the outchoke index, embeds and affiliate flow.",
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
        views, engagements and its own <strong>$-per-choke candle chart</strong>.
        Every card is its own URL — share it straight from the share button.
      </p>

      <h2>2. Pick a tier and pay once</h2>
      <p>
        Hit PUMP IT. First, the identity gate: <strong>sign in with x</strong> — every
        pump rides on a real account (your display stays anon unless you say otherwise).
        Then six tiers, one-time payments through Polar (we never see your card). The
        full price is the tier price — no subscriptions, no hidden fees:
      </p>
      <ul>
        {TIERS.map((t) => (
          <li key={t.key}>
            <strong>
              <TierGlyph tier={t.key} aria-hidden className="mr-1 inline size-4 align-[-2px]" /> {t.label} ${t.amount}
            </strong>{" "}
            — {TIER_PERKS[t.key]}
          </li>
        ))}
      </ul>

      <h2>3. What lands, exactly</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>+$X added to that project&apos;s public total and rank — instantly, live for everyone</span></li>
        <li>a one-time on-stream animation (sparks at low tiers → full whale takeover at $500)</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>ur message + stars on a permanent public receipt — fronted by ur @handle + avatar ONLY if u flip the switch; anon is the default</span></li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>the $/choke candle moves — more pumps push it up, chokes drag it down</span></li>
        <li>nothing else. no equity, tokens, prizes, or refunds — it&apos;s a pump: a final donation to a leaderboard</li>
      </ul>

      <h2>4. CHOKE — the dark art of pushing back</h2>
      <p>
        Think a project is overrated? Running on vibes and cope? <strong>CHOKE
        it.</strong> A choke drags their <strong>$ per choke DOWN</strong> —
        same effort, more weight on the bar. The candles bleed magenta.
        Beautiful.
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
        not a bug, that&apos;s diplomacy.
      </p>

      <h2>5. The charts</h2>
      <p>
        Every project carries a fun <strong>$ per choke</strong> number = total USD
        pumped ÷ total chokes. Pumps push it up; chokes drag it down. Candles run
        both directions — pump green, choke magenta. The <strong>OUTCHOKE
        INDEX</strong> aggregates the whole wave into one system-wide
        efficiency number. Every chart goes fullscreen — hit the expand button.
      </p>
      <p>
        <strong>
          To be crystal clear: these charts are decoration for fun. They are not
          market data, nothing is being traded, and there is nothing to buy or
          sell — a candle only shows pump history.
        </strong>
      </p>

      <h2>6. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — project page loads (feed and details pages)</li>
        <li><strong>Engagements</strong> — chokes + pumps + outbound link clicks + gift-sheet opens</li>
        <li><strong>Chokes</strong> — captcha-gated pressure, 30s cooldown per IP</li>
        <li><strong>Referred $</strong> — money pumped by visitors who arrived via a project&apos;s ?ref= link</li>
      </ul>

      <h2>7. Founders: embeds + affiliate</h2>
      <p>
        Every project page has a copy-paste <strong>embed badge</strong> (live rank
        SVG + backlink) and an affiliate flow: link to{" "}
        <code className="rounded bg-muted/60 px-1">outchoke.lol/?ref=yourapp.lol</code>{" "}
        and money pumped by your visitors credits your{" "}
        <strong>referred $</strong> on the board. Details on any{" "}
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
        full arena. Decline, and you&apos;re blocked from the arena for good:
        the ranks page stays visible read-only, but no pumping, choking,
        submitting, or any money feature will ever be available on that device.
        Payments themselves are 18+ only.
      </p>
    </LegalPage>
  );
}
