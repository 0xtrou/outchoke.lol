import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service for OUTCHOKE.LOL — an internet experiment in the tradition of the outbit.lol meme trend. Prepaid entertainment credits spent on community-submitted listings; no trading, no refunds, final terms.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" icon={ScrollText}>
      <h2>1. Nature of this service</h2>
      <p>
        OUTCHOKE.LOL is an <strong>internet experiment</strong>, created for
        entertainment as part of the broader meme culture popularised by{" "}
        <em>outbit.lol</em> and similar satirical software projects. It is an
        independent work: we are not affiliated with, endorsed by, or connected to
        the operators of any project that inspired it.
      </p>
      <p>
        The service offered is deliberately simple. Visitors may submit websites;
        other visitors may direct purchased prepaid credits toward those
        submissions; the board orders submissions according to how much credit
        each has received. That is the entire offer, and nothing beyond it is
        promised, implied, or warranted.
      </p>

      <h2>2. Agreement and scope</h2>
      <p>
        These Terms (&quot;Terms&quot;) form a binding agreement between you and
        the operator of OUTCHOKE.LOL (&quot;we&quot;, &quot;us&quot;). By creating
        an account, acquiring credit, or otherwise using this site you accept these
        Terms together with the two further documents incorporated by reference:
        the <a href="/privacy" className="text-primary underline">Privacy Policy</a>{" "}
        and the <a href="/disclaimer" className="text-primary underline">Disclaimer</a>.
        If you do not accept them, do not use the site.
      </p>

      <h2>3. Eligibility and accounts</h2>
      <ul>
        <li>You must be at least eighteen (18) years old and legally permitted to use this service.</li>
        <li>Access to interactive features requires authentication through a third-party identity provider chosen by us, currently X. We receive only the public profile information necessary to identify your account.</li>
        <li>One person, one account. Transferring, selling, sharing, or automating accounts is prohibited.</li>
        <li>You are responsible for all activity performed through your account and for safeguarding your own devices.</li>
        <li>We may require re-authentication, invalidate sessions, or restrict access at any time where reasonably necessary for security or legal compliance.</li>
      </ul>

      <h2>4. Credits</h2>
      <ul>
        <li>Credit is acquired on demand in fixed denominations through our payment processor acting as merchant of record. The amount presented before confirmation is the full charge; there are no subscriptions or recurring billing.</li>
        <li>New accounts may be granted a small courtesy allocation under promotional conditions we may change or withdraw. Courtesy allocations carry the same restrictions as purchased credit.</li>
        <li>Credit is a closed-loop facility: it holds no cash value, is not redeemable, transferable, sellable, or withdrawable, confers no ownership interest or claim against us, and serves solely to participate in this experiment. It does not expire but ceases to have any function if the service ends.</li>
        <li>Your balance and transaction history are personal records, visible only within your authenticated account area and never published elsewhere.</li>
        <li>Applicable taxes are handled by our payment processor pursuant to its role as merchant of record.</li>
      </ul>

      <h2>5. Using credits</h2>
      <ul>
        <li>Directing credit at a submission is immediate, executed upon your confirmation, and cannot afterwards be paused, withdrawn, redirected, or reversed.</li>
        <li>Larger transactions require an additional typed confirmation step as an informed-consent measure.</li>
        <li>A public record of each action is created, showing the submission involved, the amount, the time, and any other elements described by the product. The choice of whether your public identity appears alongside a record belongs to you alone at the moment of each action; absent that election, records appear without attribution.</li>
        <li>In exchange for spending credit you receive precisely the effects described above — a contribution to the displayed order of the board and its public record. No property right, token, entitlement, prize, payout, advertising placement, audience guarantee, traffic commitment, or financial return of any kind is granted or available.</li>
      </ul>

      <h2>6. Payment finality, refunds and disputes</h2>
      <ul>
        <li>All acquisitions of credit are final and non-refundable, whatever the reason, including mistake or changed opinion. Because directed credit settles instantly into public totals, such totals cannot be reconstructed if an acquisition is later contested.</li>
        <li><strong>Raising a payment dispute or chargeback voids any remaining credit held by the account used</strong>, without refund, and may lead to permanent exclusion from the service.</li>
        <li>The sole correction we undertake arises where a confirmed technical fault prevented credit from reaching your balance after a successful payment; we will then restore the missing credit or arrange the equivalent correction through our payment processor. This remedy exists for our own errors only and grants no general refund right.</li>
        <li>Nothing in these Terms purports to limit statutory consumer rights that cannot lawfully be limited, nor processes made available independently by your card network or payment provider.</li>
      </ul>

      <h2>7. Acceptable use</h2>
      <p>We prohibit the following, without limitation:</p>
      <ul>
        <li>fraudulent payments or use of funds you are not authorised to spend;</li>
        <li>automation, bots, account farming, or circumvention of the protections we operate;</li>
        <li>mass collection or reuse of content from this site, and any attempt to attribute anonymous activity to particular individuals;</li>
        <li>harassment, defamation, impersonation, unlawful material, or targeting of listed parties through the service;</li>
        <li>submitting domains you have no lawful basis to reference.</li>
      </ul>
      <p>
        Enforcement is discretionary and proportionate. Where these Terms or applicable
        law allow, we may moderate public records, refuse or remove listings, void credit
        associated with abuse (without refund), throttle activity, suspend accounts, or
        hold account activity while a matter is examined. Reports submitted to us request
        consideration only; they create no obligation or outcome guarantee on our side.
      </p>

      <h2>8. Availability and changes to the service</h2>
      <p>
        The service is provided as-is and as-available. We may add, alter, rate-limit,
        suspend, or discontinue any feature — up to and including the whole experiment —
        at our discretion and without prior notice. No level of availability,
        continuation, or support response is guaranteed.
      </p>

      <h2>9. Third-party content and intellectual property</h2>
      <ul>
        <li>Listings describe third-party properties and are supplied voluntarily by third-party submitters or derived from publicly visible pages of the referenced sites. We neither verify nor continuously monitor them and accept no liability for their accuracy, legality, ownership, or fitness.</li>
        <li>Names, logos and handles shown anywhere on this site belong to their owners and appear descriptively only; their appearance implies no affiliation, sponsorship, or endorsement, by us or by them.</li>
        <li>The design, brand and software of this site remain ours. You may share links to public pages in lawful contexts.</li>
      </ul>

      <h2>10. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, we exclude all warranties not mandatory
        by law and accept no liability whatsoever for losses or damages of any nature —
        financial, consequential, indirect, incidental, reputational, or emotional —
        arising from use of this site or the money you voluntarily commit here. Where
        liability cannot be excluded, it is limited in aggregate to the amounts you paid
        us in the thirty (30) days preceding the event giving rise to the claim.
      </p>

      <h2>11. Governing law and dispute resolution</h2>
      <ul>
        <li>These Terms are governed by the laws applicable at our principal place of operation, without prejudice to consumer protections that apply mandatorily where you reside.</li>
        <li>Before pursuing any formal remedy, contact us through the channel below describing the matter, and allow at least thirty days for good-faith resolution. Most concerns — failed crediting, record corrections, abuse reports — resolve at this stage.</li>
        <li>Matters not resolved informally belong to the competent courts, or to individual arbitration where both parties agree to that route. Claims brought as class or representative actions are waived by both parties to the fullest extent permitted. Neither party is restricted from seeking urgent injunctive relief, using small-claims procedures, or exercising rights that cannot lawfully be waived.</li>
      </ul>

      <h2>12. General provisions</h2>
      <ul>
        <li><strong>Entire agreement.</strong> These documents are the complete understanding between you and us. Statements made in private messages, support replies, or social media form no part of it and bind no one.</li>
        <li><strong>Changes.</strong> Material updates to these documents are published on this site; continued use thereafter constitutes acceptance. If you disagree, discontinue use.</li>
        <li><strong>Severability and waiver.</strong> Invalid provisions are enforced to the extent possible with the remainder intact; non-enforcement once is not waiver.</li>
        <li><strong>Assignment.</strong> You may not transfer your account or rights. We may assign operations of the service to a successor or provider.</li>
        <li><strong>Beyond control.</strong> Neither party is liable for failures caused by events outside reasonable control.</li>
      </ul>

      <h2>Contact</h2>
      <p>
        Questions, reports, takedown requests, and dispute notices: dm{" "}
        <strong>@_solo_engineer on x</strong>.
      </p>
    </LegalPage>
  );
}
