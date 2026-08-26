import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What OUTCHOKE.LOL stores: an anonymous client id, optional handles, public pump records, and your public X profile (handle, id, avatar) if you sign in — plus publicly available info only for user-submitted sites, with no liability for submission accuracy.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" icon={Lock}>
      <h2>The short version</h2>
      <p>
        We store the minimum needed to run a live leaderboard. We never see your card
        details — Polar handles the entire payment. We do not sell data, run ad
        trackers, or embed third-party analytics.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Anonymous client id</strong> — a random string generated in your
          browser (localStorage) used to route live updates and confirm your own pump.
          It is not tied to your identity.
        </li>
        <li>
          <strong>Optional handle</strong> — if you type a name before pumping, it is
          stored with the pump and displayed publicly. Leave it blank to appear as
          &quot;anon&quot;.
        </li>
        <li>
          <strong>If you pump: truncated email + one-way hash</strong> — Polar tells us
          the email attached to your checkout. We keep only (a) a one-way hash of it,
          which becomes your private pumper-page address, and (b) a truncated form like{" "}
          <strong>j***@gmail.com</strong>, shown on leaderboards and feeds. Your full
          email is never written to our database and never displayed. If you set a
          handle, that shows next to the truncated email instead.
        </li>
        <li>
          <strong>Pumper page data</strong> — your aggregated totals (amount pumped, pump
          count, last tier, last pump time) and the list of projects you pumped.
          Public by design, same as the board itself.
        </li>
        <li>
          <strong>Public pump records</strong> — for every paid pump: the project, the
          tier, the amount, and the time. These power the leaderboard and charts and
          are visible to everyone. That is the point of the site.
        </li>
        <li>
          <strong>Choke counts and referral source</strong> — anonymous counters, plus the
          ?ref= project that brought a visitor here, if any.
        </li>
        <li>
          <strong>Consent flags (on your device only)</strong> — whether you accepted the
          current terms version, or declined the consent dialog. A decline blocks the
          arena on that device permanently: ranks page only, no pumping or
          submitting.
        </li>
        <li>
          <strong>IP address</strong> — every pump and choke receipt keeps the IP it came
          from, in a raw server-side ledger used for abuse prevention, audit,
          and rate limiting. Never shown publicly, never sold, never used to
          profile you — but it is recorded.
        </li>
      </ul>

      <h2>Project submissions — public info only</h2>
      <p>
        Every project listed on this leaderboard enters it through a{" "}
        <strong>voluntary user submission</strong>: the submitter provides the
        domain (and optionally a name, tagline, or emoji), and we may read
        publicly available information from that domain — such as its page title,
        meta description, or favicon — to fill in the listing. We collect{" "}
        <strong>publicly available information only</strong>. We never access
        private pages, authenticated content, paywalled material, or anything a
        site did not already publish openly to the entire internet.
      </p>
      <p>
        <strong>
          Legal declaration: all submitted project information is provided by
          third-party submitters, not by us. We do not verify, edit for accuracy,
          monitor continuously, or endorse any submission. We expressly disclaim
          — and accept no liability whatsoever for — the accuracy, truthfulness,
          completeness, legality, ownership, or fitness of any user-submitted
          content, including the identity of the submitter and their right to
          submit that domain.
        </strong>{" "}
        A listing is a pointer to something someone asked us to rank. It is not
        our statement, our recommendation, or our claim about any site, person,
        or product. If you believe a submission is false, infringing, or
        unlawful, contact us: we may investigate and remove it at our sole
        discretion, but we are under no obligation to pre-screen and no warranty
        of removal is given.
      </p>

      <h2>What we never store</h2>
      <ul>
        <li>Card numbers, bank details, or full payment credentials — these go directly to Polar, never to us.</li>
        <li>
          Passwords — never. Sign-in with X stores only your public profile (handle,
          account id, avatar) inside a signed login cookie on your device; we keep no
          passwords and no X access tokens.
        </li>
        <li>Your full email address — we keep only the truncated display form and a one-way hash.</li>
        <li>Tracking cookies or advertising identifiers.</li>
      </ul>

      <h2>Third parties</h2>
      <ul>
        <li>
          <strong>Polar (polar.sh)</strong> — merchant of record for payments. Processes
          your payment and may store your email/receipt per their own privacy policy.
        </li>
        <li>
          <strong>Vercel</strong> — hosting and edge CDN (request logs).
        </li>
        <li>
          <strong>X (x.com)</strong> — identity provider when you sign in to choke or
          submit. We receive only your public profile (handle, account id, avatar);
          any access tokens are discarded immediately.
        </li>
        <li>
          <strong>Supabase</strong> — managed Postgres database hosting the leaderboard data
          described above.
        </li>
      </ul>

      <h2>Your controls</h2>
      <ul>
        <li>Stored preferences (theme, client id, referral) live only in your browser and can be removed like any site data.</li>
        <li>
          Pump with a blank handle to stay anonymous; amounts and project totals remain
          public by design — a public leaderboard cannot honor deletion of a project&apos;s
          aggregated total without breaking the product.
        </li>
        <li>Contact us for anything else and we will do our best within the limits of a
          public experiment.</li>
      </ul>

      <h2>Changes</h2>
      <p>
        If this policy changes materially, the updated date at the top changes with it.
        Questions: open an issue or reach the operator of the deployment you are using.
      </p>
    </LegalPage>
  );
}
