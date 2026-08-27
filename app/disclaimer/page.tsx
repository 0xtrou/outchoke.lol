import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Disclaimer",
  description:
    "What OUTCHOKE.LOL delivers: a novelty leaderboard ranked by voluntarily spent credits, plus public proof-of-action receipts. As-is entertainment — no trading, no advice, no refunds.",
  alternates: { canonical: "/disclaimer" },
};

export default function DisclaimerPage() {
  return (
    <LegalPage title="Disclaimer" icon={TriangleAlert}>
      <h2>What we deliver</h2>
      <p>
        Exactly three things, all cosmetic: (1) a{" "}
        <strong>novelty leaderboard</strong> whose ordering reflects how much
        credit people have voluntarily spent promoting each listed site;
        (2) a <strong>public receipt</strong> minted for each action so anyone
        can see when a pump, choke or listing happened; (3){" "}
        <strong>decoration</strong> — animations and chart-shaped graphics drawn
        from that same history. That is the entire product. Nothing else is
        offered, promised, warranted, or implied.
      </p>

      <h2>This is an experiment</h2>
      <p>
        OUTCHOKE.LOL is a novelty internet experiment built for entertainment.
        It is an entertainment product — not a utility, financial, investment,
        brokerage or professional service of any kind, and not a promise of
        anything.
      </p>

      <h2>Not a trading platform</h2>
      <p>
        This site is <strong>not a trading platform, exchange, marketplace,
        or investment product</strong>. There is nothing here to buy, sell,
        trade, hold, withdraw, or redeem — no coins, no shares, no assets, no
        positions, no prices. If you arrived expecting to trade something, you
        are in the wrong place: the only thing that ever moves on OUTCHOKE.LOL
        is a number on a public joke leaderboard.
      </p>

      <h2>Every purchase is power; every pump spends it</h2>
      <p>
        Money only enters this site as POWER — a prepaid, closed-loop site credit that
        exists solely to affect project rankings. It has no cash value, cannot be
        redeemed or transferred anywhere, and confers no ownership, stake, claim or
        entitlement in this site, its data, or anything listed on it.
      </p>

      <h2>No financial decisions are encouraged</h2>
      <p>
        OUTCHOKE.LOL is an internet experiment, first and last. <strong>Nothing on
        this site is an invitation, recommendation, or encouragement to spend
        money</strong> — not the feed, not the animations, not any power size, and not
        anyone else&apos;s pumps. The decision to send money is yours alone, made alone,
        at your own risk. If a pump would touch money you need, do not make it:
        spend only funds you can part with entirely, without a second thought.
      </p>

      <h2>The charts are toys</h2>
      <p>
        The candles, tickers, and chart-looking graphics are{" "}
        <strong>decoration for fun</strong>, drawn from pump history. They are
        not market data, they contain no bid/ask/spread/order book, and there is no
        price discovery because there is no price. A candle going up means people
        pumped — nothing more. Nothing shown can be traded anywhere by anyone.
      </p>

      <h2>You are financially responsible for your actions</h2>
      <p>
        By using this site you consent to this plainly: <strong>you are 100%
        financially responsible for your own actions here</strong>. Your decision to
        spend, how much you spend, and why you spend it — all yours, all on you. To
        the fullest extent permitted by applicable law, we accept{" "}
        <strong>no liability whatsoever for any damages or losses of any kind</strong>{" "}
        — direct, indirect, incidental, consequential, financial, emotional, or
        inherited — resulting from money spent on this site. If spending on a
        top-up would hurt, do not reach for it.
      </p>

      <h2>No refunds</h2>
      <p>
        All top-ups and pumps are final. No refunds, no chargebacks, no takebacks, no undo.
        The price shown at checkout is what you pay; power in your wallet and pump numbers
        moving on a public board are what you get. Power never expires but is worthless
        outside this arena. Claiming a card-network dispute voids the remaining balance on
        the account used. Full details in the terms — non-waivable statutory rights are
        never waived here.
      </p>

      <h2>Provided as-is — no uptime promises</h2>
      <p>
        The site and every feature on it are provided <strong>&quot;as is&quot; and
        &quot;as available&quot;</strong>, with no warranty of any kind. Features may be
        added, changed, limited, suspended, rate-restricted, or discontinued entirely
        at our sole discretion, and the experiment itself may end. We owe no uptime,
        response time, or continuation of any feature. Rankings and aggregates reflect
        ledger state; they may temporarily look inconsistent while systems reconcile.
      </p>

      <h2>No affiliation, no endorsement</h2>
      <ul>
        <li>X handles, avatars, project names, domains and logos shown anywhere on
          this site belong to their respective owners; their appearance is{" "}
          <strong>nominative use only</strong>, never a statement of partnership,
          sponsorship, affiliation, or approval.</li>
        <li>A listing or a receipt does not mean we, or anyone, vouches for the target
          site.</li>
        <li>Outbound links, embedded views, and profile links lead to third-party
          property whose content is entirely outside our control.</li>
      </ul>

      <h2>User-submitted content</h2>
      <p>
        Every project on this board was put there by a third-party submitter, and
        the listing details (name, domain, description) are either typed by that
        submitter or read from the <strong>publicly available pages</strong> of
        the submitted site — nothing private is ever collected.
      </p>
      <p>
        <strong>
          Serious legal declaration: we do not verify, fact-check, endorse, or
          continuously monitor any user submission. We accept no liability
          whatsoever for the accuracy, truthfulness, completeness, legality, or
          ownership of submitted content, and we make no representation that any
          listing describes its site correctly or that the submitter had any
          right to submit it. Anyone acting on information in a listing does so
          entirely at their own risk.
        </strong>{" "}
        Report a bad submission and we may remove it at our sole discretion.
      </p>

      <h2>Where attributed identities come from</h2>
      <p>
        Any @handle or avatar shown next to a pump, choke or listing exists because the{" "}
        <strong>signed-in account performing that action chose to make it public</strong>.
        We authenticate who performs an action; we do not certify what someone&apos;s
        handle represents, whom they speak for, or why they acted. Seeing a name beside an
        action is an attribute of that action — not testimony about the person named, and
        not something we asserted.
      </p>

      <h2>Abuse handling</h2>
      <p>
        We maintain layered anti-abuse measures — technical gating, behavioral limits and
        manual review — and we tune them continuously against real attack patterns. Their
        mechanics stay undisclosed on purpose: publishing them protects attackers more
        than users. Where these terms or our terms of service allow it, we may warn,
        throttle, restrict features, or close accounts, and suspend suspect wallet
        activity while abuse is assessed.
      </p>
      <p>
        To report unlawful material, send the receipt URL to <strong>@_trou3 on x</strong>.
        Reports are considered at our discretion — contacting us requests review,{" "}
        <strong>it does not create any obligation, timeline, or outcome guarantee</strong>,
        and nothing obliges us to pre-screen content, notify reporters, or explain decisions.
        Quotes attached to receipts come from our own curated deck rather than free-form
        input, which is one of several reasons most abuse vectors never exist here in the
        first place.
      </p>

      <h2>If you decline consent</h2>
      <p>
        The consent dialog at first load is how you accept these rules. If you
        decline it instead, the app stays browsable in read-only mode — the board,
        charts and public pages all work — but pumping, submitting, choking and X
        sign-in remain disabled on your device.
      </p>

      <h2>18+</h2>
      <p>
        Payments are restricted to adults (18+) only. By paying you represent and warrant
        that you are an adult spending your own money of your own free will, and Polar
        processes payments as merchant of record.
      </p>
    </LegalPage>
  );
}
