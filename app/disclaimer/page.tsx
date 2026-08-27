import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Disclaimer",
  description:
    "OUTCHOKE.LOL is an internet experiment, not a trading platform. POWER credits are final purchases with no cash value. Charts are toys. You are financially responsible for your own actions.",
  alternates: { canonical: "/disclaimer" },
};

export default function DisclaimerPage() {
  return (
    <LegalPage title="Disclaimer" icon={TriangleAlert}>
      <h2>This is an experiment</h2>
      <p>
        OUTCHOKE.LOL is a novelty internet experiment built for entertainment. It is a
        leaderboard that ranks websites by how much power people voluntarily dump
        on them. It is not a business service, not an investment vehicle, and not a
        promise of anything.
      </p>

      <h2>Not a trading platform</h2>
      <p>
        This site is <strong>not a trading platform, exchange, brokerage, marketplace,
        or investment product</strong>. There is nothing here to buy, sell, trade,
        hold, withdraw, or redeem — no coins, no shares, no assets, no positions.
        No market exists on this site and none can be created from it. If you
        arrived expecting to trade something, you are in the wrong place: the only
        thing that ever moves on OUTCHOKE.LOL is a pump number on a public joke
        leaderboard.
      </p>

      <h2>Every purchase is power; every pump spends it</h2>
      <p>
        Money only enters this site as POWER — a prepaid, closed-loop site credit that
        exists solely to pump projects on the board. It has no cash value, cannot be
        redeemed or transferred anywhere, and nothing of financial value comes back out,
        ever.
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

      <h2>Not financial advice</h2>
      <p>
        Nothing here is financial, investment, trading, or gambling advice. Ranks,
        charts, and pump effects are cosmetic entertainment.
      </p>

      <h2>If you decline consent</h2>
      <p>
        The consent dialog at first load is how you accept these rules. If you
        decline it instead, the app stays browsable in read-only mode — the board,
        charts and public pages all work — but pumping, submitting, choking and X
        sign-in remain disabled on your device.
      </p>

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

      <h2>18+</h2>
      <p>
        Payments are restricted to adults (18+) only. By paying, you confirm you are an
        adult spending your own money of your own free will. Polar processes payments
        as merchant of record; age checks ride on your confirmation.
      </p>

      <h2>Report bad content</h2>
      <p>
        Unlawful choke or pump activity gets acted on fast — dm
        @_trou3 on x with the receipt URL. Receipt quotes themselves come
        from our own pre-screened lore deck, but abuse of anything else on a receipt
        (ratings, identity display) is reviewed promptly and unlawful content comes
        down.
      </p>
    </LegalPage>
  );
}
