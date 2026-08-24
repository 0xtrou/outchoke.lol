import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "OUTCHOKE.LOL terms: votes are non-refundable donations to an entertainment experiment. Exactly what a purchase gets you.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" emoji="📜">
      <h2>1. What this is</h2>
      <p>
        OUTCHOKE.LOL (&quot;we&quot;, &quot;the house&quot;) is an internet experiment and
        entertainment leaderboard that ranks websites ending in .lol by voluntary
        contributions. It is a joke that accepts money. By using the site or sending a
        payment, you accept these terms in full.
      </p>

      <h2>2. The payment flow — exactly what you get</h2>
      <p>
        When you buy a &quot;vote&quot;, here is the entire transaction, step by step, with
        nothing left out:
      </p>
      <ul>
        <li>
          <strong>You choose a project and a tier</strong> ($1 SPICE, $3 FIRE, $10 ICE, $25
          MOON, $100 KING, $500 WHALE). The price shown is the full amount you pay. There
          are no recurring charges, no subscriptions, no hidden fees.
        </li>
        <li>
          <strong>You pay through Polar (polar.sh)</strong>, our merchant of record. Polar
          processes your card and your payment details — we never see, store, or touch
          your card information.
        </li>
        <li>
          <strong>After payment succeeds, and only then</strong>, your chosen project&apos;s
          total on the leaderboard increases by the exact tier amount, displayed
          publicly (e.g. $25.00). Ranking is by total USD contributed; a higher total
          means a higher rank.
        </li>
        <li>
          <strong>You receive all of the following and nothing more:</strong>
          <ul>
            <li>the tier amount added to that project&apos;s public total and rank;</li>
            <li>a one-time on-stream animation (emoji effects) visible to live viewers;</li>
            <li>your optional public handle (e.g. &quot;anon&quot;) shown next to the vote in
              the live activity feed;</li>
            <li>a confirmation on the success page once the vote is credited.</li>
          </ul>
        </li>
        <li>
          <strong>You do NOT receive:</strong> ownership, equity, tokens, credits,
          digital assets, advertising rights of any contractual kind, prizes, payouts,
          refunds, or any financial return whatsoever. A vote is a donation that moves a
          number on a novelty leaderboard. That is the whole product.
        </li>
      </ul>

      <h2>3. No refunds</h2>
      <p>
        All payments are final and non-refundable. Votes are credited instantly by
        automated webhook and cannot be reversed, undone, or transferred — including in
        cases of typo, regret, rage, or &quot;I thought this was an investment&quot;. If
        a payment was charged but never credited due to a technical failure on our side,
        contact us and we will credit the vote or, at our sole discretion, arrange a
        correction with Polar. This is the only exception.
      </p>

      <h2>4. No financial responsibility</h2>
      <p>
        OUTCHOKE.LOL is not an investment, gambling, a lottery, a savings product, or
        financial advice of any kind. Nothing on this site creates any expectation of
        monetary return. We accept no responsibility or liability for any financial
        loss, direct or indirect, arising from money you choose to spend here. Spend
        only what you are fully willing to part with.
      </p>

      <h2>5. Conduct</h2>
      <ul>
        <li>You must be at least 18 years old to make a payment.</li>
        <li>No illegal content, impersonation, or abuse of the submit/affiliate systems.</li>
        <li>
          We may remove projects or reverse credits (without refund) that violate these
          terms, and rate-limit or ban abusive traffic.
        </li>
      </ul>

      <h2>6. Submissions, embeds and backlinks</h2>
      <p>
        Submitting a project grants us permission to display its name, domain, and
        public stats on the leaderboard. Embed badges and links are provided as-is; we
        give no SEO guarantee or referral-performance guarantee of any kind.
      </p>

      <h2>7. Availability &amp; changes</h2>
      <p>
        The service is provided &quot;as is&quot; and &quot;as available&quot;, with no
        warranty of uptime, persistence, or data retention. We may change these terms,
        tiers, mechanics, or shut the whole thing down at any time. Continued use after
        changes means acceptance.
      </p>
    </LegalPage>
  );
}
