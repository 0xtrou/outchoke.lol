import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Disclaimer",
  description:
    "OUTCHOKE.LOL is an experiment. No refunds, no returns, no responsibility for financial loss. Not financial advice.",
  alternates: { canonical: "/disclaimer" },
};

export default function DisclaimerPage() {
  return (
    <LegalPage title="Disclaimer" emoji="⚠️">
      <h2>This is an experiment</h2>
      <p>
        OUTCHOKE.LOL is a novelty internet experiment built for entertainment. It is a
        leaderboard that ranks .lol websites by how much money people voluntarily throw
        at them. It is not a business service, not an investment vehicle, and not a
        promise of anything.
      </p>

      <h2>No financial responsibility</h2>
      <p>
        Every dollar spent here is a donation to keep a joke website running. We accept{" "}
        <strong>no responsibility or liability for any financial loss</strong> — direct,
        indirect, emotional, or inherited — resulting from money spent on this site. If
        spending $500 on a whale emoji would hurt, do not spend $500 on a whale emoji.
      </p>

      <h2>No refunds</h2>
      <p>
        All votes are final. No refunds, no chargebacks, no takebacks, no undo. The
        tier price is what you pay; the number moving on a public leaderboard is what
        you get. Full details in the terms.
      </p>

      <h2>Not financial advice</h2>
      <p>
        Nothing here is financial, investment, trading, or gambling advice. Ranks,
        charts, and vote effects are cosmetic entertainment. A candle going up means
        people donated — nothing more.
      </p>

      <h2>18+</h2>
      <p>
        Payments are restricted to adults (18+) only. By paying, you confirm you are an
        adult spending your own money of your own free will.
      </p>
    </LegalPage>
  );
}
