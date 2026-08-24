import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TIERS } from "@/lib/tiers";
import { TIER_PERKS } from "@/lib/tier-perks";

export const metadata: Metadata = {
  title: "How it works — voting, choking, tiers, effects, metrics",
  description:
    "Exactly what happens on OUTCHOKE.LOL: pump with usd, choke with consequences, $/choke candles, the outchoke index, embeds and affiliate flow.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "vote with usd. choke with honor. exactly what you get.",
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
        views, engagements and its own <strong>$-per-choke candle chart</strong>.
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
        <li>✅ the $/choke candle moves — votes pump it up, chokes drag it down</li>
        <li>❌ nothing else. no equity, tokens, prizes, or refunds — it&apos;s a donation to a leaderboard</li>
      </ul>

      <h2>4. 🫳 CHOKE — the dark art of pushing back</h2>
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
        <li>🤖 <strong>solve a captcha</strong> — prove you have hands, not a bot farm</li>
        <li>✅ <strong>confirm</strong> you accept the consequences. no takebacks</li>
        <li>🚪 <strong>visit their site</strong> — you get escorted there. they get the traffic. you both win the engagement war</li>
        <li>🔄 <strong>the app reloads</strong> — you re-enter the arena and see the damage</li>
        <li>⏳ <strong>30s cooldown, same IP</strong> — one hand, one choke. no machine-gunning</li>
      </ul>
      <p>
        One choke is one clean shot. Choke with intention. Choke with honor.
        And remember: every choke you land still sends them a visitor —
        you&apos;re fighting them and feeding them at the same time. That&apos;s
        not a bug, that&apos;s diplomacy. 🤝
      </p>

      <h2>5. The charts</h2>
      <p>
        Every project trades at <strong>$ per choke</strong> = total USD voted ÷ total
        chokes. Votes push the price up; chokes drag it down. Real candles,
        both directions — pump green, choke magenta. The <strong>OUTCHOKE
        INDEX</strong> aggregates the whole wave into one system-wide
        efficiency price. Every chart goes fullscreen — hit the ⛶ button.
      </p>

      <h2>6. Metrics</h2>
      <ul>
        <li><strong>Views</strong> — feed impressions + project page loads</li>
        <li><strong>Engagements</strong> — chokes + votes + outbound link clicks + gift-sheet opens</li>
        <li><strong>Chokes</strong> — captcha-gated pressure, 30s cooldown per IP</li>
        <li><strong>Referred $</strong> — money voted by visitors who arrived via a project&apos;s ?ref= link</li>
      </ul>

      <h2>7. Founders: embeds + affiliate</h2>
      <p>
        Every project page has a copy-paste <strong>embed badge</strong> (live rank
        SVG + backlink) and an affiliate flow: link to{" "}
        <code className="rounded bg-muted/60 px-1">outchoke.lol/?ref=yourapp.lol</code>{" "}
        and money voted by your visitors credits your{" "}
        <strong>🤝 referred $</strong> on the board. Details on any{" "}
        <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>
    </LegalPage>
  );
}
