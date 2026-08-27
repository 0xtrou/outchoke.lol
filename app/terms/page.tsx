import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "OUTCHOKE.LOL Terms of Service: accounts, POWER credits (purchase, spending, validity), billing through Polar, public receipt rules, prohibited conduct, enforcement and termination.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" icon={ScrollText}>
      <h2>1. Agreement</h2>
      <p>
        These Terms of Service (&quot;Terms&quot;) are a binding agreement between you and
        the operator of OUTCHOKE.LOL (&quot;we&quot;, &quot;us&quot;, &quot;the house&quot;).
        By creating an account, purchasing POWER, or otherwise using the site, you accept
        these Terms in full. If you do not agree, do not use the site.
      </p>
      <p>
        OUTCHOKE.LOL is an entertainment leaderboard: users purchase a prepaid site credit
        called POWER and spend it to promote or deflate the ranking of listed projects.
        Two other documents are part of this agreement and incorporated by reference: the{" "}
        <a href="/privacy" className="text-primary underline">Privacy Policy</a> (what we
        collect, store, and show) and the{" "}
        <a href="/disclaimer" className="text-primary underline">Disclaimer</a> (risk,
        no-advice, and liability language). Read all three — this page sets out the deal;
        those set out its edges.
      </p>

      <h2>2. Eligibility and accounts</h2>
      <ul>
        <li>You must be at least 18 years old and legally permitted to use the site.</li>
        <li>Every action requires signing in with X. One human, one account.</li>
        <li>
          Signing in grants us your public X profile (handle, account id, avatar) only. We
          store no passwords and keep no X access tokens. You are responsible for activity
          on your account and for the device you leave signed in on.
        </li>
        <li>Selling, sharing, or automating accounts is prohibited.</li>
        <li>
          Sessions can be signed out from your device; we may also invalidate sessions,
          revoke sign-ins, or demand fresh verification at any time, including for
          security reasons.
        </li>
      </ul>

      <h2>3. What the service does</h2>
      <p>
        The site ranks submitted projects by POWER spent on them (pumps raise the total)
        and by choke pressure against them. Every pump, choke and listing produces a
        public record; every credit balance is private to its account. Charts,
        tickers and index numbers visualize that activity and nothing more.
      </p>

      <h2>4. POWER — purchase and properties</h2>
      <ul>
        <li>
          POWER is the single spendable unit of the site. You buy it in fixed sizes; the
          price shown at checkout (processed by our merchant of record,{" "}
          <strong>Polar (polar.sh)</strong>) is the entire charge. No subscriptions, no
          recurring billing, no hidden fees.
        </li>
        <li>
          New accounts may claim a one-time promotional grant (25 POWER). Grants are issued
          at no charge, carry the same terms as purchased POWER, and never expire.
        </li>
        <li>
          POWER <strong>never expires</strong>, but it is a closed-loop credit: no cash
          value, not redeemable, not transferable between accounts, not sellable, and not
          withdrawable. Its only function is to be spent on the board.
        </li>
        <li>
          Your balance and full transaction history are private account records visible
          only in your console. Public records are described in §6.
        </li>
        <li>
          Taxes on purchases, where applicable, are handled by Polar as merchant of record
          per its own policies.
        </li>
      </ul>

      <h2>5. Spending POWER — pumps are final</h2>
      <ul>
        <li>
          A pump moves the chosen amount of POWER from your balance onto a project&apos;s
          public total immediately. Spends cannot be paused, recalled, redirected, or
          reversed once confirmed.
        </li>
        <li>
          Large spends ask you to type a confirmation phrase before they go through.
        </li>
        <li>
          Each pump publishes a public receipt (project, power, size band, timestamp,
          required lore-deck quote, star rating). Anonymous display is the default; your
          @handle and avatar appear only if you enable &quot;show me&quot; for that action.
        </li>
        <li>
          You receive exactly what §3–5 describe: the ranking effect, one live animation,
          and the receipt. Nothing else — no equity, tokens, prizes, payouts, ownership,
          advertising rights, or financial return of any kind.
        </li>
      </ul>

      <h2>6. No refunds; disputes void balances</h2>
      <ul>
        <li>
          All POWER purchases are final and non-refundable — including in cases of
          mistake, regret, boredom, changed opinion about a project, or any other
          reason. Because spends settle instantly to a public total, partially spent
          balances cannot be unwound after a payment complaint.
        </li>
        <li>
          <strong>Filing a payment dispute or chargeback voids the remaining POWER balance
          on the account used</strong> and may result in permanent suspension.
        </li>
        <li>
          If a payment succeeded but credit failed to land due to a technical fault we
          confirm on our side, contact us and we will grant the credit (or arrange a
          correction with Polar). Confirmed-fault crediting is the only exception we make
          to finality; it does not create any refund right.
        </li>
        <li>
          Nothing in these Terms limits non-waivable statutory consumer rights, or
          dispute processes offered by your card network, where applicable law provides
          them.
        </li>
      </ul>

      <h2>7. Conduct</h2>
      <ul>
        <li>No fraud, stolen cards, or payments you are not authorized to make.</li>
        <li>No bots, automation, captcha-solving services, or multi-accounting.</li>
        <li>No bulk collection of site content, automated extraction of receipt data,
          or attempts to deanonymize anonymous actors.</li>
        <li>
          No coordinated rating or display abuse, harassment through public records,
          impersonation, illegal content, or attacks on the site&apos;s infrastructure.
        </li>
        <li>Submissions must concern domains you may lawfully point at; no spam listings.</li>
        <li>
          We enforce at our discretion: refusing/moderating receipts, removing listings,
          voiding POWER connected to abuse (without refund), rate-limiting, suspending
          accounts, or holding wallet activity while an abuse matter is assessed.
        </li>
      </ul>

      <h2>8. Content and intellectual property</h2>
      <ul>
        <li>
          The site&apos;s software, brand, and design are ours. Receipt quotes come from
          our pre-written lore deck; star ratings and display choices remain yours.
        </li>
        <li>
          Listings are third-party submissions describing third-party sites; see the{" "}
          <a href="/privacy" className="text-primary underline">Privacy Policy</a>{" "}
          declaration on submission accuracy. Listing owners can request corrections or
          removal via the contact channel below.
        </li>
        <li>
          Public receipts may be embedded or linked anywhere in lawful contexts; that is
          their design. Private
          wallet data must never be published — it was never public, so there is nothing
          to license.
        </li>
      </ul>

      <h2>9. Suspension and termination</h2>
      <ul>
        <li>You may stop using the site or sign out at any time.</li>
        <li>
          We may suspend or terminate access for conduct under §7, legal compliance, or
          operational security. Fraud- or dispute-linked terminations void remaining
          balances; other terminations leave balances intact but non-refundable.
        </li>
        <li>
          We may also modify sizes, mechanics, features, or shut the service down. On
          shutdown, unspent POWER loses its only function along with the arena — that risk
          is inherent to a closed-loop credit and non-refundable.
        </li>
      </ul>

      <h2>10. Disclaimers, liability, governing law</h2>
      <p>
        The service is provided &quot;as is&quot; without warranty of uptime, persistence,
        accuracy, or fitness for any purpose. To the maximum extent permitted by law, our
        aggregate liability to you is limited to the amount you paid us in the thirty (30)
        days before the event giving rise to the claim — which, given §6, is usually zero
        by then. Nothing here excludes liability that cannot be excluded under mandatory
        law. The separate{" "}
        <a href="/disclaimer" className="text-primary underline">Disclaimer</a> expands on
        all of this and forms part of these Terms.
      </p>
      <p>
        These Terms are governed by the laws applicable at the operator&apos;s principal
        place of operation, without prejudice to non-waivable consumer protections where
        you live. Questions, reports, takedowns: dm <strong>@_trou3 on x</strong>.
      </p>

      <h2>11. General terms</h2>
      <ul>
        <li>
          <strong>Entire agreement.</strong> These Terms, the Privacy Policy, and the
          Disclaimer are the complete agreement between you and us. No statement in DMs,
          support replies, social posts, or elsewhere creates any additional promise,
          obligation, or right beyond these documents — no matter who appears to make it.
        </li>
        <li>
          <strong>Changes.</strong> We may update these documents; material changes are
          posted here. Continued use after a change means you accept it. If a change is
          unacceptable to you, stop using the site.
        </li>
        <li>
          <strong>Severability &amp; waiver.</strong> If any provision is found
          unenforceable, the rest stays in force at maximum effect permitted; failing to
          enforce a provision once never waives enforcing it later.
        </li>
        <li>
          <strong>Assignment.</strong> You may not transfer your account or rights. We may
          assign or delegate this agreement and site operations (in whole or part) to a
          successor or service provider.
        </li>
        <li>
          <strong>Headings</strong> exist for navigation only and do not limit any section.
        </li>
        <li>
          <strong>Beyond our control.</strong> We are not liable for failures caused by
          events outside our reasonable control.
        </li>
        <li>
          <strong>Disputes — talk first.</strong> Before any formal action, contact us via
          the handle above with what happened and let us attempt a good-faith resolution
          for at least 30 days. Most problems — failed credits, misread receipts, abuse
          reports — resolve there in a fraction of the time.
        </li>
        <li>
          <strong>Where it gets decided.</strong> Anything not resolved informally goes to
          the competent courts or, where you and we both lawfully agree to arbitrate a
          given matter, individual arbitration — <em>never</em> on a class basis. If
          either of us brings a claim on behalf of a class or group, both parties waive
          that framing to the maximum extent permitted by applicable law. Nothing here
          blocks either side from seeking urgent injunctive relief for intellectual-property
          misuse or security attacks, from using small-claims procedures where available,
          or from exercising non-waivable statutory rights.
        </li>
      </ul>
    </LegalPage>
  );
}
