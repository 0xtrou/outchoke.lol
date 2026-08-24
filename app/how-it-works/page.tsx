import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TIERS } from "@/lib/tiers";
import { TIER_PERKS } from "@/lib/tier-perks";

export const metadata: Metadata = {
  title: "How it works — voting, tiers, effects, metrics",
  description:
    "Exactly what a vote buys on OUTDOOR.LOL: tiers from $1 to $500, live effects, $/tap candles, the outdoor index, embeds and affiliate flow.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTDOOR.LOL works",
    description: "vote with usd. watch it rank. exactly what you get.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image" },
};

export default function HowItWorksPage() {
  return (
    <LegalPage title="How it works" emoji="⚙️">
      <h2>1. Pick a project</h2>
      <p>
        Scroll the feed. Every card is one .lol project with its live totals,
        views, engagements and its own <strong>$-per-tap candle chart</strong>.
        Every card is its own URL — share it straight from the share button.
      </p>

      <h2>2. Pick a tier and pay once</h2>
      <p>
        Hit PUMP IT. Six tiers, one-time payments through Polar (we never see
        your card). The full price is the tier price — no subscriptions, no
        hidden fees:
      </p>
      <ul>
        {TIERS.map((t) => (
          <li key={t.key}>
            <strong>
              {t.emoji} {t.label} ${t.amount}
            </strong>{" "}
            — {TIER_PERKS[t.key]}
          </li>
        ))}
      </ul>

      <h2>3. What lands, exactly</h2>
      <ul>
        <li>✅ +$X added to that project&apos;s public total and rank — instantly, live for everyone</li>
        <li>✅ a one-time on-stream animation (🔥 bursts → full 🐋 whale takeover at $500)</li>
        <li>✅ your optional handle on the live ticker and activity feed</li>
        <li>✅ the $/tap candle moves — votes pump it up, taps grind it down</li>
        <li>❌ nothing else. no equity, tokens, prizes, or refunds — it&apos;s a donation to a leaderboard</li>
      </ul>

      <h2>4. The charts</h2>
      <p>
        Every project trades at <strong>$ per tap</strong> = total USD voted ÷ total
        taps. Votes push the price up; tap hype pushes it down. Real candles,
        both directions. The <strong>OUTDOOR INDEX</strong> (on the ranks page)
        aggregates the whole wave into one system-wide efficiency price. Every
        chart goes fullscreen — hit the ⛶ button.
      </p>

      <h2>5. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — feed impressions + project page loads</li>
        <li><strong>Engagements</strong> — taps + votes + outbound link clicks + gift-sheet opens</li>
        <li><strong>Taps</strong> — free hype, unlimited (rate-limited, obviously)</li>
        <li><strong>Referred $</strong> — money voted by visitors who arrived via a project&apos;s ?ref= link</li>
      </ul>

      <h2>6. Founders: embeds + affiliate</h2>
      <p>
        Every project page has a copy-paste <strong>embed badge</strong> (live rank
        SVG + backlink) and an affiliate flow: link to{" "}
        <code className="rounded bg-muted/60 px-1">outdoor.lol/?ref=yourapp.lol</code>{" "}
        and money voted by your visitors credits your{" "}
        <strong>🤝 referred $</strong> on the board. Details on any{" "}
        <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>
    </LegalPage>
  );
}
