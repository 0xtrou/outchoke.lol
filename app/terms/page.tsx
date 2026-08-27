import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "OUTCHOKE.LOL terms: an internet experiment, not a trading platform. POWER credits are final, non-refundable and hold no cash value. You are financially responsible for your own actions.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" icon={ScrollText}>
      <h2>1. What this is</h2>
      <p>
        OUTCHOKE.LOL (&quot;we&quot;, &quot;the house&quot;) is an internet experiment and
        entertainment leaderboard that ranks websites by voluntary pumps. It is a
        joke that accepts money — nothing more.
      </p>
      <p>
        <strong>
          OUTCHOKE.LOL is not a trading platform, exchange, brokerage, marketplace,
          investment product, savings product, or gambling service.
        </strong>{" "}
        There is no asset of any kind here: nothing to buy, sell, trade, hold,
        withdraw, or redeem. No market exists on this site and none can be created
        from it. By using the site or sending a payment, you accept these terms in
        full.
      </p>

      <h2>2. Every payment buys POWER; every pump spends it</h2>
      <ul>
        <li>
          Payments on this site buy one thing: <strong>POWER</strong>, a prepaid
          site credit for an entertainment experiment. POWER does one thing: when
          you spend it on a pump, your chosen project&apos;s number on a public
          novelty leaderboard goes up.
        </li>
        <li>
          <strong>POWER is a closed-loop credit.</strong> It has no cash value, cannot be
          redeemed, sold, transferred, traded or withdrawn anywhere — it exists only on
          OUTCHOKE.LOL and only for pumping. Top-up payments are pooled solely to operate
          the experiment — hosting, payment processing, and keeping the joke alive.
        </li>
        <li>
          Free accounts may claim a small one-time welcome grant of POWER (25) at any time;
          grants carry the same zero cash value as purchased power.
        </li>
        <li>
          If you cannot afford to lose the entire amount with zero expectation of
          getting anything back, do not top up. That is the honest summary of this
          whole document.
        </li>
      </ul>

      <h2>3. The flow — exactly what you get</h2>
      <p>
        From top-up to pumped board entry, here is the entire transaction, step by step,
        with nothing left out:
      </p>
      <ul>
        <li>
          <strong>You sign in with X first.</strong> Every pump rides on a real identity —
          this is what makes receipts verifiable and keeps the fights clean. Signing in
          shares only your public X profile (handle, account id, avatar); we never see
          passwords and we keep no access tokens.
        </li>
        <li>
          <strong>You top up POWER in fixed sizes.</strong> The price shown at checkout is
          the full amount you pay, one time. There are no recurring charges, no
          subscriptions, no hidden fees. Credit lands in your wallet instantly after the
          payment provider confirms. Deposits, grants and balances are private
          account records — public receipts cover pumps, chokes and listings only.
        </li>
        <li>
          <strong>Pumping spends power from that wallet.</strong> You choose any multiple
          of 10 up to your balance and hit send — no redirect, no second charge. Each
          pump debits exactly the power you chose from your balance and nothing else.
        </li>
        <li>
          <strong>You pick a required quote and a star rating.</strong> The quote is
          not typed by you: you pull a pre-written line from our fixed lore deck,
          and the stars are your real user input. Both publish together on your
          public receipt page — that receipt is what you are buying. The lore deck
          is written and screened by us; ratings stay yours, so ratings aimed at
          harassment or other unlawful use may get the receipt moderated and the
          receipt moderated and the power involved reversed without refund.
        </li>
        <li>
          <strong>You pay through Polar (polar.sh)</strong>, our merchant of record. Polar
          processes your card and your payment details — we never see, store, or touch
          your card information.
        </li>
        <li>
          <strong>The moment you confirm a pump</strong>, your chosen project&apos;s
          total on the leaderboard increases by the exact power you spent, displayed
          publicly. Ranking is by total power pumped; a higher total means a higher rank.
        </li>
        <li>
          <strong>You receive all of the following and nothing more:</strong>
          <ul>
            <li>the exact power you spent added to that project&apos;s public total and rank;</li>
            <li>a one-time on-stream animation (icon effects) visible to live viewers;</li>
            <li>your chosen quote and rating published on a permanent public receipt page;</li>
            <li>
              your identity on that receipt <strong>only if you opt in</strong>: by default
              every pump shows as anonymous — flip the &quot;show me&quot; switch before
              sending and your @handle and avatar ride the feed and the receipt instead;
            </li>
            <li>an instant confirmation with its receipt link once the pump lands.</li>
          </ul>
        </li>
        <li>
          <strong>You do NOT receive:</strong> ownership, equity, tokens, credits,
          digital assets, securities, advertising rights of any contractual kind,
          prizes, payouts, refunds, or any financial return whatsoever. A pump is a
          final spend of a prepaid entertainment credit that moves a number on a
          novelty leaderboard. That is the whole product.
        </li>
      </ul>

      <h2>4. The charts are toys</h2>
      <p>
        All charts, candles, tickers, and price-looking graphics on this site are{" "}
        <strong>
          decorative entertainment generated from pump history
        </strong>
        . They are not market data. They show no bid, ask, spread, order book, or
        liquidity. There is no price discovery because there is no price. Nothing
        displayed can be bought, sold, shorted, or traded anywhere, by anyone, ever.
        Any resemblance to a financial chart is the joke working as intended.
      </p>

      <h2>5. No refunds — power included</h2>
      <p>
        All payments are final and non-refundable. POWER is a prepaid credit:
        purchases cannot be reversed, undone, or transferred — including in cases of
        typo, regret, rage, or &quot;I thought this was an investment&quot;. Spent power
        moves the board instantly and cannot be recalled, so disputed packs whose power
        has been spent cannot be unwound. Claiming a dispute or chargeback voids the
        remaining power balance on the account used. Power never expires though — an
        unspent balance is yours forever, in the arena only. If a payment was charged but
        the credit never landed due to a technical failure on our side, contact us and we
        will grant the credit or, at our sole discretion, arrange a correction with Polar.
        This is the only exception.
      </p>
      <p>
        Nothing in these terms limits rights that cannot be waived under mandatory law
        — statutory consumer rights, card-network dispute rights (chargebacks), or
        claims for fraud, duplicate charges, or non-delivery always survive.
        Disputes or chargeback questions: dm <strong>@_trou3</strong> on x.
      </p>

      <h2>6. You are financially responsible for your actions</h2>
      <p>
        This is an internet experiment: <strong>no financial decision is ever
        encouraged, recommended, or solicited here</strong> — including the decision to
        pump. By making a payment you expressly consent to the following: you are acting of
        your own free will, on your own judgment, with your own money; you understand
        power is a closed-loop credit with zero expectation of return; and you accept{" "}
        <strong>
          full and sole financial responsibility for your decision to spend
        </strong>
        . To the fullest extent permitted by applicable law, we accept no liability for
        any damages or losses of any kind — direct, indirect, incidental,
        consequential, financial, emotional, or inherited — arising from money you
        choose to spend here. Spend responsibly, and only what you are fully willing
        to part with. Where applicable law grants you non-waivable consumer
        protections, those protections remain yours — these terms never pretend
        otherwise.
      </p>

      <h2>7. Consent gate &amp; declining</h2>
      <p>
        Your first visit shows a consent dialog linking these terms, the privacy
        policy, and the disclaimer.
      </p>
      <ul>
        <li>
          <strong>If you accept</strong>, you declare and confirm that you are at
          least 18 years old, that you are legally eligible to use this platform
          under the laws that apply to you, and that you accept every part of these
          terms, the privacy policy, and the disclaimer. You get the full arena:
          feed, charts, pumps, chokes, and every money feature.
        </li>
        <li>
          <strong>If you decline</strong>, the app switches to read-only mode: you keep
          full browse access to the leaderboard and every public page, but all paying,
          choking, submitting, and X sign-in stay disabled on that device.
        </li>
      </ul>

      <h2>8. Conduct</h2>
      <ul>
        <li>You must be at least 18 years old to make a payment.</li>
        <li>
          Pumps, chokes, and submissions all require you to be signed in with your X
          account — no anonymous actions at the gate. Display anonymity stays yours:
          every action defaults to anon unless you flip it public. One identity, clean fights.
        </li>
        <li>No illegal content, impersonation, or abuse of the submission system.</li>
        <li>
          We may remove projects or void remaining power balances (without refund) that violate these
          terms, and rate-limit or ban abusive traffic.
        </li>
      </ul>

      <h2>9. Report content &amp; takedowns</h2>
      <p>
        Receipt quotes are pulled from our fixed lore deck — the lines are written
        and pre-screened by us, so no receipt text is user-authored speech. What
        remains yours on a receipt is the star rating and the display choice, and we
        still act fast on any abuse of it: coordinated rating attacks, harassment
        through public display, impersonation, illegal material. DM
        <strong> @_trou3</strong> on x with the receipt URL; unlawful content comes down and
        repeat abusers lose sign-in privileges. Site owners can request removal of
        listings or chokes targeting their domain through the same channel.
      </p>

      <h2>10. Submissions and embeds — public info, zero accuracy liability</h2>
      <p>
        Submitting a project requires signing in with X and grants us permission to display
        its name, domain, and public stats on the leaderboard. To build a listing we may read{" "}
        <strong>publicly available information only</strong> from the submitted
        domain (page title, meta description, favicon). We never access private,
        authenticated, or paywalled content.
      </p>
      <p>
        <strong>
          Binding declaration: all project information on this site originates
          from voluntary third-party submissions. We act as a passive host of
          that data. We do not verify, warrant, or continuously monitor the
          accuracy, truthfulness, completeness, legality, or ownership of any
          submission, and we accept no liability whatsoever for any error in,
          misrepresentation in, or consequence of relying on user-submitted
          content.
        </strong>{" "}
        Anyone relying on a listing does so at their own risk. Claims of
        inaccurate or infringing submissions may be sent to us; removal is at our
        sole discretion and not guaranteed.
      </p>
      <p>
        Embed badges and links are provided as-is; we give no performance guarantee
        of any kind.
      </p>

      <h2>11. Availability &amp; changes</h2>
      <p>
        The service is provided &quot;as is&quot; and &quot;as available&quot;, with no
        warranty of uptime, persistence, or data retention. We may change these terms,
        sizes, mechanics, or shut the whole thing down at any time. Continued use after
        changes means acceptance.
      </p>
    </LegalPage>
  );
}
